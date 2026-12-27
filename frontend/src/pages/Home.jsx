import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Row, Col, ListGroup, Form, Button, ButtonGroup, Alert } from "react-bootstrap";
import { api } from "../api";
import EventCard from "../components/EventCard";
import BetSlip from "../components/BetSlip";

const sportNames = {
  football: "Labdarúgás",
  basketball: "Kosárlabda",
  tennis: "Tenisz",
  "ice-hockey": "Jégkorong",
  handball: "Kézilabda",
  volleyball: "Röplabda",
  motorsport: "Motorsport",
  "american-football": "Amerikai futball",
};

const tabs = [
  ["today", "Ma"],
  ["tomorrow", "Holnap"],
  ["live", "Élő"],
  ["finished", "Lezárult"],
];

function sameDay(a, b) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

function Home({ user, slip, onSelect, onRemove, onPlaced }) {
  const [sports, setSports] = useState([]);
  const [competitions, setCompetitions] = useState([]);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState("");

  const [sport, setSport] = useState(null);
  const [competition, setCompetition] = useState(null);
  const [search, setSearch] = useState("");

  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") || "today";

  useEffect(() => {
    Promise.all([api("/sports"), api("/competitions"), api("/events")])
      .then(([s, c, e]) => {
        setSports(s);
        setCompetitions(c);
        setEvents(e);
      })
      .catch(() => setError("Nem sikerült betölteni az adatokat. Fut a szerver?"));
  }, []);

  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);

  const shownEvents = events.filter((e) => {
    if (sport && e.sport !== sport) return false;
    if (competition && e.competitionId !== competition) return false;

    // keresésnél minden fülön keresünk
    if (search) {
      const text = (e.home + " " + e.away + " " + e.competition).toLowerCase();
      return text.includes(search.toLowerCase());
    }

    if (tab === "today") return e.status === "scheduled" && sameDay(e.start, today);
    if (tab === "tomorrow") return e.status === "scheduled" && sameDay(e.start, tomorrow);
    if (tab === "live") return e.status === "live";
    return e.status === "finished";
  });

  const shownCompetitions = competitions.filter((c) => !sport || c.sport === sport);
  const featured = events.find((e) => e.featured && e.canBet);

  function chooseSport(slug) {
    setSport(slug);
    setCompetition(null);
  }

  // ha a mérkőzésből már van tipp a szelvényen, megadja a kimenetel azonosítóját
  function selectedFor(event) {
    const item = slip.find((s) => s.eventId === event.id);
    return item ? item.outcomeId : null;
  }

  return (
    <Row>
      <Col lg={3} className="mb-3">
        <h5>Sportágak</h5>
        <ListGroup className="mb-4">
          <ListGroup.Item action active={sport === null} onClick={() => chooseSport(null)}>
            Összes sportág
          </ListGroup.Item>
          {sports.map((s) => (
            <ListGroup.Item
              key={s.id}
              action
              active={sport === s.slug}
              onClick={() => chooseSport(s.slug)}
            >
              {sportNames[s.slug] || s.name}
            </ListGroup.Item>
          ))}
        </ListGroup>

        <h5>Bajnokságok</h5>
        <ListGroup>
          <ListGroup.Item action active={competition === null} onClick={() => setCompetition(null)}>
            Összes bajnokság
          </ListGroup.Item>
          {shownCompetitions.map((c) => (
            <ListGroup.Item
              key={c.id}
              action
              active={competition === c.id}
              onClick={() => setCompetition(c.id)}
            >
              {c.name}
            </ListGroup.Item>
          ))}
        </ListGroup>
      </Col>

      <Col lg={6} className="mb-3">
        {error && <Alert variant="danger">{error}</Alert>}

        {featured && !search && (
          <>
            <h5>Kiemelt esemény</h5>
            <EventCard
              event={featured}
              featured
              selected={selectedFor(featured)}
              onSelect={onSelect}
            />
          </>
        )}

        <Form.Control
          className="my-3"
          placeholder="Keresés (mérkőzés, csapat, bajnokság...)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <ButtonGroup className="mb-3">
          {tabs.map(([key, label]) => (
            <Button
              key={key}
              variant={tab === key ? "dark" : "outline-dark"}
              onClick={() => setSearchParams({ tab: key })}
            >
              {label}
            </Button>
          ))}
        </ButtonGroup>

        <h4>Mérkőzések</h4>
        {shownEvents.length === 0 && !error && (
          <p className="text-muted">Nincs a szűrésnek megfelelő mérkőzés.</p>
        )}
        {shownEvents.map((e) => (
          <EventCard key={e.id} event={e} selected={selectedFor(e)} onSelect={onSelect} />
        ))}
      </Col>

      <Col lg={3}>
        <BetSlip slip={slip} user={user} onRemove={onRemove} onPlaced={onPlaced} />
      </Col>
    </Row>
  );
}

export default Home;