import { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { api, getSession } from '../api.js';

/** Login / Signup with warm-gold mobility hero & role selection. */
export default function LoginPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('login');
  const [alert, setAlert] = useState(null);
  const [busy, setBusy] = useState(false);

  const [login, setLogin] = useState({ email: '', password: '' });
  const [register, setRegister] = useState({
    name: '', email: '', password: '', confirm: '', role: 'PASSENGER',
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const session = getSession();
    if (session) navigate(session.role === 'DRIVER' ? '/driver' : '/passenger', { replace: true });
  }, [navigate]);

  const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  const doLogin = async (e) => {
    e.preventDefault();
    setAlert(null);
    const errs = {};
    if (!isEmail(login.email)) errs.loginEmail = 'Enter a valid email address.';
    if (!login.password) errs.loginPassword = 'Password is required.';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setBusy(true);
    try {
      const data = await api.login({ email: login.email, password: login.password });
      navigate(data.role === 'DRIVER' ? '/driver' : '/passenger', { replace: true });
    } catch (err) {
      setAlert({ type: 'danger', message: err.userMessage || err.message });
    } finally {
      setBusy(false);
    }
  };

  const doRegister = async (e) => {
    e.preventDefault();
    setAlert(null);
    const errs = {};
    if (register.name.trim().length < 2) errs.regName = 'Please enter your full name.';
    if (!isEmail(register.email)) errs.regEmail = 'Enter a valid email address.';
    if (register.password.length < 6) errs.regPassword = 'Password must be at least 6 characters.';
    if (register.confirm !== register.password) errs.regConfirm = 'Passwords do not match.';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setBusy(true);
    try {
      await api.register({
        name: register.name.trim(),
        email: register.email,
        password: register.password,
        role: register.role,
      });
      const data = await api.login({ email: register.email, password: register.password });
      navigate(data.role === 'DRIVER' ? '/driver' : '/passenger', { replace: true });
    } catch (err) {
      if (err.kind === 'AUTH') {
        setAlert({ type: 'warning', message: 'Account created, but automatic sign-in failed. Please sign in manually.' });
        setTab('login');
        setLogin({ email: register.email, password: '' });
      } else {
        setAlert({ type: 'danger', message: err.userMessage || err.message });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <aside className="auth-hero">
        <div className="auth-script-logo">RouteMate</div>

        {/* Clean White Sports Sedan Vector */}
        <svg className="auth-car-illustration" viewBox="0 0 360 150" fill="none" aria-hidden="true">
          <ellipse cx="180" cy="132" rx="145" ry="11" fill="rgba(17,17,17,0.22)" />
          <path
            d="M42 96c2-14 14-24 34-28l44-26c18-10 42-14 74-14 34 0 60 8 82 24l28 16c18 4 30 14 32 28v14c0 6-5 11-11 11h-19a26 26 0 0 1-52 0H124a26 26 0 0 1-52 0H53c-6 0-11-5-11-11V96Z"
            fill="#ffffff"
            stroke="#111111"
            strokeWidth="4"
          />
          <path
            d="M118 44h66c26 0 46 6 64 20H96l22-20Z"
            fill="#1f2937"
          />
          <circle cx="98" cy="119" r="21" fill="#111111" />
          <circle cx="98" cy="119" r="10" fill="#e5e7eb" />
          <circle cx="280" cy="119" r="21" fill="#111111" />
          <circle cx="280" cy="119" r="10" fill="#e5e7eb" />
          <path d="M318 84h16v10h-16z" fill="#f5b81c" />
        </svg>

        <h1>OnTimeRide</h1>
        <p className="lead">
          The easiest and quickest way to book shared seats &amp; send parcels across cities.
        </p>

        <div className="auth-dots" aria-hidden="true">
          <span />
          <span className="active" />
          <span />
        </div>

        <ul className="hero-list">
          <li><span className="hero-dot">1</span><span>Publish your trip in one tap with preset routes.</span></li>
          <li><span className="hero-dot">2</span><span>Live fare calculation for seats &amp; boot parcels.</span></li>
          <li><span className="hero-dot">3</span><span>4-digit OTP pickup verification for every booking.</span></li>
        </ul>
      </aside>

      <main className="auth-panel">
        <Container fluid>
          <Row className="justify-content-center">
            <Col>
              <Card className="auth-card">
                <div className="brand-chip mb-3">
                  <span className="rm-brand-badge">RM</span>
                  RouteMate
                </div>
                <h2>Get Started</h2>
                <p className="auth-sub">Sign in to your account or register as a Passenger / Driver.</p>

                {alert && <Alert variant={alert.type} onClose={() => setAlert(null)} dismissible>{alert.message}</Alert>}

                <div className="nav-auth" role="tablist">
                  <button type="button" className={tab === 'login' ? 'active' : ''} onClick={() => setTab('login')}>
                    Sign In
                  </button>
                  <button type="button" className={tab === 'register' ? 'active' : ''} onClick={() => setTab('register')}>
                    Create Account
                  </button>
                </div>

                {tab === 'login' ? (
                  <Form onSubmit={doLogin} noValidate>
                    <Form.Group className="mb-3">
                      <Form.Label>Email address</Form.Label>
                      <Form.Control
                        type="email"
                        placeholder="you@example.com"
                        value={login.email}
                        isInvalid={!!errors.loginEmail}
                        onChange={(e) => setLogin({ ...login, email: e.target.value })}
                      />
                      <Form.Control.Feedback type="invalid">{errors.loginEmail}</Form.Control.Feedback>
                    </Form.Group>
                    <Form.Group className="mb-4">
                      <Form.Label>Password</Form.Label>
                      <Form.Control
                        type="password"
                        placeholder="••••••••"
                        value={login.password}
                        isInvalid={!!errors.loginPassword}
                        onChange={(e) => setLogin({ ...login, password: e.target.value })}
                      />
                      <Form.Control.Feedback type="invalid">{errors.loginPassword}</Form.Control.Feedback>
                    </Form.Group>
                    <Button className="btn-rm w-100" type="submit" disabled={busy}>
                      {busy ? <Spinner animation="border" size="sm" /> : 'Get Started · Sign In'}
                    </Button>
                  </Form>
                ) : (
                  <Form onSubmit={doRegister} noValidate>
                    <Form.Group className="mb-3">
                      <Form.Label>Full name</Form.Label>
                      <Form.Control
                        placeholder="e.g. Sachin Rathod"
                        value={register.name}
                        isInvalid={!!errors.regName}
                        onChange={(e) => setRegister({ ...register, name: e.target.value })}
                      />
                      <Form.Control.Feedback type="invalid">{errors.regName}</Form.Control.Feedback>
                    </Form.Group>
                    <Form.Group className="mb-3">
                      <Form.Label>Email address</Form.Label>
                      <Form.Control
                        type="email"
                        placeholder="you@example.com"
                        value={register.email}
                        isInvalid={!!errors.regEmail}
                        onChange={(e) => setRegister({ ...register, email: e.target.value })}
                      />
                      <Form.Control.Feedback type="invalid">{errors.regEmail}</Form.Control.Feedback>
                    </Form.Group>
                    <Form.Group className="mb-3">
                      <Form.Label>Password</Form.Label>
                      <Form.Control
                        type="password"
                        placeholder="At least 6 characters"
                        value={register.password}
                        isInvalid={!!errors.regPassword}
                        onChange={(e) => setRegister({ ...register, password: e.target.value })}
                      />
                      <Form.Control.Feedback type="invalid">{errors.regPassword}</Form.Control.Feedback>
                    </Form.Group>
                    <Form.Group className="mb-3">
                      <Form.Label>Confirm password</Form.Label>
                      <Form.Control
                        type="password"
                        placeholder="Repeat your password"
                        value={register.confirm}
                        isInvalid={!!errors.regConfirm}
                        onChange={(e) => setRegister({ ...register, confirm: e.target.value })}
                      />
                      <Form.Control.Feedback type="invalid">{errors.regConfirm}</Form.Control.Feedback>
                    </Form.Group>
                    <Form.Group className="mb-4">
                      <Form.Label className="d-block">Choose your role</Form.Label>
                      {['PASSENGER', 'DRIVER'].map((r) => (
                        <label
                          key={r}
                          className={`role-card ${register.role === r ? 'role-card-selected' : ''}`}
                        >
                          <input
                            type="radio"
                            name="registerRole"
                            checked={register.role === r}
                            onChange={() => setRegister({ ...register, role: r })}
                          />
                          <span>
                            <strong>{r === 'PASSENGER' ? 'Passenger' : 'Driver'}</strong>
                            <small>
                              {r === 'PASSENGER'
                                ? 'Book seats or send parcels on shared routes.'
                                : 'Publish trips, manage bookings, verify OTPs.'}
                            </small>
                          </span>
                        </label>
                      ))}
                    </Form.Group>
                    <Button className="btn-rm w-100" type="submit" disabled={busy}>
                      {busy ? <Spinner animation="border" size="sm" /> : 'Create Account'}
                    </Button>
                  </Form>
                )}
              </Card>
            </Col>
          </Row>
        </Container>
      </main>
    </div>
  );
}
