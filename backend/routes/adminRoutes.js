import express from "express";
import db from "../db.js";
import auth, { needPermission } from "../authMiddleware.js";

const router = express.Router();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendError(res, err) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error(err);
  res.status(500).json({ error: "Szerverhiba" });
}

// a műveletet egy tranzakcióban futtatja: ha hiba van, mindent visszavon
async function inTransaction(work) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

function calcReturn(stake, odds) {
  return Math.floor(Math.round(stake * odds * 10000) / 100) / 100;
}

// egy fogadás elszámolása, igazat ad vissza, ha a fogadás ezzel lezárult
async function settleBet(conn, betId, adminId) {
  const [bets] = await conn.query("SELECT id, user_id, status, stake FROM bets WHERE id = ? FOR UPDATE", [betId]);
  const bet = bets[0];
  if (bet.status !== "accepted") {
    return false;
  }

  const [legs] = await conn.query("SELECT status, odds_at_placement FROM bet_legs WHERE bet_id = ?", [betId]);

  let status = null;
  let payout = 0;

  if (legs.some((l) => l.status === "lost")) {
    // egy vesztes tipp elég, hogy az egész fogadás vesztes legyen
    status = "lost";
  } else if (legs.every((l) => l.status === "won")) {
    status = "won";
    let totalOdds = 1;
    legs.forEach((l) => {
      totalOdds = totalOdds * l.odds_at_placement;
    });
    payout = calcReturn(bet.stake, Math.round(totalOdds * 10000) / 10000);
  }

  // kombinál még lehet függő tipp, ilyenkor várunk a többi mérkőzésre
  if (!status) {
    return false;
  }

  await conn.query("UPDATE bets SET status = ?, actual_return = ?, settled_at = NOW() WHERE id = ?", [status, payout, bet.id]);
  await conn.query(
    "INSERT INTO bet_settlements (bet_id, settlement_type, amount, settled_by) VALUES (?, ?, ?, ?)",
    [bet.id, status === "won" ? "win" : "loss", payout, adminId]
  );

  if (payout > 0) {
    const [wallets] = await conn.query("SELECT id, balance FROM wallets WHERE user_id = ? FOR UPDATE", [bet.user_id]);
    const wallet = wallets[0];
    const newBalance = Math.round((wallet.balance + payout) * 100) / 100;

    await conn.query(
      "INSERT INTO wallet_transactions (wallet_id, bet_id, transaction_type, amount, balance_before, balance_after) VALUES (?, ?, 'bet_payout', ?, ?, ?)",
      [wallet.id, bet.id, payout, wallet.balance, newBalance]
    );
    await conn.query("UPDATE wallets SET balance = ? WHERE id = ?", [newBalance, wallet.id]);
  }

  return true;
}

// mérkőzés elindítása: a fogadás lezár, a mérkőzés élő lesz
router.post("/events/:id/start", auth, needPermission("events.manage"), async (req, res) => {
  const id = Number(req.params.id);

  try {
    await inTransaction(async (conn) => {
      const [events] = await conn.query("SELECT id, status FROM events WHERE id = ? FOR UPDATE", [id]);
      if (events.length === 0) {
        throw new HttpError(404, "Nincs ilyen mérkőzés.");
      }
      if (events[0].status !== "scheduled") {
        throw new HttpError(400, "Csak fogadható mérkőzést lehet elindítani.");
      }

      await conn.query("UPDATE events SET status = 'live', is_betting_enabled = 0 WHERE id = ?", [id]);
      await conn.query("UPDATE markets SET status = 'closed' WHERE event_id = ?", [id]);
      await conn.query(
        "UPDATE market_outcomes o JOIN markets m ON m.id = o.market_id SET o.status = 'suspended' WHERE m.event_id = ?",
        [id]
      );
    });
    res.json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
});

// eredmény rögzítése: lezárja a mérkőzést, és elszámolja a rá kötött fogadásokat
router.post("/events/:id/result", auth, needPermission("bets.settle"), async (req, res) => {
  const id = Number(req.params.id);
  const { homeScore, awayScore } = req.body || {};

  if (!Number.isInteger(homeScore) || !Number.isInteger(awayScore) || homeScore < 0 || awayScore < 0) {
    return res.status(400).json({ error: "Az eredmény nem negatív egész szám legyen." });
  }

  try {
    const settled = await inTransaction(async (conn) => {
      const [events] = await conn.query("SELECT id, status FROM events WHERE id = ? FOR UPDATE", [id]);
      if (events.length === 0) {
        throw new HttpError(404, "Nincs ilyen mérkőzés.");
      }
      if (events[0].status === "finished") {
        throw new HttpError(400, "A mérkőzés már le van zárva.");
      }

      // az eredményből kiderül, melyik kimenetel nyert
      let winner = "draw";
      if (homeScore > awayScore) winner = "home";
      if (homeScore < awayScore) winner = "away";

      const [outcomes] = await conn.query(
        `SELECT o.id, o.outcome_key FROM market_outcomes o
         JOIN markets m ON m.id = o.market_id
         WHERE m.event_id = ? AND m.is_main_market = 1`,
        [id]
      );
      if (winner === "draw" && !outcomes.some((o) => o.outcome_key === "draw")) {
        throw new HttpError(400, "Ennél a mérkőzésnél nem lehet döntetlen.");
      }

      await conn.query(
        "UPDATE events SET status = 'finished', home_score = ?, away_score = ?, is_betting_enabled = 0, ended_at = NOW() WHERE id = ?",
        [homeScore, awayScore, id]
      );

      for (const o of outcomes) {
        const result = o.outcome_key === winner ? "won" : "lost";
        await conn.query("UPDATE market_outcomes SET status = ?, result_confirmed_at = NOW() WHERE id = ?", [result, o.id]);
        await conn.query("UPDATE bet_legs SET status = ?, settled_at = NOW() WHERE outcome_id = ?", [result, o.id]);
      }
      await conn.query("UPDATE markets SET status = 'settled' WHERE event_id = ?", [id]);

      // az érintett fogadások elszámolása
      const [bets] = await conn.query("SELECT DISTINCT bet_id FROM bet_legs WHERE event_id = ?", [id]);
      let count = 0;
      for (const b of bets) {
        if (await settleBet(conn, b.bet_id, req.user.id)) {
          count++;
        }
      }

      await conn.query(
        "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) VALUES (?, 'event.result', 'event', ?, ?)",
        [req.user.id, String(id), JSON.stringify({ homeScore, awayScore })]
      );

      return count;
    });

    res.json({ settledBets: settled });
  } catch (err) {
    sendError(res, err);
  }
});

export default router;