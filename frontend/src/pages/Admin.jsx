import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Table, Button, Form, Alert } from "react-bootstrap";
import { api } from "../api";

function Admin({ user }) {
  const [events, setEvents] = useState([]);
  const [scores, setScores] = useState({});
  const [message, setMessage] = useState(null);

  const isAdmin = Boolean(user && (user.roles.includes("administrator") || user.roles.includes("owner")));

  function loadEvents() {
    api("/events")
      .then((all) => setEvents(all.filter((e) => e.status !== "finished")))
      .catch((err) => setMessage({ type: "danger", text: err.message }));
  }

  useEffect(() => {
    if (isAdmin) {
      loadEvents();
    }
  }, [isAdmin]);

  function changeScore(eventId, side, value) {
    const current = scores[eventId] || {};
    setScores({ ...scores, [eventId]: { ...current, [side]: value } });
  }

  async function startEvent(event) {
    try {
      await api(`/admin/events/${event.id}/start`, "POST");
      setMessage({ type: "success", text: `${event.home} – ${event.away}: elindítva, a fogadás lezárult.` });
      loadEvents();
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    }
  }

  async function saveResult(event) {
    const s = scores[event.id] || {};
    if (s.home === undefined || s.home === "" || s.away === undefined || s.away === "") {
      return setMessage({ type: "danger", text: "Add meg mindkét csapat eredményét." });
    }

    try {
      const data = await api(`/admin/events/${event.id}/result`, "POST", {
        homeScore: Number(s.home),
        awayScore: Number(s.away),
      });
      setMessage({
        type: "success",
        text: `${event.home} – ${event.away}: lezárva (${s.home}–${s.away}). Elszámolt fogadások: ${data.settledBets}.`,
      });
      loadEvents();
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    }
  }

  if (!user) {
    return (
      <Alert variant="info">
        Az admin felülethez <Link to="/login">jelentkezz be</Link>.
      </Alert>
    );
  }
  if (!isAdmin) {
    return <Alert variant="danger">Ehhez az oldalhoz nincs jogosultságod.</Alert>;
  }

  return (
    <div className="col-lg-10 mx-auto">
      <h3 className="mb-3">Mérkőzések kezelése</h3>
      <p className="text-muted">
        Az eredmény rögzítésekor a mérkőzés lezárul, a rá kötött fogadások pedig elszámolódnak.
      </p>

      {message && (
        <Alert variant={message.type} dismissible onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <Table bordered hover responsive>
        <thead>
          <tr>
            <th>Mérkőzés</th>
            <th>Kezdés</th>
            <th>Állapot</th>
            <th>Eredmény</th>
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
              <td>{e.status === "live" ? "Folyamatban" : "Fogadható"}</td>
              <td>
                <div className="d-flex gap-1 align-items-center">
                  <Form.Control
                    type="number"
                    min="0"
                    size="sm"
                    style={{ width: "70px" }}
                    value={(scores[e.id] || {}).home ?? ""}
                    onChange={(ev) => changeScore(e.id, "home", ev.target.value)}
                  />
                  <span>:</span>
                  <Form.Control
                    type="number"
                    min="0"
                    size="sm"
                    style={{ width: "70px" }}
                    value={(scores[e.id] || {}).away ?? ""}
                    onChange={(ev) => changeScore(e.id, "away", ev.target.value)}
                  />
                </div>
              </td>
              <td className="text-nowrap">
                {e.status === "scheduled" && (
                  <Button size="sm" variant="outline-secondary" className="me-2" onClick={() => startEvent(e)}>
                    Elindítás
                  </Button>
                )}
                <Button size="sm" variant="success" onClick={() => saveResult(e)}>
                  Lezárás
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      {events.length === 0 && <p className="text-muted">Nincs lezáratlan mérkőzés.</p>}
    </div>
  );
}

export default Admin;