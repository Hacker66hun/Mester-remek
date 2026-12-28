import express from "express";
import { randomUUID } from "crypto";
import db from "../db.js";
import auth from "../authMiddleware.js";

const router = express.Router();

const MIN_DEPOSIT = 100;
const MAX_DEPOSIT = 100000;
const PAGE_SIZE = 10;

router.get("/", auth, async (req, res) => {
  const [rows] = await db.query("SELECT balance, currency, status FROM wallets WHERE user_id = ?", [req.user.id]);
  res.json(rows[0]);
});

// tranzakciós napló, lapozva (?page=1)
router.get("/transactions", auth, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);

  const [wallets] = await db.query("SELECT id FROM wallets WHERE user_id = ?", [req.user.id]);
  const walletId = wallets[0].id;

  const [count] = await db.query("SELECT COUNT(*) AS total FROM wallet_transactions WHERE wallet_id = ?", [walletId]);
  const [rows] = await db.query(
    `SELECT id, transaction_type, amount, balance_after, description, created_at
     FROM wallet_transactions
     WHERE wallet_id = ?
     ORDER BY id DESC
     LIMIT ? OFFSET ?`,
    [walletId, PAGE_SIZE, (page - 1) * PAGE_SIZE]
  );

  res.json({
    page: page,
    totalPages: Math.max(1, Math.ceil(count[0].total / PAGE_SIZE)),
    items: rows.map((t) => ({
      id: t.id,
      type: t.transaction_type,
      amount: t.amount,
      balanceAfter: t.balance_after,
      description: t.description,
      createdAt: t.created_at,
    })),
  });
});

// egyenleg feltöltése (szimulált fizetés, a "szolgáltató" azonnal jóváhagyja)
router.post("/deposits", auth, async (req, res) => {
  const { amount } = req.body || {};

  if (!Number.isInteger(amount) || amount < MIN_DEPOSIT || amount > MAX_DEPOSIT) {
    return res.status(400).json({ error: `A feltöltés egész szám legyen ${MIN_DEPOSIT} és ${MAX_DEPOSIT} VCR között.` });
  }

  const conn = await db.getConnection();

  try {
    await conn.beginTransaction();

    const [wallets] = await conn.query("SELECT id, balance, status FROM wallets WHERE user_id = ? FOR UPDATE", [req.user.id]);
    const wallet = wallets[0];

    if (wallet.status !== "active") {
      await conn.rollback();
      return res.status(403).json({ error: "A pénztárca jelenleg nem aktív." });
    }

    const [payment] = await conn.query(
      "INSERT INTO payments (wallet_id, payment_type, amount, status, provider_reference, processed_at) VALUES (?, 'deposit', ?, 'completed', ?, NOW())",
      [wallet.id, amount, "SIM-" + randomUUID().slice(0, 8).toUpperCase()]
    );

    const newBalance = Math.round((wallet.balance + amount) * 100) / 100;
    await conn.query(
      "INSERT INTO wallet_transactions (wallet_id, payment_id, transaction_type, amount, balance_before, balance_after, description) VALUES (?, ?, 'deposit', ?, ?, ?, 'Egyenleg feltöltése')",
      [wallet.id, payment.insertId, amount, wallet.balance, newBalance]
    );
    await conn.query("UPDATE wallets SET balance = ? WHERE id = ?", [newBalance, wallet.id]);

    await conn.commit();
    res.status(201).json({ balance: newBalance });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: "Szerverhiba" });
  } finally {
    conn.release();
  }
});

export default router;