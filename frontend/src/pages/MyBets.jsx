import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Card, Badge, Alert } from "react-bootstrap";
import { api } from "../api";

const betStatus = {
  accepted: ["Függőben", "warning"],
  won: ["Nyertes", "success"],
  lost: ["Vesztes", "danger"],
  void: ["Érvénytelen", "secondary"],
  partially_void: ["Részben érvénytelen", "info"],
};

const legStatus = {
  won: "Nyert",
  lost: "Vesztett",
  void: "Érvénytelen",
};

function formatMoney(n) {
  return Number(n).toLocaleString("hu-HU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function MyBets({ user, onRefresh }) {
  const [bets, setBets] = useState([]);
  const [error, setError] = useState("");

  const userId = user ? user.id : null;

  useEffect(() => {
    if (userId) {
      api("/bets")
        .then(setBets)
        .catch((err) => setError(err.message));
      onRefresh(); // egyenleg frissítése (kifizetett nyeremények miatt)
    }
  }, [userId]);

  if (!user) {
    return (
      <Alert variant="info">
        A fogadásaid megtekintéséhez <Link to="/login">jelentkezz be</Link>.
      </Alert>
    );
  }

  return (
    <div className="col-lg-8 mx-auto">
      <h3 className="mb-3">Fogadásaim</h3>
      {error && <Alert variant="danger">{error}</Alert>}
      {bets.length === 0 && !error && <p className="text-muted">Még nincs fogadásod.</p>}

      {bets.map((bet) => {
        const [statusText, statusColor] = betStatus[bet.status] || [bet.status, "secondary"];
        const settled = bet.status !== "accepted";

        return (
          <Card className="mb-3" key={bet.reference}>
            <Card.Header className="d-flex justify-content-between align-items-center">
              <span>
                <strong>{bet.type === "single" ? "Egyes" : "Kombi"}</strong>
                <small className="text-muted ms-2">
                  {new Date(bet.createdAt).toLocaleString("hu-HU")}
                </small>
              </span>
              <Badge bg={statusColor}>{statusText}</Badge>
            </Card.Header>
            <Card.Body>
              {bet.legs.map((leg, i) => (
                <div key={i} className="d-flex justify-content-between mb-1">
                  <span>
                    <strong>{leg.selection}</strong>
                    <small className="text-muted"> · {leg.event} · {leg.market}</small>
                    {legStatus[leg.status] && <small className="ms-2">({legStatus[leg.status]})</small>}
                  </span>
                  <span>{Number(leg.odds).toFixed(2).replace(".", ",")}</span>
                </div>
              ))}
              <hr />
              <div className="d-flex justify-content-between">
                <span>Tét</span>
                <strong>{formatMoney(bet.stake)} VCR</strong>
              </div>
              <div className="d-flex justify-content-between">
                <span>Szorzó</span>
                <strong>{Number(bet.totalOdds).toFixed(2).replace(".", ",")}</strong>
              </div>
              <div className="d-flex justify-content-between">
                <span>{settled ? "Kifizetett összeg" : "Lehetséges nyeremény"}</span>
                <strong>{formatMoney(settled ? bet.actualReturn : bet.potentialReturn)} VCR</strong>
              </div>
            </Card.Body>
          </Card>
        );
      })}
    </div>
  );
}

export default MyBets;