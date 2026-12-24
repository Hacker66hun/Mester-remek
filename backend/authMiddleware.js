import jwt from "jsonwebtoken";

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