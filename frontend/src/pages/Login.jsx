import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Row, Col, Card, Form, Button, Alert } from "react-bootstrap";
import { api } from "../api";

function Login({ onLogin }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    try {
      const data = await api("/auth/login", "POST", { login, password });
      onLogin(data);
      navigate("/");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Row>
      <Col md={5} className="mx-auto">
        <Card>
          <Card.Body>
            <h3 className="mb-3">Belépés</h3>
            {error && <Alert variant="danger">{error}</Alert>}
            <Form onSubmit={handleSubmit}>
              <Form.Group className="mb-3">
                <Form.Label>Felhasználónév vagy e-mail</Form.Label>
                <Form.Control value={login} onChange={(e) => setLogin(e.target.value)} />
              </Form.Group>
              <Form.Group className="mb-3">
                <Form.Label>Jelszó</Form.Label>
                <Form.Control
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Form.Group>
              <Button type="submit" className="w-100">Belépés</Button>
            </Form>
            <p className="mt-3 mb-0">
              Nincs még fiókod? <Link to="/register">Regisztráció</Link>
            </p>
          </Card.Body>
        </Card>
      </Col>
    </Row>
  );
}

export default Login;