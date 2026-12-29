import db from "./db.js";

// hiba, amit a felhasználónak is meg akarunk mutatni
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function sendError(res, err) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error(err);
  res.status(500).json({ error: "Szerverhiba" });
}

// a műveletet egy tranzakcióban futtatja: ha hiba van, mindent visszavon
export async function inTransaction(work) {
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

// nyeremény: két tizedesre lefelé kerekítve
export function calcReturn(stake, odds) {
  return Math.floor(Math.round(stake * odds * 10000) / 100) / 100;
}

export async function writeAudit(conn, userId, action, entityType, entityId, details) {
  await conn.query(
    "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)",
    [userId, action, entityType, String(entityId), JSON.stringify(details || {})]
  );
}