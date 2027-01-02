import { Nav } from "react-bootstrap";
import { NavLink } from "react-router-dom";

function AdminMenu() {
  return (
    <Nav variant="tabs" className="mb-3">
      <Nav.Item>
        <Nav.Link as={NavLink} to="/admin" end>Eredmények</Nav.Link>
      </Nav.Item>
      <Nav.Item>
        <Nav.Link as={NavLink} to="/admin/events">Események</Nav.Link>
      </Nav.Item>
    </Nav>
  );
}

export default AdminMenu;