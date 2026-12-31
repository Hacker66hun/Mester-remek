import express from "express";
import auth, { needPermission } from "../authMiddleware.js";
import { extraMarketKeys } from "../marketTypes.js";
import { HttpError, sendError, inTransaction, writeAudit } from "../utils.js";
import { createMarket, cleanOdds } from "../marketService.js";

const router = express.Router();

// Új piac egy mérkőzéshez: { type: "over_under_2_5" vagy "btts", odds: [szorzó1, szorzó2] }
router.post("/events/:id/markets", auth, needPermission("markets.manage"), async (req, res) => {
  const id = Number(req.params.id);
  const { type } = req.body || {};
  const odds = Array.isArray(req.body.odds) ? req.body.odds.map(cleanOdds) : [];

  if (!extraMarketKeys.includes(type)) {
    return res.status(400).json({ error: "Ismeretlen piactípus." });
  }
  if (odds.length !== 2 || odds.includes(null)) {
    return res.status(400).json({ error: "Mindkét szorzó 1,00-nál nagyobb szám legyen." });
  }

  try {
    await inTransaction(async (conn) => {
      const [events] = await conn.query("SELECT id, status FROM events WHERE id = ? FOR UPDATE", [id]);
      if (events.length === 0) {
        throw new HttpError(404, "Nincs ilyen mérkőzés.");
      }
      if (events[0].status !== "scheduled") {
        throw new HttpError(400, "Csak fogadható mérkőzéshez adható új piac.");
      }

      await createMarket(conn, id, type, odds, false);
      await writeAudit(conn, req.user.id, "market.create", "event", id, { type });
    });
    res.status(201).json({ ok: true });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(400).json({ error: "Ez a piac már hozzá van adva a mérkőzéshez." });
    }
    sendError(res, err);
  }
});

// Piac felfüggesztése vagy újranyitása: { status: "suspended" vagy "open" }
router.patch("/markets/:id", auth, needPermission("markets.manage"), async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body || {};

  if (status !== "open" && status !== "suspended") {
    return res.status(400).json({ error: "A státusz open vagy suspended lehet." });
  }

  try {
    await inTransaction(async (conn) => {
      const [markets] = await conn.query(
        "SELECT m.id, m.status, e.status AS event_status FROM markets m JOIN events e ON e.id = m.event_id WHERE m.id = ? FOR UPDATE",
        [id]
      );
      if (markets.length === 0) {
        throw new HttpError(404, "Nincs ilyen piac.");
      }
      if (markets[0].event_status !== "scheduled" || !["open", "suspended"].includes(markets[0].status)) {
        throw new HttpError(400, "Ennek a piacnak az állapota már nem módosítható.");
      }

      await conn.query("UPDATE markets SET status = ? WHERE id = ?", [status, id]);
      await writeAudit(conn, req.user.id, "market.status", "market", id, { status });
    });
    res.json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
});

// Szorzó módosítása, a változás bekerül a szorzótörténetbe
router.patch("/outcomes/:id/odds", auth, needPermission("markets.manage"), async (req, res) => {
  const id = Number(req.params.id);
  const odds = cleanOdds(req.body && req.body.odds);

  if (!odds) {
    return res.status(400).json({ error: "A szorzó 1,00-nál nagyobb szám legyen." });
  }

  try {
    await inTransaction(async (conn) => {
      const [outcomes] = await conn.query(
        `SELECT o.id, o.current_odds, e.status AS event_status
         FROM market_outcomes o
         JOIN markets m ON m.id = o.market_id
         JOIN events e ON e.id = m.event_id
         WHERE o.id = ? FOR UPDATE`,
        [id]
      );
      if (outcomes.length === 0) {
        throw new HttpError(404, "Nincs ilyen kimenetel.");
      }
      if (outcomes[0].event_status !== "scheduled") {
        throw new HttpError(400, "Csak fogadható mérkőzés szorzója módosítható.");
      }

      await conn.query("UPDATE market_outcomes SET current_odds = ? WHERE id = ?", [odds, id]);
      await conn.query("INSERT INTO odds_history (outcome_id, odds, source) VALUES (?, ?, 'admin')", [id, odds]);
      await writeAudit(conn, req.user.id, "odds.update", "outcome", id, { from: outcomes[0].current_odds, to: odds });
    });
    res.json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
});

export default router;