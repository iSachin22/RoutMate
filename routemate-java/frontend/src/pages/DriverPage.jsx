import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { api, asArray, formatMoney, getSession, pushNotification } from '../api.js';
import { CITIES } from '../data/cities.js';
import NavBar from '../components/NavBar.jsx';
import RouteMap from '../components/RouteMap.jsx';
import WaypointEditor from '../components/WaypointEditor.jsx';
import TripCard from '../components/TripCard.jsx';
import BookingsModal from '../components/BookingsModal.jsx';

function defaultDepartureLocal() {
  const d = new Date(Date.now() + 2 * 3600 * 1000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Driver dashboard: Live Route Map + Stats + Full Trip CRUD & Lifecycle + OTP Verification. */
export default function DriverPage() {
  const session = getSession();
  const [waypoints, setWaypoints] = useState([0, 1]); // Pune → Mumbai
  const [form, setForm] = useState({
    availableSeats: 3,
    availableBootKg: 15,
    baseFare: 350,
    departureTime: defaultDepartureLocal(),
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [publishAlert, setPublishAlert] = useState(null);
  const [publishing, setPublishing] = useState(false);

  const [trips, setTrips] = useState([]);
  const [tripsLoading, setTripsLoading] = useState(true);
  const [tripsError, setTripsError] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED'

  const [modalTrip, setModalTrip] = useState(null);

  const mapPoints = useMemo(() => waypoints.map((idx) => CITIES[idx]), [waypoints]);

  const stats = useMemo(() => {
    const activeTrips = trips.filter((t) => t.status === 'SCHEDULED' || t.status === 'IN_PROGRESS').length;
    const completedTrips = trips.filter((t) => t.status === 'COMPLETED').length;
    const totalSeats = trips
      .filter((t) => t.status === 'SCHEDULED')
      .reduce((acc, t) => acc + (Number(t.availableSeats) || 0), 0);
    const estValue = trips
      .filter((t) => t.status !== 'CANCELLED')
      .reduce((acc, t) => acc + (Number(t.baseFare) || 0) * Math.max(1, Number(t.availableSeats) || 1), 0);
    return { totalTrips: trips.length, activeTrips, completedTrips, totalSeats, estValue };
  }, [trips]);

  const filteredTrips = useMemo(() => {
    if (statusFilter === 'ALL') return trips;
    return trips.filter((t) => t.status === statusFilter);
  }, [trips, statusFilter]);

  const loadTrips = useCallback(() => {
    setTripsLoading(true);
    setTripsError('');
    api.getDriverTrips(session.userId)
      .then((data) => setTrips(asArray(data, 'trips')))
      .catch((err) => setTripsError(err.userMessage || err.message))
      .finally(() => setTripsLoading(false));
  }, [session.userId]);

  useEffect(() => {
    loadTrips();
  }, [loadTrips]);

  const publish = async (e) => {
    e.preventDefault();
    setPublishAlert(null);
    const errors = {};
    for (let i = 1; i < waypoints.length; i += 1) {
      if (waypoints[i] === waypoints[i - 1]) errors.waypoints = 'Choose different cities for consecutive points.';
    }
    const seats = Number(form.availableSeats);
    const boot = Number(form.availableBootKg);
    const fare = Number(form.baseFare);
    if (!Number.isInteger(seats) || seats < 1) errors.seats = 'Offer at least 1 seat.';
    if (!Number.isFinite(boot) || boot < 0) errors.boot = 'Boot capacity must be 0 or more.';
    if (!Number.isFinite(fare) || fare <= 0) errors.fare = 'Base fare must be a positive amount.';
    if (!form.departureTime) errors.departure = 'Pick a departure date and time.';
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    const chosen = waypoints.map((idx) => CITIES[idx]);
    const payload = {
      driverId: session.userId,
      originName: chosen[0].name,
      destinationName: chosen[chosen.length - 1].name,
      routeWaypoints: chosen.map((c) => ({ lng: c.lng, lat: c.lat })),
      availableSeats: seats,
      availableBootKg: boot,
      baseFare: fare,
      departureTime: new Date(form.departureTime).toISOString(),
    };

    setPublishing(true);
    try {
      const trip = await api.publishTrip(payload);
      setPublishAlert({
        type: 'success',
        message: `Trip published! Trip ID: ${trip?.tripId || 'created'}`,
      });
      pushNotification('New Trip Published', `${chosen[0].name} → ${chosen[chosen.length - 1].name} is live!`);
      setWaypoints([0, 1]);
      setForm({ availableSeats: 3, availableBootKg: 15, baseFare: 350, departureTime: defaultDepartureLocal() });
      loadTrips();
    } catch (err) {
      setPublishAlert({ type: 'danger', message: err.userMessage || err.message });
    } finally {
      setPublishing(false);
    }
  };

  return (
    <>
      <NavBar
        subtitle="Driver"
        onSelectSavedRoute={(oIdx, dIdx) => setWaypoints([oIdx, dIdx])}
      />
      <Container className="rm-container">
        {/* Driver KPI & Earnings Summary */}
        <Row className="g-3 mb-4">
          <Col xs={6} md={3}>
            <div className="stat-tile">
              <div className="stat-label">Active Trips</div>
              <div className="stat-value">{stats.activeTrips}</div>
            </div>
          </Col>
          <Col xs={6} md={3}>
            <div className="stat-tile">
              <div className="stat-label">Completed Rides</div>
              <div className="stat-value">{stats.completedTrips}</div>
            </div>
          </Col>
          <Col xs={6} md={3}>
            <div className="stat-tile">
              <div className="stat-label">Open Seats</div>
              <div className="stat-value">{stats.totalSeats}</div>
            </div>
          </Col>
          <Col xs={6} md={3}>
            <div className="stat-tile" style={{ background: '#FFFDF7', borderColor: '#FDE68A' }}>
              <div className="stat-label">Route Capacity Value</div>
              <div className="stat-value">{formatMoney(stats.estValue)}</div>
            </div>
          </Col>
        </Row>

        {/* Live Route Preview Map */}
        <RouteMap points={mapPoints} height="250px" />

        <Row className="g-4">
          <Col lg={5}>
            <Card className="rm-card p-4">
              <div className="rm-section-label">Publish</div>
              <h5 className="mb-1">Publish a new trip</h5>
              <p className="text-muted small mb-3">
                Select stops below — the road route updates live on the map above.
              </p>
              {publishAlert && (
                <Alert variant={publishAlert.type} onClose={() => setPublishAlert(null)} dismissible>
                  {publishAlert.message}
                </Alert>
              )}
              <Form onSubmit={publish} noValidate>
                <Form.Group className="mb-3">
                  <Form.Label>Route waypoints</Form.Label>
                  <WaypointEditor value={waypoints} onChange={setWaypoints} />
                  {fieldErrors.waypoints && (
                    <div className="text-danger small mt-1">{fieldErrors.waypoints}</div>
                  )}
                </Form.Group>
                <Row className="g-3">
                  <Col xs={6}>
                    <Form.Group>
                      <Form.Label>Available seats</Form.Label>
                      <Form.Control
                        type="number" min={1} max={8} step={1}
                        value={form.availableSeats}
                        isInvalid={!!fieldErrors.seats}
                        onChange={(e) => setForm({ ...form, availableSeats: e.target.value })}
                      />
                      <Form.Control.Feedback type="invalid">{fieldErrors.seats}</Form.Control.Feedback>
                    </Form.Group>
                  </Col>
                  <Col xs={6}>
                    <Form.Group>
                      <Form.Label>Boot capacity (kg)</Form.Label>
                      <Form.Control
                        type="number" min={0} max={500} step={1}
                        value={form.availableBootKg}
                        isInvalid={!!fieldErrors.boot}
                        onChange={(e) => setForm({ ...form, availableBootKg: e.target.value })}
                      />
                      <Form.Control.Feedback type="invalid">{fieldErrors.boot}</Form.Control.Feedback>
                    </Form.Group>
                  </Col>
                  <Col xs={6}>
                    <Form.Group>
                      <Form.Label>Base fare (₹)</Form.Label>
                      <Form.Control
                        type="number" min={1} step={1}
                        value={form.baseFare}
                        isInvalid={!!fieldErrors.fare}
                        onChange={(e) => setForm({ ...form, baseFare: e.target.value })}
                      />
                      <Form.Control.Feedback type="invalid">{fieldErrors.fare}</Form.Control.Feedback>
                    </Form.Group>
                  </Col>
                  <Col xs={6}>
                    <Form.Group>
                      <Form.Label>Departure</Form.Label>
                      <Form.Control
                        type="datetime-local"
                        value={form.departureTime}
                        isInvalid={!!fieldErrors.departure}
                        onChange={(e) => setForm({ ...form, departureTime: e.target.value })}
                      />
                      <Form.Control.Feedback type="invalid">{fieldErrors.departure}</Form.Control.Feedback>
                    </Form.Group>
                  </Col>
                </Row>
                <Button className="btn-rm w-100 mt-4" type="submit" disabled={publishing}>
                  {publishing ? 'Publishing…' : 'Publish Trip'}
                </Button>
              </Form>
            </Card>
          </Col>

          <Col lg={7}>
            <Card className="rm-card p-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div>
                  <div className="rm-section-label">Manage Trips</div>
                  <h5 className="mb-0">Your published trips ({filteredTrips.length})</h5>
                </div>
                <Button variant="outline-dark" size="sm" onClick={loadTrips}>↻ Refresh</Button>
              </div>

              {/* Status Filter Pills */}
              <div className="d-flex flex-wrap gap-2 mb-3">
                {[
                  { key: 'ALL', label: 'All' },
                  { key: 'SCHEDULED', label: 'Scheduled' },
                  { key: 'IN_PROGRESS', label: 'In Progress' },
                  { key: 'COMPLETED', label: 'Completed' },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    className={`btn btn-sm rounded-pill fw-bold ${
                      statusFilter === f.key ? 'btn-dark' : 'btn-outline-secondary'
                    }`}
                    onClick={() => setStatusFilter(f.key)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {tripsLoading && (
                <div className="empty-state">
                  <Spinner animation="border" size="sm" className="me-2" /> Loading your trips…
                </div>
              )}
              {!tripsLoading && tripsError && <Alert variant="danger">{tripsError}</Alert>}
              {!tripsLoading && !tripsError && filteredTrips.length === 0 && (
                <div className="empty-state">No trips in this category.</div>
              )}
              {!tripsLoading &&
                filteredTrips.map((trip) => (
                  <TripCard
                    key={trip.tripId}
                    trip={trip}
                    onViewBookings={() => setModalTrip(trip)}
                    onTripChanged={loadTrips}
                  />
                ))}
            </Card>
          </Col>
        </Row>
        <p className="footer-note">RouteMate · Live Corridor Maps &amp; OTP Verified Carpooling</p>
      </Container>

      <BookingsModal show={!!modalTrip} onHide={() => setModalTrip(null)} trip={modalTrip} />
    </>
  );
}
