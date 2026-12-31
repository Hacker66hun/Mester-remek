import "dotenv/config";
import express from "express";
import cors from "cors"; // a React (5173-as port) más porton fut, mint a szerver (3000-es port), és enélkül a böngésző blokkolja a kéréseket
import authRoutes from "./routes/authRoutes.js";
import eventRoutes from "./routes/eventRoutes.js";
import betRoutes from "./routes/betRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import walletRoutes from "./routes/walletRoutes.js";
import adminEventRoutes from "./routes/adminEventRoutes.js";
import adminMarketRoutes from "./routes/adminMarketRoutes.js";

const app = express();
app.use(cors());
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/bets", betRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/admin", adminEventRoutes);
app.use("/api/admin", adminMarketRoutes);
app.use("/api", eventRoutes);

app.use((error, req, res, next) => {
    console.error(error);
    res.status(500).json({ error: "Szerverhiba" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Szerver fut: http://localhost:${PORT}`));