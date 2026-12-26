import express from "express";
import { randomUUID } from "crypto";
import db from "../db.js";
import auth from "../authMiddleware.js";

const router = express.Router();

const MIN_STAKE = 100;
const MAX_STAKE = 50000;

// hiba, amit a felhasználónak is meg akarunk mutatni
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// nyeremény: két tizedesre lefelé kerekítve
function calcReturn(stake, odds) {
  return Math.floor(Math.round(stake * odds * 10000) / 100) / 100;
}

router.post("/", auth, async (req, res) => {
  const { type, stake, legs } = req.body || {};

  if (type !== "single" && type !== "multiple") {
    return res.status(400).json({ error: "Ismeretlen fogadástípus." });
  }
  if (!Array.isArray(legs) || legs.length === 0) {
    return res.status(400).json({ error: "A szelvény üres." });
  }
  if (type === "multiple" && legs.length < 2) {
    return res.status(400).json({ error: "Kombi fogadáshoz legalább két tipp kell." });
  }
  if (!Number.isInteger(stake) || stake < MIN_STAKE || stake > MAX_STAKE) {
    return res.status(400).json({ error: `A tét egész szám legyen ${MIN_STAKE} és ${MAX_STAKE} VCR között.` });
  }

  const conn = await db.getConnection();

  try {
    await conn.beginTransaction();

    // a pénztárcát zároljuk, hogy két kérés ne költhesse el kétszer ugyanazt az összeget
    const [wallets] = await conn.query("SELECT id, balance FROM wallets WHERE user_id = ? FOR UPDATE", [req.user.id]);
    const wallet = wallets[0];

    // egyesnél minden tipp külön fogadás, mindegyikre megy a tét
    const totalStake = type === "single" ? stake * legs.length : stake;
    if (wallet.balance < totalStake) {
      throw new HttpError(400, "Nincs elég egyenleg.");
    }

    // minden tippet leellenőrzünk az adatbázisban
    const selections = [];
    for (const leg of legs) {
      const [rows] = await conn.query(
        `SELECT o.id, o.name, o.current_odds, o.status AS outcome_status,
                m.id AS market_id, m.name AS market_name, m.status AS market_status,
                e.id AS event_id, e.name AS event_name, e.status AS event_status,
                e.is_betting_enabled, e.betting_closes_at
         FROM market_outcomes o
         JOIN markets m ON m.id = o.market_id
         JOIN events e ON e.id = m.event_id
         WHERE o.id = ?`,
        [leg.outcomeId]
      );
      const o = rows[0];

      if (!o) {
        throw new HttpError(404, "Ismeretlen kimenetel.");
      }
      if (
        o.event_status !== "scheduled" ||
        !o.is_betting_enabled ||
        o.market_status !== "open" ||
        o.outcome_status !== "open" ||
        new Date(o.betting_closes_at) <= new Date()
      ) {
        throw new HttpError(400, `Erre a mérkőzésre már nem lehet fogadni: ${o.event_name}`);
      }
      if (selections.some((s) => s.event_id === o.event_id)) {
        throw new HttpError(400, "Egy mérkőzésből csak egy tipp kerülhet a szelvényre.");
      }
      if (Math.abs(o.current_odds - leg.odds) > 0.00001) {
        throw new HttpError(409, `Megváltozott a szorzó (${o.event_name}), új szorzó: ${o.current_odds.toFixed(2)}. Töltsd újra az oldalt.`);
      }
      selections.push(o);
    }

    // egyesnél annyi fogadás lesz, ahány tipp, kombinál egy közös
    const groups = type === "single" ? selections.map((s) => [s]) : [selections];

    let balance = wallet.balance;
    const created = [];

    for (const group of groups) {
      let totalOdds = 1;
      for (const s of group) {
        totalOdds = totalOdds * s.current_odds;
      }
      totalOdds = Math.round(totalOdds * 10000) / 10000;
      const potential = calcReturn(stake, totalOdds);
      const reference = randomUUID();

      const [bet] = await conn.query(
        "INSERT INTO bets (public_reference, user_id, bet_type, status, stake, total_odds, potential_return, accepted_at) VALUES (?, ?, ?, 'accepted', ?, ?, ?, NOW())",
        [reference, req.user.id, type, stake, totalOdds, potential]
      );

      for (const s of group) {
        await conn.query(
          "INSERT INTO bet_legs (bet_id, event_id, market_id, outcome_id, odds_at_placement, selection_name_snapshot, event_name_snapshot, market_name_snapshot) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          [bet.insertId, s.event_id, s.market_id, s.id, s.current_odds, s.name, s.event_name, s.market_name]
        );
      }

      // a tét levonása a pénztárcából, a főkönyvi tétellel együtt
      const newBalance = Math.round((balance - stake) * 100) / 100;
      await conn.query(
        "INSERT INTO wallet_transactions (wallet_id, bet_id, transaction_type, amount, balance_before, balance_after) VALUES (?, ?, 'bet_stake', ?, ?, ?)",
        [wallet.id, bet.insertId, -stake, balance, newBalance]
      );
      balance = newBalance;

      created.push({ reference, stake, totalOdds, potentialReturn: potential });
    }

    await conn.query("UPDATE wallets SET balance = ? WHERE id = ?", [balance, wallet.id]);
    await conn.commit();

    res.status(201).json({ bets: created, balance });
  } catch (err) {
    await conn.rollback();
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: "Szerverhiba" });
  } finally {
    conn.release();
  }
});

// a bejelentkezett felhasználó fogadásai
router.get("/", auth, async (req, res) => {
  const [bets] = await db.query(
    `SELECT id, public_reference, bet_type, status, stake, total_odds, potential_return, actual_return, created_at
     FROM bets WHERE user_id = ? ORDER BY created_at DESC, id DESC`,
    [req.user.id]
  );
  const [legs] = await db.query(
    `SELECT l.bet_id, l.selection_name_snapshot, l.event_name_snapshot, l.odds_at_placement, l.status
     FROM bet_legs l JOIN bets b ON b.id = l.bet_id WHERE b.user_id = ?`,
    [req.user.id]
  );

  res.json(
    bets.map((b) => ({
      reference: b.public_reference,
      type: b.bet_type,
      status: b.status,
      stake: b.stake,
      totalOdds: b.total_odds,
      potentialReturn: b.potential_return,
      actualReturn: b.actual_return,
      createdAt: b.created_at,
      legs: legs
        .filter((l) => l.bet_id === b.id)
        .map((l) => ({
          selection: l.selection_name_snapshot,
          event: l.event_name_snapshot,
          odds: l.odds_at_placement,
          status: l.status,
        })),
    }))
  );
});

export default router;