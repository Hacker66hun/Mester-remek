import { useState, useEffect } from "react";
import { Routes, Route } from "react-router-dom";
import { api } from "./api";
import Menu from "./components/Menu";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";

function App() {
  const [user, setUser] = useState(null);

  // oldal újratöltésekor a mentett tokenből visszaállítjuk a belépést
  useEffect(() => {
    if (localStorage.getItem("token")) {
      api("/auth/me")
        .then(setUser)
        .catch(() => localStorage.removeItem("token"));
    }
  }, []);

  function saveLogin(data) {
    localStorage.setItem("token", data.token);
    setUser(data.user);
  }

  function logout() {
    localStorage.removeItem("token");
    setUser(null);
  }

  return (
    <>
      <Menu user={user} onLogout={logout} />
      <div className="container-fluid py-3">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login onLogin={saveLogin} />} />
          <Route path="/register" element={<Register onLogin={saveLogin} />} />
        </Routes>
      </div>
    </>
  );
}

export default App;