import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Button, Form, Row, Col, Card, Alert } from "react-bootstrap";
import { api } from "../api";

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

      <Button variant="outline-danger" onClick={deleteEvent}>
        Mérkőzés törlése
      </Button>
      <span className="text-muted ms-2 small">Csak akkor törölhető, ha nincs rá kötött fogadás.</span>
    </div>
  );
}

export default AdminEventEdit;