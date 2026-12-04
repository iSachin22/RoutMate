import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { api, asArray, formatMoney, getSession, pushNotification } from '../api.js';
import { CITIES } from '../data/cities.js';
import NavBar from '../components/NavBar.jsx';
import RouteMap from '../components/RouteMap.jsx';
import WaypointEditor from '../components/WaypointEditor.jsx';
import TripCard from '../components/TripCard.jsx';
import BookingsModal from '../components/BookingsModal.jsx';

const VEHICLE_KEY = 'rm_driverVehicle';

function loadVehicle() {
  try {
    return (
      JSON.parse(localStorage.getItem(VEHICLE_KEY) || 'null') || {
        model: 'Maruti Swift Dzire',
        plate: 'MH-12-RM-2026',
        ac: true,
      }
    );
  } catch {
    return { model: 'Maruti Swift Dzire', plate: 'MH-12-RM-2026', ac: true };
  }
}

function defaultDepartureLocal() {
  const d = new Date(Date.now() + 2 * 3600 * 1000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Driver dashboard: Live GPS & First-Customer Pickup Navigation + Stats + Trip CRUD. */
export default function DriverPage() {
  const session = getSession();
  const [waypoints, setWaypoints] = useState([0, 1]); // Pune → Mumbai
  const [focusedTrip, setFocusedTrip] = useState(null);
  const [activePickupTarget, setActivePickupTarget] = useState(null); // { trip, customer }

  const [form, setForm] = useState({
    availableSeats: 3,
    availableBootKg: 15,
    baseFare: 350,
    departureTime: defaultDepartureLocal(),
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [publishAlert, setPublishAlert] = useState(null);
  const [publishing, setPublishing] = useState(false);

  const [vehicle, setVehicle] = useState(loadVehicle);
  const [editingVehicle, setEditingVehicle] = useState(false);

  const [trips, setTrips] = useState([]);
  const [tripsLoading, setTripsLoading] = useState(true);
  const [tripsError, setTripsError] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [modalTrip, setModalTrip] = useState(null);

  const mapPoints = useMemo(() => {
    // Priority 1: Active ride started -> show First Customer's exact Pickup -> Drop
    if (activePickupTarget?.customer) {
      const c = activePickupTarget.customer;
      const t = activePickupTarget.trip;
      if (Number.isFinite(c.pickupLat) && Number.isFinite(c.pickupLng) && Number.isFinite(c.dropLat) && Number.isFinite(c.dropLng)) {
        return [
          { name: `${c.passengerName || 'Customer'} Pickup (${c.originName || t.originName})`, lat: c.pickupLat, lng: c.pickupLng },
          { name: `${c.passengerName || 'Customer'} Drop (${c.destinationName || t.destinationName})`, lat: c.dropLat, lng: c.dropLng },
        ];
      }
    }
    // Priority 2: Focused trip route
    if (focusedTrip?.routeWaypoints?.length >= 2) {
      return focusedTrip.routeWaypoints.map((w, i) => ({
        name:
          i === 0
            ? focusedTrip.originName
            : i === focusedTrip.routeWaypoints.length - 1
            ? focusedTrip.destinationName
            : `Stop ${i}`,
        lat: w.lat,
        lng: w.lng,
      }));
    }
    // Priority 3: Draft waypoints
    return waypoints.map((idx) => CITIES[idx]);
  }, [waypoints, focusedTrip, activePickupTarget]);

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

  const saveVehicle = (e) => {
    e.preventDefault();
    localStorage.setItem(VEHICLE_KEY, JSON.stringify(vehicle));
    setEditingVehicle(false);
    pushNotification('Vehicle Updated', `${vehicle.model} (${vehicle.plate}) saved.`);
  };

  const openFirstCustomerGoogleMaps = () => {
    if (!activePickupTarget?.customer) return;
    const c = activePickupTarget.customer;
    const destCoords = `${c.pickupLat},${c.pickupLng}`;
    const finalDropCoords = `${c.dropLat},${c.dropLng}`;
    // Direct Google Maps Turn-by-Turn from Driver's Current Location -> Customer Pickup -> Customer Drop
    const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(finalDropCoords)}&waypoints=${encodeURIComponent(destCoords)}&travelmode=driving`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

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
      setFocusedTrip(null);
      setActivePickupTarget(null);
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
        onSelectSavedRoute={(oIdx, dIdx) => {
          setFocusedTrip(null);
          setActivePickupTarget(null);
          setWaypoints([oIdx, dIdx]);
        }}
      />
      <Container className="rm-container">
        {/* Active Ride First-Customer Pickup Navigation Banner */}
        {activePickupTarget && (
          <Card
            className="p-3 mb-3"
            style={{
              background: '#111111',
              color: '#ffffff',
              borderRadius: '20px',
              border: '2px solid #F5B81C',
              boxShadow: '0 16px 36px rgba(17,17,17,0.28)',
            }}
          >
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div>
                <div className="small fw-bold text-uppercase" style={{ color: '#F5B81C', letterSpacing: '0.08em' }}>
                  🟢 Active Ride · First Customer Pickup Route
                </div>
                {activePickupTarget.customer ? (
                  <div className="mt-1">
                    <span className="fw-bold fs-6">
                      Passenger: {activePickupTarget.customer.passengerName || 'Customer'}
                    </span>{' '}
                    <Badge bg="warning" text="dark" className="ms-1">
                      {activePickupTarget.customer.bookingType === 'PARCEL'
                        ? `📦 ${activePickupTarget.customer.parcelWeightKg} kg Parcel`
                        : `💺 ${activePickupTarget.customer.bookedSeats || activePickupTarget.customer.seatsBooked} Seat(s)`}
                    </Badge>
                    <div className="small opacity-75 mt-1">
                      Pickup: <strong>{activePickupTarget.customer.originName}</strong> → Drop:{' '}
                      <strong>{activePickupTarget.customer.destinationName}</strong> · Fare:{' '}
                      <strong>{formatMoney(activePickupTarget.customer.calculatedFare ?? activePickupTarget.customer.totalFare)}</strong>
                    </div>
                  </div>
                ) : (
                  <div className="small mt-1">
                    Ride started for <strong>{activePickupTarget.trip.originName} → {activePickupTarget.trip.destinationName}</strong> (no bookings yet).
                  </div>
                )}
              </div>

              <div className="d-flex flex-wrap gap-2">
                {activePickupTarget.customer && (
                  <Button
                    className="btn-gold"
                    size="sm"
                    onClick={openFirstCustomerGoogleMaps}
                  >
                    🧭 Navigate to Customer Pickup
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline-light"
                  onClick={() => setModalTrip(activePickupTarget.trip)}
                  style={{ borderRadius: '12px' }}
                >
                  🔐 Verify OTP
                </Button>
                <Button
                  size="sm"
                  variant="outline-secondary"
                  onClick={() => setActivePickupTarget(null)}
                  style={{ borderRadius: '12px' }}
                >
                  ✕
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* Vehicle & KYC Verification Banner */}
        <Card className="rm-card p-3 mb-3">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div className="d-flex flex-wrap align-items-center gap-2">
              <span className="rm-brand-badge" style={{ width: 32, height: 32 }}>🚗</span>
              <div>
                <span className="fw-bold text-dark">{vehicle.model}</span>{' '}
                <Badge bg="dark" className="ms-1 font-monospace">{vehicle.plate}</Badge>{' '}
                <Badge bg="warning" text="dark" className="ms-1">
                  {vehicle.ac ? '❄️ AC' : 'Non-AC'}
                </Badge>{' '}
                <Badge bg="success" className="ms-1">✓ KYC Verified</Badge>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline-dark"
              onClick={() => setEditingVehicle((v) => !v)}
              style={{ borderRadius: '10px', fontWeight: 700 }}
            >
              {editingVehicle ? 'Close' : '✏️ Edit Vehicle'}
            </Button>
          </div>

          {editingVehicle && (
            <Form onSubmit={saveVehicle} className="mt-3 pt-3 border-top">
              <Row className="g-2 align-items-end">
                <Col sm={5}>
                  <Form.Label className="small mb-1">Car Model</Form.Label>
                  <Form.Control
                    size="sm"
                    value={vehicle.model}
                    onChange={(e) => setVehicle({ ...vehicle, model: e.target.value })}
                  />
                </Col>
                <Col sm={4}>
                  <Form.Label className="small mb-1">Registration Plate</Form.Label>
                  <Form.Control
                    size="sm"
                    value={vehicle.plate}
                    onChange={(e) => setVehicle({ ...vehicle, plate: e.target.value.toUpperCase() })}
                  />
                </Col>
                <Col sm={3} className="d-flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={vehicle.ac ? 'dark' : 'outline-secondary'}
                    onClick={() => setVehicle({ ...vehicle, ac: !vehicle.ac })}
                  >
                    {vehicle.ac ? '❄️ AC' : 'Non-AC'}
                  </Button>
                  <Button type="submit" size="sm" className="btn-gold flex-grow-1">
                    Save
                  </Button>
                </Col>
              </Row>
            </Form>
          )}
        </Card>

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

        {/* Driver Navigation Map with Live GPS + Google Maps Turn-by-Turn Launch */}
        {focusedTrip && !activePickupTarget && (
          <div className="d-flex justify-content-between align-items-center mb-2 px-1">
            <span className="small fw-bold">
              🧭 Navigating Trip: {focusedTrip.originName} → {focusedTrip.destinationName}
            </span>
            <Button size="sm" variant="outline-dark" onClick={() => setFocusedTrip(null)}>
              Reset to Draft Route
            </Button>
          </div>
        )}
        <RouteMap points={mapPoints} height="300px" enableDriverGps />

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
                  <WaypointEditor
                    value={waypoints}
                    onChange={(next) => {
                      setFocusedTrip(null);
                      setActivePickupTarget(null);
                      setWaypoints(next);
                    }}
                  />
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
                    onFocusMap={(t) => {
                      setActivePickupTarget(null);
                      setFocusedTrip(t);
                      window.scrollTo({ top: 180, behavior: 'smooth' });
                    }}
                    onStartWithCustomer={(t, firstCustomer) => {
                      setFocusedTrip(t);
                      setActivePickupTarget({ trip: t, customer: firstCustomer });
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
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
