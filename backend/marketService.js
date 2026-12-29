import { marketTypes } from "./marketTypes.js";

// szorzó: 1-nél nagyobb, két tizedesre kerekítve (érvénytelen esetén null)
export function cleanOdds(value) {
  const odds = Math.round(Number(value) * 100) / 100;
  return odds > 1 && odds < 1000 ? odds : null;
}

// létrehoz egy piacot a kimenetelekkel és a kezdő szorzókkal
export async function createMarket(conn, eventId, typeKey, odds, isMain) {
  const type = marketTypes[typeKey];

  const [market] = await conn.query(
    "INSERT INTO markets (event_id, market_key, name, status, is_main_market) VALUES (?, ?, ?, 'open', ?)",
    [eventId, typeKey, type.name, isMain]
  );

  for (let i = 0; i < type.outcomes.length; i++) {
    const [key, name] = type.outcomes[i];
    const [outcome] = await conn.query(
      "INSERT INTO market_outcomes (market_id, outcome_key, name, current_odds, status) VALUES (?, ?, ?, ?, 'open')",
      [market.insertId, key, name, odds[i]]
    );
    await conn.query("INSERT INTO odds_history (outcome_id, odds, source) VALUES (?, ?, 'admin')", [outcome.insertId, odds[i]]);
  }
}