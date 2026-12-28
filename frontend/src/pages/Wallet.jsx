import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Row, Col, Card, Form, Button, Table, Alert } from "react-bootstrap";
import { api } from "../api";

const MIN_DEPOSIT = 100;
const MAX_DEPOSIT = 100000;

const typeNames = {
  demo_credit: "Demó jóváírás",
  bet_stake: "Fogadási tét",
  bet_payout: "Nyeremény",
  bet_refund: "Visszatérítés",
  manual_adjustment: "Kézi korrekció",
  deposit: "Feltöltés",
  withdrawal: "Kifizetés",
  withdrawal_reversal: "Kifizetés visszavonása",
};

function formatMoney(n) {
  return Number(n).toLocaleString("hu-HU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function Wallet({ user, onRefresh }) {
  const [balance, setBalance] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState(null);

  const userId = user ? user.id : null;

  function loadTransactions(pageNumber) {
    api("/wallet/transactions?page=" + pageNumber)
      .then((data) => {
        setTransactions(data.items);
        setPage(data.page);
        setTotalPages(data.totalPages);
      })
      .catch((err) => setMessage({ type: "danger", text: err.message }));
  }

  useEffect(() => {
    if (userId) {
      api("/wallet")
        .then((data) => setBalance(data.balance))
        .catch((err) => setMessage({ type: "danger", text: err.message }));
      loadTransactions(1);
    }
  }, [userId]);

  async function deposit() {
    setMessage(null);
    const value = Number(amount);

    if (!Number.isInteger(value) || value < MIN_DEPOSIT || value > MAX_DEPOSIT) {
      return setMessage({
        type: "danger",
        text: `A feltöltés egész szám legyen ${MIN_DEPOSIT} és ${MAX_DEPOSIT.toLocaleString("hu-HU")} VCR között.`,
      });
    }

    try {
      const data = await api("/wallet/deposits", "POST", { amount: value });
      setBalance(data.balance);
      setAmount("");
      loadTransactions(1);
      onRefresh(); // a menüben lévő egyenleg is frissüljön
      setMessage({ type: "success", text: `Sikeres feltöltés: ${value.toLocaleString("hu-HU")} VCR.` });
    } catch (err) {
      setMessage({ type: "danger", text: err.message });
    }
  }

  if (!user) {
    return (
      <Alert variant="info">
        A pénztárcád megtekintéséhez <Link to="/login">jelentkezz be</Link>.
      </Alert>
    );
  }

  return (
    <div className="col-lg-9 mx-auto">
      <h3 className="mb-3">Pénztárca</h3>

      {message && (
        <Alert variant={message.type} dismissible onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <Row className="mb-4">
        <Col md={5} className="mb-3">
          <Card className="h-100">
            <Card.Body>
              <div className="text-muted">Egyenleg</div>
              <div className="fs-2 fw-bold">{balance === null ? "..." : formatMoney(balance) + " VCR"}</div>
            </Card.Body>
          </Card>
        </Col>
        <Col md={7} className="mb-3">
          <Card className="h-100">
            <Card.Body>
              <Card.Title>Egyenleg feltöltése</Card.Title>
              <div className="d-flex gap-2 mb-2">
                {[1000, 5000, 10000].map((v) => (
                  <Button key={v} variant="outline-secondary" size="sm" onClick={() => setAmount(String(v))}>
                    {v.toLocaleString("hu-HU")}
                  </Button>
                ))}
              </div>
              <div className="d-flex gap-2">
                <Form.Control
                  type="number"
                  step="1"
                  min={MIN_DEPOSIT}
                  max={MAX_DEPOSIT}
                  placeholder="Összeg (VCR)"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <Button variant="success" onClick={deposit}>
                  Feltöltés
                </Button>
              </div>
              <Form.Text className="text-muted">
                Szimulált fizetés, valódi pénzmozgás nincs. Összeg: {MIN_DEPOSIT}–{MAX_DEPOSIT.toLocaleString("hu-HU")} VCR.
              </Form.Text>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      <h5>Tranzakciók</h5>
      <Table striped responsive>
        <thead>
          <tr>
            <th>Időpont</th>
            <th>Típus</th>
            <th className="text-end">Összeg</th>
            <th className="text-end">Egyenleg utána</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((t) => (
            <tr key={t.id}>
              <td>{new Date(t.createdAt).toLocaleString("hu-HU")}</td>
              <td>{typeNames[t.type] || t.type}</td>
              <td className={"text-end " + (t.amount < 0 ? "text-danger" : "text-success")}>
                {t.amount > 0 ? "+" : ""}
                {formatMoney(t.amount)}
              </td>
              <td className="text-end">{formatMoney(t.balanceAfter)}</td>
            </tr>
          ))}
        </tbody>
      </Table>

      <div className="d-flex justify-content-between align-items-center">
        <Button variant="outline-dark" size="sm" disabled={page <= 1} onClick={() => loadTransactions(page - 1)}>
          Előző
        </Button>
        <span className="text-muted">
          {page} / {totalPages}. oldal
        </span>
        <Button variant="outline-dark" size="sm" disabled={page >= totalPages} onClick={() => loadTransactions(page + 1)}>
          Következő
        </Button>
      </div>
    </div>
  );
}

export default Wallet;