import { useState, useEffect } from "react";
import { Routes, Route } from "react-router-dom";
import { api } from "./api";
import Menu from "./components/Menu";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import MyBets from "./pages/MyBets";
import Admin from "./pages/Admin";
import AdminEvents from "./pages/AdminEvents";
import AdminEventEdit from "./pages/AdminEventEdit";
import AdminGuard from "./components/AdminGuard";
import EventDetails from "./pages/EventDetails";
import Wallet from "./pages/Wallet";

function App() {
  const [user, setUser] = useState(null);
  const [slip, setSlip] = useState([]);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem("token")));

  // oldal újratöltésekor a mentett tokenből visszaállítjuk a belépést
  useEffect(() => {
    if (localStorage.getItem("token")) {
      api("/auth/me")
        .then(setUser)
        .catch(() => localStorage.removeItem("token"))
        .finally(() => setLoading(false));
    }
  }, []);

  function saveLogin(data) {
    localStorage.setItem("token", data.token);
    setUser(data.user);
  }

  function logout() {
    localStorage.removeItem("token");
    setUser(null);
    setSlip([]);
  }

  // szorzóra kattintás: ráteszi a szelvényre, vagy leveszi onnan
  function toggleSelection(event, outcome, market) {
    const names = { home: event.home, draw: "Döntetlen", away: event.away };
    const item = {
      eventId: event.id,
      outcomeId: outcome.id,
      eventName: event.home + " – " + event.away,
      name: names[outcome.key] || outcome.name,
      marketName: market ? market.name : null,
      odds: outcome.odds,
    };

    const existing = slip.find((s) => s.eventId === event.id);
    if (existing && existing.outcomeId === outcome.id) {
      setSlip(slip.filter((s) => s.eventId !== event.id));
    } else if (existing) {
      // ugyanabból a mérkőzésből másik kimenetel
      setSlip(slip.map((s) => (s.eventId === event.id ? item : s)));
    } else {
      setSlip([...slip, item]);
    }
  }

  function removeSelection(eventId) {
    setSlip(slip.filter((s) => s.eventId !== eventId));
  }

  // a nyeremények kifizetése után frissíteni kell az egyenleget
  function refreshUser() {
    api("/auth/me")
      .then(setUser)
      .catch(() => {});
  }

  function betPlaced(newBalance) {
    setUser({ ...user, balance: newBalance });
    setSlip([]);
  }

  if (loading) {
    return <p className="p-3">Betöltés...</p>;
  }

  return (
    <>
      <Menu user={user} onLogout={logout} />
      <div className="container-fluid py-3">
        <Routes>
          <Route
            path="/"
            element={
              <Home
                user={user}
                slip={slip}
                onSelect={toggleSelection}
                onRemove={removeSelection}
                onPlaced={betPlaced}
              />
            }
          />
          <Route path="/login" element={<Login onLogin={saveLogin} />} />
          <Route path="/register" element={<Register onLogin={saveLogin} />} />
          <Route path="/my-bets" element={<MyBets user={user} onRefresh={refreshUser} />} />
          <Route path="/wallet" element={<Wallet user={user} onRefresh={refreshUser} />} />
          <Route
            path="/events/:id"
            element={
              <EventDetails
                user={user}
                slip={slip}
                onSelect={toggleSelection}
                onRemove={removeSelection}
                onPlaced={betPlaced}
              />
            }
          />
          <Route path="/admin" element={<AdminGuard user={user}><Admin /></AdminGuard>} />
          <Route path="/admin/events" element={<AdminGuard user={user}><AdminEvents /></AdminGuard>} />
          <Route path="/admin/events/:id" element={<AdminGuard user={user}><AdminEventEdit /></AdminGuard>} />
        </Routes>
      </div>
    </>
  );
}

export default App;