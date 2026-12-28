import jwt from "jsonwebtoken";
import db from "./db.js";

// Védett végpontok előtt fut le: megnézi, hogy van-e érvényes token
export default function auth(req, res, next) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Be kell jelentkezned." });
  }

  const token = header.split(" ")[1];

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (err) {
    res.status(401).json({ error: "Érvénytelen vagy lejárt token." });
  }
}

// az auth után használjuk: megnézi, hogy a felhasználó szerepköréhez tartozik-e a jogosultság
export function needPermission(permission) {
  return async function (req, res, next) {
    const [rows] = await db.query(
      `SELECT p.name FROM user_roles ur
       JOIN role_permissions rp ON rp.role_id = ur.role_id
       JOIN permissions p ON p.id = rp.permission_id
       WHERE ur.user_id = ? AND p.name = ?`,
      [req.user.id, permission]
    );

    if (rows.length === 0) {
      return res.status(403).json({ error: "Ehhez nincs jogosultságod." });
    }
    next();
  };
}