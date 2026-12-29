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

const eventQuery = `
  SELECT e.id, e.scheduled_start, e.betting_closes_at, e.status, e.home_score, e.away_score,
         e.clock, e.is_featured, e.is_betting_enabled, e.venue, e.note,
         s.slug AS sport, c.id AS competition_id, c.name AS competition
  FROM events e
  JOIN sports s ON s.id = e.sport_id
  JOIN competitions c ON c.id = e.competition_id`;

// az eseményekhez hozzáteszi a csapatokat és a piacokat
// onlyMain = true: csak a fő piac kell (listához), false: minden piac (részletekhez)
async function buildEvents(events, onlyMain) {
  if (events.length === 0) {
    return [];
  }
  const ids = events.map((e) => e.id);

  const [teams] = await db.query(
    "SELECT ep.event_id, ep.side, p.name FROM event_participants ep JOIN participants p ON p.id = ep.participant_id WHERE ep.event_id IN (?)",
    [ids]
  );

  const [rows] = await db.query(
    `SELECT m.event_id, m.id AS market_id, m.name AS market_name, m.status AS market_status, m.is_main_market,
            o.id, o.outcome_key AS \`key\`, o.name, o.current_odds AS odds
     FROM markets m
     JOIN market_outcomes o ON o.market_id = m.id
     WHERE m.event_id IN (?) ${onlyMain ? "AND m.is_main_market = 1" : ""}
     ORDER BY m.is_main_market DESC, m.id, o.id`,
    [ids]
  );

  return events.map((e) => {
    const home = teams.find((t) => t.event_id === e.id && t.side === "home");
    const away = teams.find((t) => t.event_id === e.id && t.side === "away");
    const closes = e.betting_closes_at || e.scheduled_start;
    const eventOpen = e.status === "scheduled" && Boolean(e.is_betting_enabled) && new Date(closes) > new Date();

    const markets = [];
    for (const r of rows.filter((r) => r.event_id === e.id)) {
      let market = markets.find((m) => m.id === r.market_id);
      if (!market) {
        market = { id: r.market_id, name: r.market_name, status: r.market_status, canBet: eventOpen && r.market_status === "open", outcomes: [] };
        markets.push(market);
      }
      market.outcomes.push({ id: r.id, key: r.key, name: r.name, odds: r.odds });
    }

    // a fő piac mindig az első
    const main = markets[0];

    const event = {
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
      note: e.note,
      canBet: main ? main.canBet : false,
      outcomes: main ? main.outcomes : [],
    };
    if (!onlyMain) {
      event.markets = markets;
    }
    return event;
  });
}

router.get("/events", async (req, res) => {
  const [events] = await db.query(eventQuery + " ORDER BY e.scheduled_start");
  const result = await buildEvents(events, true);
  res.json(result.filter((e) => e.outcomes.length > 0));
});

router.get("/events/:id", async (req, res) => {
  const [events] = await db.query(eventQuery + " WHERE e.id = ?", [Number(req.params.id)]);
  if (events.length === 0) {
    return res.status(404).json({ error: "Nincs ilyen mérkőzés." });
  }
  const result = await buildEvents(events, false);
  res.json(result[0]);
});

export default router;