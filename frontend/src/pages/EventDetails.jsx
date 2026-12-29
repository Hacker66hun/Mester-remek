import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { Row, Col, Card, Button, Alert, Badge } from "react-bootstrap";
import { api } from "../api";
import { sportNames } from "../sportNames";
import { statusText } from "../components/EventCard";
import BetSlip from "../components/BetSlip";

function formatOdds(odds) {
  return odds.toFixed(2).replace(".", ",");
}

function formatDate(value) {
  return new Date(value).toLocaleString("hu-HU", { dateStyle: "short", timeStyle: "short" });
}

function EventDetails({ user, slip, onSelect, onRemove, onPlaced }) {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/events/" + id)
      .then(setEvent)
      .catch((err) => setError(err.message));
  }, [id]);

  if (error) {
    return <Alert variant="danger">{error}</Alert>;
  }
  if (!event) {
    return <p>Betöltés...</p>;
  }

  const selectedIds = slip.map((s) => s.outcomeId);

  return (
    <Row>
      <Col lg={8} className="mb-3">
        <Link to="/">&larr; Vissza a mérkőzésekhez</Link>

        <Card className="my-3">
          <Card.Body>
            <small className="text-muted">
              {sportNames[event.sport] || event.sport} · {event.competition}
            </small>
            <h3>
              {event.home} – {event.away}
            </h3>
            <div className="mb-2">
              <strong>{statusText(event)}</strong>
            </div>
            <div className="small text-muted">
              <div>Kezdés: {formatDate(event.start)}</div>
              <div>Fogadás zárása: {formatDate(event.closes)}</div>
              {event.venue && <div>Helyszín: {event.venue}</div>}
              {event.note && <div>Megjegyzés: {event.note}</div>}
            </div>
          </Card.Body>
        </Card>

        {event.markets.map((market) => (
          <Card className="mb-3" key={market.id}>
            <Card.Header>
              {market.name}{" "}
              {market.status === "suspended" && <Badge bg="secondary">Felfüggesztve</Badge>}
            </Card.Header>
            <Card.Body className="d-flex gap-2 flex-wrap">
              {market.outcomes.map((outcome) => (
                <Button
                  key={outcome.id}
                  variant={selectedIds.includes(outcome.id) ? "warning" : "outline-dark"}
                  disabled={!market.canBet}
                  onClick={() => onSelect(event, outcome, market)}
                  style={{ minWidth: "140px" }}
                >
                  <small className="d-block">{outcome.name}</small>
                  <strong>{formatOdds(outcome.odds)}</strong>
                </Button>
              ))}
            </Card.Body>
          </Card>
        ))}
      </Col>

      <Col lg={4}>
        <BetSlip slip={slip} user={user} onRemove={onRemove} onPlaced={onPlaced} />
      </Col>
    </Row>
  );
}

export default EventDetails;