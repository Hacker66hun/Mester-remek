import "dotenv/config";
import express from "express";
import cors from "cors"; // a React (5173-as port) más porton fut, mint a szerver (3000-es port), és enélkül a böngésző blokkolja a kéréseket
import mysql from "mysql2/promise";

const app = express();
app.use(cors());
app.use(express.json());

const db = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    decimalNumbers: true,
});

app.get("/api/sports", async (req, res) => {
    try {
        const [rows] = await db.query(
            "SELECT id, name, slug FROM sports WHERE is_active = 1"
        );
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Szerverhiba" });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Szerver fut: http://localhost:${PORT}`));