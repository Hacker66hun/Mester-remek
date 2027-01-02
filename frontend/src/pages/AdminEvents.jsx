import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Table, Button, Form, Row, Col, Card, Alert, Badge } from "react-bootstrap";
import { api } from "../api";
import { sportNames } from "../sportNames";

const emptyForm = {
  competitionId: "",
  home: "",
  away: "",
  start: "",
  closes: "",
  venue: "",
  note: "",
  oddsHome: "",
  oddsDraw: "",
  oddsAway: "",
};

const statusNames = {
  scheduled: "Fogadható",
  live: "Folyamatban",
  finished: "Lezárult",
};

function AdminEvents() {
  const [events, setEvents] = useState([]);
  const [competitions, setCompetitions] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [message, setMessage] = useState(null);

  function loadEvents() {
    api("/events")
      .then(setEvents)
      .catch((err) => setMessage({ type: "danger", text: err.message }));
  }

  useEffect(() => {
    loadEvents();
    api("/competitions").then(setCompetitions);
  }, []);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function createEvent(e) {
    e.preventDefault();
    setMessage(null);

    try {
      await api("/admin/events", "POST", {
        competitionId: Number(form.competitionId),
        home: form.home,
        away: form.away,
        start: form.start ? new Date(form.start).toISOString() : "",
        closes: form.closes ? new Date(form.closes).toISOString() : null,
        venue: form.venue,
        note: form.note,
        oddsHome: Number(form.oddsHome),
        oddsDraw: form.oddsDraw === "" ? null : Number(form.oddsDraw),
        oddsAway: Number(form.oddsAway),
      });
      setMessage({ type: "success", text: "A mérkőzés létrejött." });
      setForm(emptyForm);
      loadEvents();
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    }
  }

  return (
    <div>
      <h3 className="mb-3">Események kezelése</h3>

      {message && (
        <Alert variant={message.type} dismissible onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <Card className="mb-4">
        <Card.Header>Új mérkőzés</Card.Header>
        <Card.Body>
          <Form onSubmit={createEvent}>
            <Row>
              <Col md={4} className="mb-3">
                <Form.Label>Bajnokság</Form.Label>
                <Form.Select name="competitionId" value={form.competitionId} onChange={handleChange}>
                  <option value="">Válassz...</option>
                  {competitions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {sportNames[c.sport] || c.sport} – {c.name}
                    </option>
                  ))}
                </Form.Select>
              </Col>
              <Col md={4} className="mb-3">
                <Form.Label>Hazai csapat</Form.Label>
                <Form.Control name="home" value={form.home} onChange={handleChange} />
              </Col>
              <Col md={4} className="mb-3">
                <Form.Label>Vendég csapat</Form.Label>
                <Form.Control name="away" value={form.away} onChange={handleChange} />
              </Col>
            </Row>
            <Row>
              <Col md={3} className="mb-3">
                <Form.Label>Kezdés</Form.Label>
                <Form.Control type="datetime-local" name="start" value={form.start} onChange={handleChange} />
              </Col>
              <Col md={3} className="mb-3">
                <Form.Label>Fogadás zárása</Form.Label>
                <Form.Control type="datetime-local" name="closes" value={form.closes} onChange={handleChange} />
                <Form.Text className="text-muted">Üresen: 5 perccel a kezdés előtt</Form.Text>
              </Col>
              <Col md={3} className="mb-3">
                <Form.Label>Helyszín</Form.Label>
                <Form.Control name="venue" value={form.venue} onChange={handleChange} />
              </Col>
              <Col md={3} className="mb-3">
                <Form.Label>Megjegyzés</Form.Label>
                <Form.Control name="note" value={form.note} onChange={handleChange} />
              </Col>
            </Row>
            <Row>
              <Col md={3} className="mb-3">
                <Form.Label>Hazai szorzó (1)</Form.Label>
                <Form.Control type="number" step="0.01" name="oddsHome" value={form.oddsHome} onChange={handleChange} />
              </Col>
              <Col md={3} className="mb-3">
                <Form.Label>Döntetlen szorzó (X)</Form.Label>
                <Form.Control type="number" step="0.01" name="oddsDraw" value={form.oddsDraw} onChange={handleChange} />
                <Form.Text className="text-muted">Üresen: nincs döntetlen</Form.Text>
              </Col>
              <Col md={3} className="mb-3">
                <Form.Label>Vendég szorzó (2)</Form.Label>
                <Form.Control type="number" step="0.01" name="oddsAway" value={form.oddsAway} onChange={handleChange} />
              </Col>
              <Col md={3} className="mb-3 d-flex align-items-end">
                <Button type="submit" variant="success" className="w-100">
                  Mérkőzés létrehozása
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      <Table bordered hover responsive>
        <thead>
          <tr>
            <th>Mérkőzés</th>
            <th>Kezdés</th>
            <th>Állapot</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id}>
              <td>
                <strong>{e.home} – {e.away}</strong>
                <div className="small text-muted">{e.competition}</div>
              </td>
              <td>{new Date(e.start).toLocaleString("hu-HU", { dateStyle: "short", timeStyle: "short" })}</td>
              <td>
                <Badge bg={e.status === "scheduled" ? "success" : e.status === "live" ? "danger" : "secondary"}>
                  {statusNames[e.status] || e.status}
                </Badge>
              </td>
              <td className="text-end">
                <Button as={Link} to={"/admin/events/" + e.id} size="sm" variant="outline-dark">
                  Szerkesztés
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

export default AdminEvents;