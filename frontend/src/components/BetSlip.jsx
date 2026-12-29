import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, ButtonGroup, Button, Form, ListGroup, Alert } from "react-bootstrap";
import { api } from "../api";

const MIN_STAKE = 100;
const MAX_STAKE = 50000;

// ugyanúgy számol, mint a szerver: két tizedesre lefelé kerekít
function calcReturn(stake, odds) {
  return Math.floor(Math.round(stake * odds * 10000) / 100) / 100;
}

function formatOdds(odds) {
  return odds.toFixed(2).replace(".", ",");
}

function formatMoney(n) {
  return n.toLocaleString("hu-HU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function BetSlip({ slip, user, onRemove, onPlaced }) {
  const [mode, setMode] = useState("single");
  const [stake, setStake] = useState("");
  const [message, setMessage] = useState(null);
  const [sending, setSending] = useState(false);

  const stakeNumber = Number(stake) || 0;

  let totalOdds = 1;
  slip.forEach((s) => {
    totalOdds = totalOdds * s.odds;
  });
  totalOdds = Math.round(totalOdds * 10000) / 10000;

  let totalStake = stakeNumber;
  let potential = calcReturn(stakeNumber, totalOdds);

  // egyesnél minden tipp külön fogadás, mindegyikre megy a tét
  if (mode === "single") {
    totalStake = stakeNumber * slip.length;
    potential = 0;
    slip.forEach((s) => {
      potential += calcReturn(stakeNumber, s.odds);
    });
    potential = Math.round(potential * 100) / 100;
  }

  async function placeBet() {
    setMessage(null);

    if (!user) {
      return setMessage({ type: "danger", text: "A fogadáshoz be kell jelentkezned." });
    }
    if (mode === "multiple" && slip.length < 2) {
      return setMessage({ type: "danger", text: "Kombi fogadáshoz legalább két tipp kell." });
    }
    if (!Number.isInteger(stakeNumber) || stakeNumber < MIN_STAKE || stakeNumber > MAX_STAKE) {
      return setMessage({
        type: "danger",
        text: `A tét egész szám legyen ${MIN_STAKE} és ${MAX_STAKE} VCR között.`,
      });
    }

    setSending(true);
    try {
      const data = await api("/bets", "POST", {
        type: mode,
        stake: stakeNumber,
        legs: slip.map((s) => ({ outcomeId: s.outcomeId, odds: s.odds })),
      });
      onPlaced(data.balance);
      setStake("");
      setMessage({ type: "success", text: "A fogadás elfogadva!" });
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    }
    setSending(false);
  }

  return (
    <Card>
      <Card.Header>
        <strong>Fogadószelvény</strong>
      </Card.Header>
      <Card.Body>
        <ButtonGroup className="w-100 mb-3">
          <Button variant={mode === "single" ? "dark" : "outline-dark"} onClick={() => setMode("single")}>
            Egyes
          </Button>
          <Button variant={mode === "multiple" ? "dark" : "outline-dark"} onClick={() => setMode("multiple")}>
            Kombi
          </Button>
        </ButtonGroup>

        {slip.length === 0 && <p className="text-muted">Kattints egy szorzóra a mérkőzéseknél.</p>}

        <ListGroup className="mb-3">
          {slip.map((s) => (
            <ListGroup.Item key={s.eventId} className="d-flex justify-content-between align-items-start">
              <div>
                <strong>{s.name}</strong>
                <div className="small text-muted">{s.marketName ? s.marketName + " · " : ""}{s.eventName}</div>
              </div>
              <div className="text-nowrap">
                <strong>{formatOdds(s.odds)}</strong>
                <Button variant="link" size="sm" className="text-danger p-0 ms-2" onClick={() => onRemove(s.eventId)}>
                  <i className="bi bi-x-lg"></i>
                </Button>
              </div>
            </ListGroup.Item>
          ))}
        </ListGroup>

        {mode === "multiple" && slip.length < 2 && (
          <p className="small text-muted">Kombi fogadáshoz legalább két tipp kell.</p>
        )}

        <Form.Group className="mb-3">
          <Form.Label>
            Tét (VCR){mode === "single" && slip.length > 1 ? ", tippenként" : ""}
          </Form.Label>
          <Form.Control
            type="number"
            step="1"
            min={MIN_STAKE}
            max={MAX_STAKE}
            value={stake}
            onChange={(e) => setStake(e.target.value)}
          />
        </Form.Group>

        <div className="d-flex justify-content-between">
          <span>{mode === "multiple" ? "Eredő szorzó" : "Tippek száma"}</span>
          <strong>{mode === "multiple" ? formatOdds(totalOdds) : slip.length}</strong>
        </div>
        <div className="d-flex justify-content-between">
          <span>Összes tét</span>
          <strong>{formatMoney(totalStake)} VCR</strong>
        </div>
        <div className="d-flex justify-content-between mb-3">
          <span>Lehetséges nyeremény</span>
          <strong>{formatMoney(potential)} VCR</strong>
        </div>

        <Button className="w-100" variant="warning" disabled={sending || slip.length === 0} onClick={placeBet}>
          Fogadás
        </Button>

        {!user && (
          <p className="small mt-2 mb-0">
            <Link to="/login">Jelentkezz be</Link> a fogadáshoz.
          </p>
        )}

        {message && (
          <Alert variant={message.type} className="mt-3 mb-0">
            {message.text}
          </Alert>
        )}
      </Card.Body>
    </Card>
  );
}

export default BetSlip;