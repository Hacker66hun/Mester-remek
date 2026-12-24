import express from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import db from "../db.js";
import auth from "../authMiddleware.js";

const router = express.Router();

function makeToken(id, username) {
  return jwt.sign({ id, username }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

// a felhasználó adatai egyenleggel és szerepkörökkel
async function getUserData(id) {
  const [users] = await db.query(
    "SELECT u.id, u.username, w.balance FROM users u JOIN wallets w ON w.user_id = u.id WHERE u.id = ?",
    [id]
  );
  const [roles] = await db.query(
    "SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?",
    [id]
  );
  return { ...users[0], roles: roles.map((r) => r.name) };
}

router.post("/register", async (req, res) => {
  const { username, email, password, firstName, lastName, birthDate, idCard } = req.body || {};

  if (!username || username.length < 3 || username.length > 40) {
    return res.status(400).json({ error: "A felhasználónév 3 és 40 karakter között legyen." });
  }
  if (!email || !email.includes("@")) {
    return res.status(400).json({ error: "Adj meg egy érvényes e-mail-címet." });
  }
  if (!firstName || !lastName) {
    return res.status(400).json({ error: "Vezeték és keresztnév kötelező." });
  }
  if (!/^\d{6}[A-Za-z]{2}$/.test(idCard || "")) {
    return res.status(400).json({ error: "Az igazolványszám formátuma: 123456AB" });
  }
  if (!password || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return res.status(400).json({ error: "A jelszó legalább 8 karakter legyen, betűt és számot is tartalmazzon." });
  }

  const limit = new Date();
  limit.setFullYear(limit.getFullYear() - 18);
  if (!birthDate || new Date(birthDate) > limit) {
    return res.status(400).json({ error: "Csak 18 éves vagy idősebb személy regisztrálhat." });
  }

  const hash = await bcrypt.hash(password, 10);
  const conn = await db.getConnection();

  try {
    await conn.beginTransaction();

    const [user] = await conn.query(
      "INSERT INTO users (username, email, password_hash, first_name, last_name, date_of_birth, id_card_number, status, email_verified_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', NOW())",
      [username, email, hash, firstName, lastName, birthDate, idCard.toUpperCase()]
    );

    await conn.query(
      "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = 'customer'",
      [user.insertId]
    );

    // új fiók 5000 VCR demó egyenleget kap
    const [wallet] = await conn.query("INSERT INTO wallets (user_id, balance) VALUES (?, 5000)", [user.insertId]);
    await conn.query(
      "INSERT INTO wallet_transactions (wallet_id, transaction_type, amount, balance_before, balance_after, description) VALUES (?, 'demo_credit', 5000, 0, 5000, 'Demó kezdőegyenleg')",
      [wallet.insertId]
    );

    await conn.commit();

    res.status(201).json({
      token: makeToken(user.insertId, username),
      user: await getUserData(user.insertId),
    });
  } catch (err) {
    await conn.rollback();
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ error: "A felhasználónév, az e-mail vagy az igazolványszám már foglalt." });
    }
    console.error(err);
    res.status(500).json({ error: "Szerverhiba" });
  } finally {
    conn.release();
  }
});

router.post("/login", async (req, res) => {
  const { login, password } = req.body || {};

  if (!login || !password) {
    return res.status(400).json({ error: "Add meg a felhasználónevet és a jelszót." });
  }

  const [rows] = await db.query(
    "SELECT id, username, password_hash, status FROM users WHERE username = ? OR email = ?",
    [login, login]
  );
  const user = rows[0];

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: "Hibás felhasználónév vagy jelszó." });
  }
  if (user.status !== "active") {
    return res.status(403).json({ error: "A fiók nem aktív." });
  }

  await db.query("UPDATE users SET last_login_at = NOW() WHERE id = ?", [user.id]);

  res.json({
    token: makeToken(user.id, user.username),
    user: await getUserData(user.id),
  });
});

// bejelentkezett felhasználó adatai (az oldal újratöltésekor kell)
router.get("/me", auth, async (req, res) => {
  res.json(await getUserData(req.user.id));
});

export default router;