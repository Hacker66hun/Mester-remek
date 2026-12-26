import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Row, Col, Card, Form, Button, Alert } from "react-bootstrap";
import { api } from "../api";

function Register({ onLogin }) {
  const [form, setForm] = useState({
    username: "",
    email: "",
    lastName: "",
    firstName: "",
    birthDate: "",
    idCard: "",
    password: "",
  });
  const [error, setError] = useState("");
  const navigate = useNavigate();

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    try {
      const data = await api("/auth/register", "POST", form);
      onLogin(data);
      navigate("/");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Row>
      <Col md={6} className="mx-auto">
        <Card>
          <Card.Body>
            <h3 className="mb-3">Regisztráció</h3>
            {error && <Alert variant="danger">{error}</Alert>}
            <Form onSubmit={handleSubmit}>
              <Form.Group className="mb-3">
                <Form.Label>Felhasználónév</Form.Label>
                <Form.Control name="username" value={form.username} onChange={handleChange} />
              </Form.Group>
              <Form.Group className="mb-3">
                <Form.Label>E-mail-cím</Form.Label>
                <Form.Control type="email" name="email" value={form.email} onChange={handleChange} />
              </Form.Group>
              <Row>
                <Col>
                  <Form.Group className="mb-3">
                    <Form.Label>Vezetéknév</Form.Label>
                    <Form.Control name="lastName" value={form.lastName} onChange={handleChange} />
                  </Form.Group>
                </Col>
                <Col>
                  <Form.Group className="mb-3">
                    <Form.Label>Keresztnév</Form.Label>
                    <Form.Control name="firstName" value={form.firstName} onChange={handleChange} />
                  </Form.Group>
                </Col>
              </Row>
              <Form.Group className="mb-3">
                <Form.Label>Születési dátum</Form.Label>
                <Form.Control type="date" name="birthDate" value={form.birthDate} onChange={handleChange} />
              </Form.Group>
              <Form.Group className="mb-3">
                <Form.Label>Személyi igazolvány száma</Form.Label>
                <Form.Control
                  name="idCard"
                  placeholder="123456AB"
                  value={form.idCard}
                  onChange={handleChange}
                />
              </Form.Group>
              <Form.Group className="mb-3">
                <Form.Label>Jelszó</Form.Label>
                <Form.Control type="password" name="password" value={form.password} onChange={handleChange} />
                <Form.Text className="text-muted">
                  Legalább 8 karakter, betűt és számot is tartalmazzon.
                </Form.Text>
              </Form.Group>
              <Button type="submit" className="w-100">Regisztráció</Button>
            </Form>
            <p className="mt-3 mb-0">
              Már van fiókod? <Link to="/login">Belépés</Link>
            </p>
          </Card.Body>
        </Card>
      </Col>
    </Row>
  );
}

export default Register;