import express from "express";
import auth, { needPermission } from "../authMiddleware.js";
import { HttpError, sendError, inTransaction, writeAudit } from "../utils.js";
import { createMarket, cleanOdds } from "../marketService.js";

const router = express.Router();

function parseDate(value) {
  const date = new Date(value);
  return isNaN(date.getTime()) ? null : date;
}

// új mérkőzés fő piaccal. Ha nincs "oddsDraw", akkor két kimenetelű (győztes) piac lesz
router.post("/events", auth, needPermission("events.manage"), async (req, res) => {
  const { competitionId, start, closes, venue, note } = req.body || {};
  const home = String(req.body.home || "").trim();
  const away = String(req.body.away || "").trim();

  const startDate = parseDate(start);
  const closesDate = closes ? parseDate(closes) : startDate && new Date(startDate.getTime() - 5 * 60 * 1000);

  const oddsHome = cleanOdds(req.body.oddsHome);
  const oddsAway = cleanOdds(req.body.oddsAway);
  const hasDraw = req.body.oddsDraw !== null && req.body.oddsDraw !== undefined && req.body.oddsDraw !== "";
  const oddsDraw = hasDraw ? cleanOdds(req.body.oddsDraw) : null;

  if (!home || !away || home.toLowerCase() === away.toLowerCase()) {
    return res.status(400).json({ error: "Add meg a két csapat nevét, és legyenek különbözőek." });
  }
  if (!startDate || startDate <= new Date()) {
    return res.status(400).json({ error: "A kezdés időpontja legyen a jövőben." });
  }
  if (!closesDate || closesDate > startDate) {
    return res.status(400).json({ error: "A fogadás zárása nem lehet a kezdés után." });
  }
  if (!oddsHome || !oddsAway || (hasDraw && !oddsDraw)) {
    return res.status(400).json({ error: "A szorzók 1,00-nál nagyobb számok legyenek." });
  }

  try {
    const eventId = await inTransaction(async (conn) => {
      const [competitions] = await conn.query("SELECT id, sport_id FROM competitions WHERE id = ?", [Number(competitionId)]);
      if (competitions.length === 0) {
        throw new HttpError(400, "Válassz bajnokságot.");
      }
      const sportId = competitions[0].sport_id;

      const [event] = await conn.query(
        "INSERT INTO events (sport_id, competition_id, name, scheduled_start, betting_closes_at, status, is_betting_enabled, venue, note) VALUES (?, ?, ?, ?, ?, 'scheduled', 1, ?, ?)",
        [sportId, competitions[0].id, home + " – " + away, startDate, closesDate, venue || null, note || null]
      );

      // a csapatot újra felhasználjuk, ha már van ilyen nevű
      for (const [name, side] of [[home, "home"], [away, "away"]]) {
        let participantId;
        const [found] = await conn.query("SELECT id FROM participants WHERE sport_id = ? AND name = ?", [sportId, name]);
        if (found.length > 0) {
          participantId = found[0].id;
        } else {
          const [created] = await conn.query("INSERT INTO participants (sport_id, name) VALUES (?, ?)", [sportId, name]);
          participantId = created.insertId;
        }
        await conn.query("INSERT INTO event_participants (event_id, participant_id, side) VALUES (?, ?, ?)", [event.insertId, participantId, side]);
      }

      if (hasDraw) {
        await createMarket(conn, event.insertId, "1x2", [oddsHome, oddsDraw, oddsAway], true);
      } else {
        await createMarket(conn, event.insertId, "winner", [oddsHome, oddsAway], true);
      }

      await writeAudit(conn, req.user.id, "event.create", "event", event.insertId, { home, away });
      return event.insertId;
    });

    res.status(201).json({ id: eventId });
  } catch (err) {
    sendError(res, err);
  }
});

export default router;