// demó sportfogadási adatok feltöltése
import "dotenv/config";
import mysql from "mysql2/promise";
import bcrypt from "bcrypt";

const db = await mysql.createConnection({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

const [letezok] = await db.query("SELECT COUNT(*) AS db FROM users");
if (letezok[0].db > 0) {
  console.log("Már vannak adatok, a seed nem fut le.");
  process.exit();
}

// felhasználók
const users = [
  { name: "demo", password: "demo1234", role: "customer", balance: 10000 },
  { name: "admin", password: "admin1234", role: "administrator", balance: 0 },
  { name: "owner", password: "owner1234", role: "owner", balance: 0 },
];

for (let i = 0; i < users.length; i++) {
  const u = users[i];
  const hash = await bcrypt.hash(u.password, 10);

  const [user] = await db.query(
    "INSERT INTO users (username, email, password_hash, first_name, last_name, date_of_birth, id_card_number, status, email_verified_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', NOW())",
    [u.name, u.name + "@example.hu", hash, u.name, "Teszt", "1995-05-05", "10000" + i + "AA"]
  );

  await db.query(
    "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?",
    [user.insertId, u.role]
  );

  const [wallet] = await db.query(
    "INSERT INTO wallets (user_id, balance) VALUES (?, ?)",
    [user.insertId, u.balance]
  );

  if (u.balance > 0) {
    await db.query(
      "INSERT INTO wallet_transactions (wallet_id, transaction_type, amount, balance_before, balance_after, description) VALUES (?, 'demo_credit', ?, 0, ?, 'Demó kezdőegyenleg')",
      [wallet.insertId, u.balance, u.balance]
    );
  }
}

// bajnokságok
const [sports] = await db.query("SELECT id, slug FROM sports");
function sportId(slug) {
  return sports.find((s) => s.slug === slug).id;
}

const competitions = [
  { name: "NB I", sport: "football", country: "HU" },
  { name: "Premier League", sport: "football", country: "GB" },
  { name: "La Liga", sport: "football", country: "ES" },
  { name: "NBA", sport: "basketball", country: "US" },
  { name: "EuroLeague", sport: "basketball", country: null },
  { name: "ATP", sport: "tennis", country: null },
  { name: "ICE Hockey League", sport: "ice-hockey", country: null },
];

const competitionIds = {};
for (const c of competitions) {
  const slug = c.name.toLowerCase().replace(/ /g, "-");
  const type = c.sport === "tennis" ? "tournament" : "league";
  const [result] = await db.query(
    "INSERT INTO competitions (sport_id, country_code, name, slug, competition_type) VALUES (?, ?, ?, ?, ?)",
    [sportId(c.sport), c.country, c.name, slug, type]
  );
  competitionIds[c.name] = result.insertId;
}

// mérkőzések (a kezdés az indítás időpontjához képest van megadva)
const ora = 60 * 60 * 1000;
const most = Date.now();

const events = [
  { sport: "football", comp: "NB I", home: "Ferencváros", away: "Újpest", start: most + 3 * ora, status: "scheduled", featured: 1, venue: "Groupama Aréna, Budapest", odds: [1.55, 3.8, 5.2] },
  { sport: "football", comp: "Premier League", home: "Arsenal", away: "Chelsea", start: most + 5 * ora, status: "scheduled", venue: "Emirates Stadium, London", odds: [1.95, 3.5, 3.9] },
  { sport: "football", comp: "La Liga", home: "Barcelona", away: "Real Madrid", start: most - ora, status: "live", homeScore: 1, awayScore: 1, clock: "62’", venue: "Camp Nou, Barcelona", odds: [2.1, 3.4, 3.3] },
  { sport: "basketball", comp: "NBA", home: "Lakers", away: "Celtics", start: most + 4 * ora, status: "scheduled", venue: "Crypto.com Arena, Los Angeles", odds: [2.4, 1.58] },
  { sport: "tennis", comp: "ATP", home: "J. Sinner", away: "C. Alcaraz", start: most + 20 * ora, status: "scheduled", venue: "Centre Court", odds: [1.8, 2.0] },
  { sport: "football", comp: "NB I", home: "Debrecen", away: "Paks", start: most + 24 * ora, status: "scheduled", venue: "Nagyerdei Stadion, Debrecen", odds: [2.3, 3.2, 2.9] },
  { sport: "ice-hockey", comp: "ICE Hockey League", home: "Fehérvár AV19", away: "Red Bull Salzburg", start: most + 26 * ora, status: "scheduled", venue: "Ifj. Ocskay Gábor Aréna, Székesfehérvár", odds: [2.45, 1.55] },
  { sport: "football", comp: "Premier League", home: "Liverpool", away: "Manchester City", start: most - 24 * ora, status: "finished", homeScore: 2, awayScore: 1, venue: "Anfield, Liverpool", odds: [2.6, 3.6, 2.5] },
  { sport: "basketball", comp: "EuroLeague", home: "Real Madrid", away: "Olympiacos", start: most - 26 * ora, status: "finished", homeScore: 88, awayScore: 84, venue: "WiZink Center, Madrid", odds: [1.5, 2.6] },
];

const outcomeNames = { home: "Hazai győzelem", draw: "Döntetlen", away: "Vendég győzelem" };

for (const e of events) {
  const open = e.status === "scheduled";
  const closes = open ? e.start - 5 * 60 * 1000 : e.start;

  const [event] = await db.query(
    "INSERT INTO events (sport_id, competition_id, name, scheduled_start, betting_closes_at, status, home_score, away_score, clock, is_featured, is_betting_enabled, venue) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [sportId(e.sport), competitionIds[e.comp], e.home + " – " + e.away, new Date(e.start), new Date(closes), e.status, e.homeScore, e.awayScore, e.clock, e.featured || 0, open, e.venue]
  );

  // csapatok
  const teams = [
    { name: e.home, side: "home" },
    { name: e.away, side: "away" },
  ];
  for (const t of teams) {
    const [team] = await db.query("INSERT INTO participants (sport_id, name) VALUES (?, ?)", [sportId(e.sport), t.name]);
    await db.query("INSERT INTO event_participants (event_id, participant_id, side) VALUES (?, ?, ?)", [event.insertId, team.insertId, t.side]);
  }

  // fő piac: 3 szorzónál 1X2, 2 szorzónál sima győztes
  const keys = e.odds.length === 3 ? ["home", "draw", "away"] : ["home", "away"];
  let marketStatus = "open";
  if (e.status === "live") marketStatus = "closed";
  if (e.status === "finished") marketStatus = "settled";

  const [market] = await db.query(
    "INSERT INTO markets (event_id, market_key, name, status, is_main_market) VALUES (?, ?, ?, ?, 1)",
    [event.insertId, keys.length === 3 ? "1x2" : "winner", keys.length === 3 ? "1X2" : "Győztes", marketStatus]
  );

  let winner = "draw";
  if (e.homeScore > e.awayScore) winner = "home";
  if (e.homeScore < e.awayScore) winner = "away";

  for (let i = 0; i < keys.length; i++) {
    let outcomeStatus = "open";
    if (e.status === "live") outcomeStatus = "suspended";
    if (e.status === "finished") outcomeStatus = keys[i] === winner ? "won" : "lost";

    await db.query(
      "INSERT INTO market_outcomes (market_id, outcome_key, name, current_odds, status) VALUES (?, ?, ?, ?, ?)",
      [market.insertId, keys[i], outcomeNames[keys[i]], e.odds[i], outcomeStatus]
    );
  }
}

console.log("Kész. Demó fiókok: demo/demo1234, admin/admin1234, owner/owner1234");
await db.end();