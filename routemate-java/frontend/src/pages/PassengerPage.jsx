import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import {
  addSavedRoute,
  api,
  asArray,
  formatDateTime,
  formatMoney,
  pushNotification,
} from '../api.js';
import { CITIES } from '../data/cities.js';
import NavBar from '../components/NavBar.jsx';
import RouteMap from '../components/RouteMap.jsx';
import RideCard from '../components/RideCard.jsx';
import BookingForm from '../components/BookingForm.jsx';
import FareOtpCard from '../components/FareOtpCard.jsx';
import ReceiptModal from '../components/ReceiptModal.jsx';
import RatingModal, { getSavedRating } from '../components/RatingModal.jsx';

/** Passenger dashboard: Live Map + Smart Filters + Boarding Pass + SOS + Receipts + Ratings. */
export default function PassengerPage() {
  const [activeTab, setActiveTab] = useState('search'); // 'search' | 'bookings'

  const [pickup, setPickup] = useState(0); // Pune
  const [drop, setDrop] = useState(1); // Mumbai
  const [searchError, setSearchError] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);

  // Smart Search Filters
  const [maxFare, setMaxFare] = useState('');
  const [minSeats, setMinSeats] = useState(1);
  const [parcelOnly, setParcelOnly] = useState(false);
  const [saveToast, setSaveToast] = useState('');

  const [selectedTrip, setSelectedTrip] = useState(null);
  const [result, setResult] = useState(null);
  const [bookingAlert, setBookingAlert] = useState(null);

  // My Bookings + Receipt + SOS + Rating state
  const [myBookings, setMyBookings] = useState([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState('');
  const [cancellingId, setCancellingId] = useState(null);
  const [receiptBooking, setReceiptBooking] = useState(null);
  const [ratingBooking, setRatingBooking] = useState(null);
  const [ratingVersion, setRatingVersion] = useState(0);
  const [safetyBanner, setSafetyBanner] = useState('');

  const mapPoints = useMemo(() => {
    if (selectedTrip?.routeWaypoints?.length >= 2) {
      return selectedTrip.routeWaypoints.map((w, i) => ({
        name:
          i === 0
            ? selectedTrip.originName
            : i === selectedTrip.routeWaypoints.length - 1
            ? selectedTrip.destinationName
            : `Stop ${i}`,
        lat: w.lat,
        lng: w.lng,
      }));
    }
    return [CITIES[pickup], CITIES[drop]];
  }, [pickup, drop, selectedTrip]);

  const filteredResults = useMemo(() => {
    return results.filter((trip) => {
      if (maxFare !== '' && Number(trip.baseFare) > Number(maxFare)) return false;
      if (Number(trip.availableSeats) < Number(minSeats)) return false;
      if (parcelOnly && Number(trip.availableBootKg) <= 0) return false;
      return true;
    });
  }, [results, maxFare, minSeats, parcelOnly]);

  const loadMyBookings = useCallback(() => {
    setBookingsLoading(true);
    setBookingsError('');
    api.getMyBookings()
      .then((data) => setMyBookings(asArray(data, 'bookings')))
      .catch((err) => setBookingsError(err.userMessage || err.message))
      .finally(() => setBookingsLoading(false));
  }, []);

  useEffect(() => {
    loadMyBookings();
  }, [loadMyBookings]);

  const swapCities = () => {
    setPickup(drop);
    setDrop(pickup);
  };

  const handleSaveCurrentRoute = () => {
    if (pickup === drop) return;
    const label = `${CITIES[pickup].name} ⇄ ${CITIES[drop].name}`;
    addSavedRoute(pickup, drop, label);
    setSaveToast(`Saved "${label}" to quick corridors!`);
    setTimeout(() => setSaveToast(''), 3000);
  };

  const search = async (e) => {
    if (e) e.preventDefault();
    setSearchError('');
    setBookingAlert(null);
    if (CITIES[pickup].name === CITIES[drop].name) {
      setSearchError('Pickup and drop must be different cities.');
      return;
    }
    setSearching(true);
    setSearched(true);
    setSelectedTrip(null);
    setResult(null);
    try {
      const data = await api.searchTrips({
        pickupLat: CITIES[pickup].lat,
        pickupLng: CITIES[pickup].lng,
        dropLat: CITIES[drop].lat,
        dropLng: CITIES[drop].lng,
      });
      setResults(asArray(data, 'trips'));
    } catch (err) {
      setSearchError(err.userMessage || err.message);
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleCancelBooking = async (bookingId) => {
    setCancellingId(bookingId);
    try {
      await api.cancelBooking(bookingId);
      pushNotification('Booking Cancelled', `Booking #${String(bookingId).slice(0, 8)} was cancelled.`);
      loadMyBookings();
    } catch (err) {
      setBookingsError(err.userMessage || err.message);
    } finally {
      setCancellingId(null);
    }
  };

  const handleSosShare = (b) => {
    const summary =
      `🚨 RouteMate Trip Safety Share\n` +
      `Route: ${b.originName} → ${b.destinationName}\n` +
      `Driver: ${b.driverName || 'Assigned Driver'}\n` +
      `Departure: ${formatDateTime(b.departureTime)}\n` +
      `Pickup OTP: ${b.otpCode || 'N/A'}\n` +
      `Status: ${b.status}`;

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(summary).catch(() => {});
    }
    setSafetyBanner('Trip safety details copied! Opening WhatsApp share…');
    setTimeout(() => setSafetyBanner(''), 4000);
    window.open(`https://wa.me/?text=${encodeURIComponent(summary)}`, '_blank', 'noopener,noreferrer');
  };

  const handleQuickPing = (b, text) => {
    pushNotification(`Sent to ${b.driverName || 'Driver'}`, `"${text}" (${b.originName} → ${b.destinationName})`);
    setSafetyBanner(`Quick message sent to ${b.driverName || 'Driver'}: "${text}"`);
    setTimeout(() => setSafetyBanner(''), 3500);
  };

  return (
    <>
      <NavBar
        subtitle="Passenger"
        onSelectSavedRoute={(oIdx, dIdx) => {
          setPickup(oIdx);
          setDrop(dIdx);
          setActiveTab('search');
        }}
      />
      <Container className="rm-container">
        {/* Top Mobility Tabs */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div className="rm-tabs mb-0">
            <button
              type="button"
              className={`rm-tab-btn ${activeTab === 'search' ? 'active' : ''}`}
              onClick={() => setActiveTab('search')}
            >
              🗺️ Find a Ride
            </button>
            <button
              type="button"
              className={`rm-tab-btn ${activeTab === 'bookings' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('bookings');
                loadMyBookings();
              }}
            >
              🎟️ My Bookings &amp; OTPs ({myBookings.length})
            </button>
          </div>
          {saveToast && (
            <Badge bg="dark" className="px-3 py-2 rounded-pill">
              ⭐ {saveToast}
            </Badge>
          )}
        </div>

        {activeTab === 'search' ? (
          <>
            <RouteMap points={mapPoints} height="285px" />

            <Card className="rm-card p-4 mb-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                <div>
                  <div className="rm-section-label">Choose Route</div>
                  <h5 className="mb-0">Where are you heading?</h5>
                </div>
                <Button
                  type="button"
                  variant="outline-dark"
                  size="sm"
                  className="rounded-pill fw-bold"
                  onClick={handleSaveCurrentRoute}
                >
                  ⭐ Save Corridor
                </Button>
              </div>
              <p className="text-muted small mb-3">
                Select pickup &amp; drop cities to preview the road corridor and available rides.
              </p>
              <Form onSubmit={search}>
                <Row className="g-3 align-items-end">
                  <Col md={4}>
                    <Form.Group>
                      <Form.Label>
                        <span className="pin-dot-gold" />
                        Pickup city
                      </Form.Label>
                      <Form.Select value={pickup} onChange={(e) => setPickup(Number(e.target.value))}>
                        {CITIES.map((c, i) => (
                          <option key={c.name} value={i}>{c.name}</option>
                        ))}
                      </Form.Select>
                    </Form.Group>
                  </Col>
                  <Col md={1} className="text-center">
                    <Button
                      type="button"
                      variant="outline-dark"
                      className="w-100"
                      title="Swap cities"
                      onClick={swapCities}
                      style={{ borderRadius: '12px', padding: '0.62rem' }}
                    >
                      ⇄
                    </Button>
                  </Col>
                  <Col md={4}>
                    <Form.Group>
                      <Form.Label>
                        <span className="pin-dot-blue" />
                        Drop city
                      </Form.Label>
                      <Form.Select value={drop} onChange={(e) => setDrop(Number(e.target.value))}>
                        {CITIES.map((c, i) => (
                          <option key={c.name} value={i}>{c.name}</option>
                        ))}
                      </Form.Select>
                    </Form.Group>
                  </Col>
                  <Col md={3}>
                    <Button className="btn-rm w-100" type="submit" disabled={searching}>
                      {searching ? 'Searching…' : 'Find a Ride'}
                    </Button>
                  </Col>
                </Row>
              </Form>
              {searchError && <Alert variant="danger" className="mt-3 mb-0">{searchError}</Alert>}
            </Card>

            {/* Results + Smart Filters */}
            <Card className="rm-card p-4 mb-4">
              <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-3">
                <div>
                  <div className="rm-section-label">Available Rides</div>
                  <h5 className="mb-0">
                    Rides on your corridor{' '}
                    {searched && <span className="text-muted fs-6">({filteredResults.length})</span>}
                  </h5>
                </div>

                <div className="d-flex flex-wrap align-items-center gap-2">
                  <Form.Control
                    type="number"
                    size="sm"
                    placeholder="Max fare ₹"
                    value={maxFare}
                    onChange={(e) => setMaxFare(e.target.value)}
                    style={{ width: '120px', borderRadius: '10px' }}
                  />
                  <Form.Select
                    size="sm"
                    value={minSeats}
                    onChange={(e) => setMinSeats(Number(e.target.value))}
                    style={{ width: '125px', borderRadius: '10px' }}
                  >
                    <option value={1}>1+ Seats</option>
                    <option value={2}>2+ Seats</option>
                    <option value={3}>3+ Seats</option>
                  </Form.Select>
                  <Button
                    type="button"
                    size="sm"
                    variant={parcelOnly ? 'dark' : 'outline-secondary'}
                    onClick={() => setParcelOnly((v) => !v)}
                    style={{ borderRadius: '10px', fontWeight: 700 }}
                  >
                    📦 Parcel Ready
                  </Button>
                </div>
              </div>

              {searching && (
                <div className="empty-state">
                  <Spinner animation="border" size="sm" className="me-2" /> Finding rides on your route…
                </div>
              )}
              {!searching && !searched && (
                <div className="empty-state">Tap &quot;Find a Ride&quot; above to see matching drivers on your corridor.</div>
              )}
              {!searching && searched && filteredResults.length === 0 && (
                <div className="empty-state">
                  No rides match your current filters. Try clearing Max Fare or swapping cities.
                </div>
              )}
              {!searching &&
                filteredResults.map((trip) => (
                  <RideCard
                    key={trip.tripId}
                    trip={trip}
                    onSelect={() => {
                      setSelectedTrip(trip);
                      setResult(null);
                      setBookingAlert(null);
                      setTimeout(() => {
                        document.getElementById('booking-section')?.scrollIntoView({ behavior: 'smooth' });
                      }, 50);
                    }}
                  />
                ))}
            </Card>

            {/* Booking Form */}
            {selectedTrip && !result && (
              <Card className="rm-card p-4 mb-4" id="booking-section">
                <div className="rm-section-label">Confirm</div>
                <h5 className="mb-1">Choose seat or parcel</h5>
                <div className="trip-summary mt-2">
                  <strong>
                    {selectedTrip.originName} → {selectedTrip.destinationName}
                  </strong>
                  {selectedTrip.driverName ? ` · ${selectedTrip.driverName}` : ''} · departs{' '}
                  {formatDateTime(selectedTrip.departureTime)} · base fare {formatMoney(selectedTrip.baseFare)}
                </div>
                {bookingAlert && <Alert variant={bookingAlert.type}>{bookingAlert.message}</Alert>}
                <BookingForm
                  trip={selectedTrip}
                  initialPickup={pickup}
                  initialDrop={drop}
                  onConfirmed={async (booking, bookingType) => {
                    setResult({ booking, bookingType });
                    pushNotification(
                      'Booking Confirmed!',
                      `${booking.originName} → ${booking.destinationName} · OTP: ${booking.otpCode}`
                    );
                    loadMyBookings();
                    try {
                      const data = await api.searchTrips({
                        pickupLat: CITIES[pickup].lat,
                        pickupLng: CITIES[pickup].lng,
                        dropLat: CITIES[drop].lat,
                        dropLng: CITIES[drop].lng,
                      });
                      setResults(asArray(data, 'trips'));
                    } catch {
                      /* non-critical */
                    }
                  }}
                />
              </Card>
            )}

            {/* Fare + OTP Card */}
            {result && (
              <section className="mb-4" id="booking-result">
                <FareOtpCard
                  booking={result.booking}
                  bookingType={result.bookingType}
                  onBookAgain={() => {
                    setResult(null);
                    setSelectedTrip(null);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              </section>
            )}
          </>
        ) : (
          /* MY BOOKINGS, BOARDING PASS, SOS, RECEIPTS & RATINGS TAB */
          <Card className="rm-card p-4 mb-4">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <div>
                <div className="rm-section-label">Your Passes</div>
                <h5 className="mb-0">My Bookings, Live OTPs &amp; Safety</h5>
              </div>
              <Button variant="outline-dark" size="sm" onClick={loadMyBookings}>
                ↻ Refresh
              </Button>
            </div>

            {safetyBanner && (
              <Alert variant="warning" className="py-2 fw-semibold">
                {safetyBanner}
              </Alert>
            )}

            {bookingsLoading && (
              <div className="empty-state">
                <Spinner animation="border" size="sm" className="me-2" /> Loading your bookings…
              </div>
            )}
            {!bookingsLoading && bookingsError && <Alert variant="danger">{bookingsError}</Alert>}
            {!bookingsLoading && !bookingsError && myBookings.length === 0 && (
              <div className="empty-state">
                You haven&apos;t booked any rides yet. Switch to &quot;Find a Ride&quot; to book one!
              </div>
            )}

            {!bookingsLoading &&
              myBookings.map((b) => {
                const bId = b.bookingId || b.id;
                const isConfirmed = b.status === 'CONFIRMED';
                const isCancelled = b.status === 'CANCELLED';
                const existingRating = ratingVersion >= 0 ? getSavedRating(bId) : null;
                const statusBg =
                  b.status === 'COMPLETED' ? 'success' : isCancelled ? 'secondary' : 'warning';

                return (
                  <div className="booking-row" key={bId}>
                    <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
                      <div>
                        <div className="fw-bold fs-6">
                          {b.originName} <span className="route-arrow">⟶</span> {b.destinationName}{' '}
                          <Badge bg={statusBg} text={statusBg === 'warning' ? 'dark' : 'light'} className="ms-1">
                            {b.status}
                          </Badge>
                          {existingRating && (
                            <Badge bg="dark" className="ms-2" style={{ color: '#F5B81C' }}>
                              ★ {existingRating.stars}/5 Rated
                            </Badge>
                          )}
                        </div>
                        <div className="small text-muted mt-1">
                          Driver: <strong>{b.driverName}</strong> ★ 4.9 · Departs: {formatDateTime(b.departureTime)}
                        </div>
                        <div className="small mt-2 d-flex flex-wrap gap-2">
                          <span className="badge-soft">
                            {b.bookingType === 'PARCEL'
                              ? `📦 Parcel: ${b.parcelWeightKg} kg`
                              : `💺 Seats: ${b.bookedSeats || b.seatsBooked}`}
                          </span>
                          <span className="badge-soft" style={{ background: '#FFF8E6', borderColor: '#FDE68A' }}>
                            Fare: <strong>{formatMoney(b.calculatedFare ?? b.totalFare)}</strong>
                          </span>
                        </div>

                        {isConfirmed && (
                          <div className="mt-2 d-flex flex-wrap align-items-center gap-1">
                            <span className="small text-muted me-1">Quick ping:</span>
                            {['📍 At pickup point', '⏱️ 5 mins away', '📦 Parcel ready'].map((msg) => (
                              <button
                                key={msg}
                                type="button"
                                className="btn btn-sm btn-light border rounded-pill py-0 px-2"
                                style={{ fontSize: '0.75rem' }}
                                onClick={() => handleQuickPing(b, msg)}
                              >
                                {msg}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="d-flex flex-wrap align-items-center gap-2">
                        {isConfirmed && b.otpCode && (
                          <div className="text-center me-2">
                            <div className="small text-muted fw-bold" style={{ fontSize: '0.68rem' }}>
                              PICKUP OTP
                            </div>
                            <span
                              style={{
                                display: 'inline-block',
                                background: '#F5B81C',
                                color: '#111111',
                                fontFamily: "'JetBrains Mono', monospace",
                                fontWeight: 800,
                                fontSize: '1.2rem',
                                padding: '0.24rem 0.7rem',
                                borderRadius: '10px',
                                border: '1.5px solid #111111',
                                letterSpacing: '0.18em',
                              }}
                            >
                              {b.otpCode}
                            </span>
                          </div>
                        )}

                        <Button
                          size="sm"
                          variant="outline-dark"
                          onClick={() => setReceiptBooking(b)}
                          style={{ borderRadius: '10px', fontWeight: 700 }}
                        >
                          🧾 Receipt
                        </Button>

                        {!isCancelled && !existingRating && (
                          <Button
                            size="sm"
                            variant="outline-dark"
                            onClick={() => setRatingBooking(b)}
                            style={{ borderRadius: '10px', fontWeight: 700 }}
                          >
                            ★ Rate
                          </Button>
                        )}

                        {isConfirmed && (
                          <>
                            <Button
                              size="sm"
                              variant="warning"
                              onClick={() => handleSosShare(b)}
                              style={{ borderRadius: '10px', fontWeight: 700 }}
                            >
                              🚨 SOS Share
                            </Button>
                            <Button
                              size="sm"
                              variant="outline-danger"
                              disabled={cancellingId === bId}
                              onClick={() => handleCancelBooking(bId)}
                              style={{ borderRadius: '10px' }}
                            >
                              {cancellingId === bId ? '…' : 'Cancel'}
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
          </Card>
        )}

        <p className="footer-note">RouteMate · Live Corridor Maps &amp; OTP Verified Carpooling</p>
      </Container>

      <ReceiptModal
        show={!!receiptBooking}
        onHide={() => setReceiptBooking(null)}
        booking={receiptBooking}
      />

      <RatingModal
        show={!!ratingBooking}
        onHide={() => setRatingBooking(null)}
        booking={ratingBooking}
        onRated={() => setRatingVersion((v) => v + 1)}
      />
    </>
  );
}
