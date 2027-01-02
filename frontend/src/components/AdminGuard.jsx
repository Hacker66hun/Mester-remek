import { Link } from "react-router-dom";
import { Alert } from "react-bootstrap";
import AdminMenu from "./AdminMenu";

// az admin oldalakat veszi körbe: csak adminisztrátor vagy tulajdonos láthatja őket
function AdminGuard({ user, children }) {
  if (!user) {
    return (
      <Alert variant="info">
        Az admin felülethez <Link to="/login">jelentkezz be</Link>.
      </Alert>
    );
  }

  const isAdmin = user.roles.includes("administrator") || user.roles.includes("owner");
  if (!isAdmin) {
    return <Alert variant="danger">Ehhez az oldalhoz nincs jogosultságod.</Alert>;
  }

  return (
    <div className="col-lg-10 mx-auto">
      <AdminMenu />
      {children}
    </div>
  );
}

export default AdminGuard;