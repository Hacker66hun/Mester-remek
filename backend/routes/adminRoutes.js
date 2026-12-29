import express from "express";
import auth, { needPermission } from "../authMiddleware.js";
import { marketTypes } from "../marketTypes.js";
import { HttpError, sendError, inTransaction, calcReturn, writeAudit } from "../utils.js";

const router = express.Router();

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
      await writeAudit(conn, req.user.id, "event.start", "event", id);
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

      // minden piacnál kiszámoljuk, melyik kimenetel nyert
      const [markets] = await conn.query("SELECT id, market_key FROM markets WHERE event_id = ?", [id]);
      const results = [];

      for (const market of markets) {
        const type = marketTypes[market.market_key];
        if (!type) {
          throw new HttpError(400, `Ismeretlen piactípus: ${market.market_key}`);
        }
        const winnerKey = type.winner(homeScore, awayScore);

        const [outcomes] = await conn.query("SELECT id, outcome_key FROM market_outcomes WHERE market_id = ?", [market.id]);
        if (!outcomes.some((o) => o.outcome_key === winnerKey)) {
          throw new HttpError(400, "Ennél a mérkőzésnél nem lehet döntetlen.");
        }
        outcomes.forEach((o) => {
          results.push({ id: o.id, result: o.outcome_key === winnerKey ? "won" : "lost" });
        });
      }

      await conn.query(
        "UPDATE events SET status = 'finished', home_score = ?, away_score = ?, is_betting_enabled = 0, ended_at = NOW() WHERE id = ?",
        [homeScore, awayScore, id]
      );

      for (const r of results) {
        await conn.query("UPDATE market_outcomes SET status = ?, result_confirmed_at = NOW() WHERE id = ?", [r.result, r.id]);
        await conn.query("UPDATE bet_legs SET status = ?, settled_at = NOW() WHERE outcome_id = ?", [r.result, r.id]);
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

      await writeAudit(conn, req.user.id, "event.result", "event", id, { homeScore, awayScore });
      return count;
    });

    res.json({ settledBets: settled });
  } catch (err) {
    sendError(res, err);
  }
});

export default router;