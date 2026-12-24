import express from "express";
import db from "../db.js";

const router = express.Router();

router.get("/sports", async (req, res) => {
  const [rows] = await db.query("SELECT id, name, slug FROM sports WHERE is_active = 1");
  res.json(rows);
});

router.get("/competitions", async (req, res) => {
  const [rows] = await db.query(
    "SELECT c.id, c.name, s.slug AS sport FROM competitions c JOIN sports s ON s.id = c.sport_id WHERE c.is_active = 1 ORDER BY c.name"
  );
  res.json(rows);
});

router.get("/events", async (req, res) => {
  const [events] = await db.query(
    `SELECT e.id, e.scheduled_start, e.betting_closes_at, e.status, e.home_score, e.away_score,
            e.clock, e.is_featured, e.is_betting_enabled, e.venue,
            s.slug AS sport, c.id AS competition_id, c.name AS competition
     FROM events e
     JOIN sports s ON s.id = e.sport_id
     JOIN competitions c ON c.id = e.competition_id
     ORDER BY e.scheduled_start`
  );

  const [teams] = await db.query(
    "SELECT ep.event_id, ep.side, p.name FROM event_participants ep JOIN participants p ON p.id = ep.participant_id"
  );

  // csak a fő piac kimenetelei (1X2 vagy győztes)
  const [outcomes] = await db.query(
    `SELECT m.event_id, o.id, o.outcome_key AS \`key\`, o.name, o.current_odds AS odds
     FROM markets m
     JOIN market_outcomes o ON o.market_id = m.id
     WHERE m.is_main_market = 1
     ORDER BY o.id`
  );

  const result = events.map((e) => {
    const home = teams.find((t) => t.event_id === e.id && t.side === "home");
    const away = teams.find((t) => t.event_id === e.id && t.side === "away");
    const closes = e.betting_closes_at || e.scheduled_start;
    const canBet = e.status === "scheduled" && Boolean(e.is_betting_enabled) && new Date(closes) > new Date();

    return {
      id: e.id,
      sport: e.sport,
      competitionId: e.competition_id,
      competition: e.competition,
      home: home.name,
      away: away.name,
      start: e.scheduled_start,
      closes: closes,
      status: e.status,
      homeScore: e.home_score,
      awayScore: e.away_score,
      clock: e.clock,
      featured: Boolean(e.is_featured),
      venue: e.venue,
      canBet: canBet,
      outcomes: outcomes
        .filter((o) => o.event_id === e.id)
        .map((o) => ({ id: o.id, key: o.key, name: o.name, odds: o.odds })),
    };
  });

  res.json(result);
});

export default router;