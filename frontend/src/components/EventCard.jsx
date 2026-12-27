import { Card, Button } from "react-bootstrap";

const labels = { home: "1", draw: "X", away: "2" };

function formatOdds(odds) {
  return odds.toFixed(2).replace(".", ",");
}

function statusText(event) {
  if (event.status === "live") {
    return `ÉLŐ ${event.clock || ""} · ${event.homeScore}–${event.awayScore}`;
  }
  if (event.status === "finished") {
    return `Vége ${event.homeScore}–${event.awayScore}`;
  }
  return new Date(event.start).toLocaleString("hu-HU", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

// selected: annak a kimenetelnek az azonosítója, ami már a szelvényen van
function EventCard({ event, featured, selected, onSelect }) {
  return (
    <Card className={featured ? "mb-3 bg-primary text-white" : "mb-2"}>
      <Card.Body className="d-flex justify-content-between align-items-center flex-wrap gap-3">
        <div>
          <small className={featured ? "" : "text-muted"}>
            {event.competition} · {statusText(event)}
          </small>
          <h5 className="mb-0">
            {event.home} – {event.away}
          </h5>
          <small className={featured ? "" : "text-muted"}>{event.venue}</small>
        </div>

        <div className="d-flex gap-2">
          {event.outcomes.map((outcome) => (
            <Button
              key={outcome.id}
              variant={selected === outcome.id ? "warning" : featured ? "light" : "outline-dark"}
              disabled={!event.canBet}
              onClick={() => onSelect(event, outcome)}
              style={{ minWidth: "70px" }}
            >
              <small className="d-block">{labels[outcome.key]}</small>
              <strong>{formatOdds(outcome.odds)}</strong>
            </Button>
          ))}
        </div>
      </Card.Body>
    </Card>
  );
}

export default EventCard;