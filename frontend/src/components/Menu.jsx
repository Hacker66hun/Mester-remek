import { Navbar, Nav, Container, Button } from "react-bootstrap";
import { Link, useNavigate } from "react-router-dom";

function Menu({ user, onLogout }) {
  const navigate = useNavigate();

  const isAdmin = user && (user.roles.includes("administrator") || user.roles.includes("owner"));

  function handleLogout() {
    onLogout();
    navigate("/");
  }

  return (
    <Navbar bg="dark" data-bs-theme="dark" expand="md">
      <Container fluid>
        <Navbar.Brand as={Link} to="/">
          <i className="bi bi-trophy-fill text-warning"></i> SportFogadó
        </Navbar.Brand>
        <Navbar.Toggle aria-controls="main-menu" />
        <Navbar.Collapse id="main-menu">
          <Nav className="me-auto">
            <Nav.Link as={Link} to="/">Sportok</Nav.Link>
            <Nav.Link as={Link} to="/?tab=live">Élő</Nav.Link>
            <Nav.Link as={Link} to="/?tab=finished">Eredmények</Nav.Link>
            {user && <Nav.Link as={Link} to="/my-bets">Fogadásaim</Nav.Link>}
            {user && <Nav.Link as={Link} to="/wallet">Pénztárca</Nav.Link>}
            {isAdmin && <Nav.Link as={Link} to="/admin">Admin</Nav.Link>}
          </Nav>

          {user ? (
            <div className="d-flex align-items-center gap-3 text-white">
              <span>
                <i className="bi bi-person-circle"></i> {user.username}
              </span>
              <span>{Number(user.balance).toLocaleString("hu-HU")} VCR</span>
              <Button variant="outline-light" size="sm" onClick={handleLogout}>
                Kilépés
              </Button>
            </div>
          ) : (
            <div className="d-flex gap-2">
              <Button as={Link} to="/login" variant="outline-light" size="sm">
                Belépés
              </Button>
              <Button as={Link} to="/register" variant="warning" size="sm">
                Regisztráció
              </Button>
            </div>
          )}
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}

export default Menu;