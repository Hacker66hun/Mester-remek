import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Table, Button, Form, Row, Col, Card, Alert, Badge } from "react-bootstrap";
import { api } from "../api";

// a hozzáadható piacok és a kimenetelek nevei
const extraMarkets = {
  over_under_2_5: { name: "Gólok száma (2,5)", labels: ["Több mint 2,5 gól", "Kevesebb mint 2,5 gól"] },
  btts: { name: "Mindkét csapat szerez gólt", labels: ["Igen", "Nem"] },
};

// az ISO időpontot a datetime-local mező formátumára alakítja
function toLocalInput(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function AdminEventEdit() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [event, setEvent] = useState(null);
  const [form, setForm] = useState({ start: "", closes: "", venue: "", note: "" });
  const [odds, setOdds] = useState({});
  const [newMarket, setNewMarket] = useState({ type: "over_under_2_5", odds1: "", odds2: "" });
  const [message, setMessage] = useState(null);

  function load() {
    api("/events/" + id)
      .then((data) => {
        setEvent(data);
        setForm({
          start: toLocalInput(data.start),
          closes: toLocalInput(data.closes),
          venue: data.venue || "",
          note: data.note || "",
        });
        const values = {};
        data.markets.forEach((m) => m.outcomes.forEach((o) => (values[o.id] = String(o.odds))));
        setOdds(values);
      })
      .catch((err) => setMessage({ type: "danger", text: err.message }));
  }

  useEffect(() => {
    load();
  }, [id]);

  // egy művelet lefuttatása: siker esetén üzenet és újratöltés, hiba esetén piros üzenet
  async function run(action, successText) {
    setMessage(null);
    try {
      await action();
      setMessage({ type: "success", text: successText });
      load();
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    }
  }

  function saveEvent(e) {
    e.preventDefault();
    run(
      () =>
        api("/admin/events/" + id, "PUT", {
          start: form.start ? new Date(form.start).toISOString() : "",
          closes: form.closes ? new Date(form.closes).toISOString() : "",
          venue: form.venue,
          note: form.note,
        }),
      "A mérkőzés adatai elmentve."
    );
  }

  function saveOdds(outcomeId) {
    run(
      () => api(`/admin/outcomes/${outcomeId}/odds`, "PATCH", { odds: Number(odds[outcomeId]) }),
      "A szorzó módosítva."
    );
  }

  function toggleMarket(market) {
    const status = market.status === "open" ? "suspended" : "open";
    run(
      () => api("/admin/markets/" + market.id, "PATCH", { status }),
      status === "suspended" ? "A piac felfüggesztve." : "A piac újra nyitva."
    );
  }

  function addMarket(e) {
    e.preventDefault();
    run(
      () =>
        api(`/admin/events/${id}/markets`, "POST", {
          type: newMarket.type,
          odds: [Number(newMarket.odds1), Number(newMarket.odds2)],
        }),
      "A piac hozzáadva."
    );
  }

  async function deleteEvent() {
    if (!window.confirm("Biztosan törlöd a mérkőzést?")) {
      return;
    }
    try {
      await api("/admin/events/" + id, "DELETE");
      navigate("/admin/events");
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    }
  }

  if (!event) {
    return message ? <Alert variant="danger">{message.text}</Alert> : <p>Betöltés...</p>;
  }

  const editable = event.status === "scheduled";
  const labels = extraMarkets[newMarket.type].labels;

  return (
    <div>
      <Link to="/admin/events">&larr; Vissza az eseményekhez</Link>
      <h3 className="my-3">
        {event.home} – {event.away}
      </h3>

      {!editable && (
        <Alert variant="secondary">Ez a mérkőzés már nem fogadható, ezért az adatai nem módosíthatók.</Alert>
      )}
      {message && (
        <Alert variant={message.type} dismissible onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <Card className="mb-4">
        <Card.Header>Mérkőzés adatai</Card.Header>
        <Card.Body>
          <Form onSubmit={saveEvent}>
            <Row>
              <Col md={3} className="mb-3">
                <Form.Label>Kezdés</Form.Label>
                <Form.Control type="datetime-local" disabled={!editable} value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
              </Col>
              <Col md={3} className="mb-3">
                <Form.Label>Fogadás zárása</Form.Label>
                <Form.Control type="datetime-local" disabled={!editable} value={form.closes} onChange={(e) => setForm({ ...form, closes: e.target.value })} />
              </Col>
              <Col md={3} className="mb-3">
                <Form.Label>Helyszín</Form.Label>
                <Form.Control disabled={!editable} value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} />
              </Col>
              <Col md={3} className="mb-3">
                <Form.Label>Megjegyzés</Form.Label>
                <Form.Control disabled={!editable} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
              </Col>
            </Row>
            <Button type="submit" disabled={!editable}>Mentés</Button>
          </Form>
        </Card.Body>
      </Card>

      {event.markets.map((market) => (
        <Card className="mb-3" key={market.id}>
          <Card.Header className="d-flex justify-content-between align-items-center">
            <span>
              {market.name}{" "}
              {market.status !== "open" && <Badge bg="secondary">{market.status === "suspended" ? "Felfüggesztve" : "Lezárva"}</Badge>}
            </span>
            {editable && (
              <Button size="sm" variant="outline-secondary" onClick={() => toggleMarket(market)}>
                {market.status === "open" ? "Felfüggesztés" : "Újranyitás"}
              </Button>
            )}
          </Card.Header>
          <Table className="mb-0" responsive>
            <tbody>
              {market.outcomes.map((o) => (
                <tr key={o.id}>
                  <td>{o.name}</td>
                  <td style={{ width: "140px" }}>
                    <Form.Control
                      type="number"
                      step="0.01"
                      size="sm"
                      disabled={!editable}
                      value={odds[o.id] ?? ""}
                      onChange={(e) => setOdds({ ...odds, [o.id]: e.target.value })}
                    />
                  </td>
                  <td className="text-end" style={{ width: "110px" }}>
                    <Button size="sm" variant="success" disabled={!editable} onClick={() => saveOdds(o.id)}>
                      Mentés
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ))}

      {editable && (
        <Card className="mb-4">
          <Card.Header>Új piac hozzáadása</Card.Header>
          <Card.Body>
            <Form onSubmit={addMarket}>
              <Row>
                <Col md={4} className="mb-3">
                  <Form.Label>Piac</Form.Label>
                  <Form.Select value={newMarket.type} onChange={(e) => setNewMarket({ ...newMarket, type: e.target.value })}>
                    {Object.entries(extraMarkets).map(([key, m]) => (
                      <option key={key} value={key}>{m.name}</option>
                    ))}
                  </Form.Select>
                </Col>
                <Col md={3} className="mb-3">
                  <Form.Label>{labels[0]}</Form.Label>
                  <Form.Control type="number" step="0.01" value={newMarket.odds1} onChange={(e) => setNewMarket({ ...newMarket, odds1: e.target.value })} />
                </Col>
                <Col md={3} className="mb-3">
                  <Form.Label>{labels[1]}</Form.Label>
                  <Form.Control type="number" step="0.01" value={newMarket.odds2} onChange={(e) => setNewMarket({ ...newMarket, odds2: e.target.value })} />
                </Col>
                <Col md={2} className="mb-3 d-flex align-items-end">
                  <Button type="submit" className="w-100">Hozzáadás</Button>
                </Col>
              </Row>
            </Form>
            <Form.Text className="text-muted">
              Az eredmény rögzítésekor ezek a piacok is automatikusan elszámolódnak.
            </Form.Text>
          </Card.Body>
        </Card>
      )}

      <Button variant="outline-danger" onClick={deleteEvent}>
        Mérkőzés törlése
      </Button>
      <span className="text-muted ms-2 small">Csak akkor törölhető, ha nincs rá kötött fogadás.</span>
    </div>
  );
}

export default AdminEventEdit;