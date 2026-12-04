import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Container, Form, ListGroup, Row, Spinner } from 'react-bootstrap';
import {
  api,
  asArray,
  calculateSegmentAndDetourPricing,
  distanceFromPointToTripKm,
  formatDateTime,
  formatMoney,
  pushNotification,
} from '../api.js';
import NavBar from '../components/NavBar.jsx';
import RouteMap from '../components/RouteMap.jsx';
import RideCard from '../components/RideCard.jsx';
import BookingForm from '../components/BookingForm.jsx';
import FareOtpCard from '../components/FareOtpCard.jsx';
import ReceiptModal from '../components/ReceiptModal.jsx';
import RatingModal, { getSavedRating } from '../components/RatingModal.jsx';

/**
 * Location Picker with:
 * 1. "📍 Use My Current Location" (GPS + Reverse Geocode)
 * 2. "✍️ Use Manual Location" (Debounced Google-style Autocomplete + Map Click Pin + Lat/Lng)
 */
function LocationSelector({
  label,
  dotClass,
  value,
  onChange,
  isMapTarget,
  onSelectForMapClick,
}) {
  const [mode, setMode] = useState('manual'); // 'gps' | 'manual'
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [query, setQuery] = useState(value?.name || '');
  const [suggestions, setSuggestions] = useState([]);
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [skipNextSearch, setSkipNextSearch] = useState(true);

  useEffect(() => {
    if (value?.name) {
      setSkipNextSearch(true);
      setQuery(value.name);
    }
  }, [value?.name]);

  // 350ms Debounced Google-Maps Style Autocomplete
  useEffect(() => {
    if (mode !== 'manual' || skipNextSearch) return;
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchingPlace(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&addressdetails=1&limit=6&q=${encodeURIComponent(
            trimmed
          )}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const items = await res.json();
          setSuggestions(Array.isArray(items) ? items : []);
        }
      } catch (err) {
        if (err.name !== 'AbortError') setSuggestions([]);
      } finally {
        setSearchingPlace(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, mode, skipNextSearch]);

  const handleUseCurrentGps = () => {
    setMode('gps');
    setGpsError('');
    setSuggestions([]);
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        let placeName = `Current GPS (${lat.toFixed(3)}, ${lng.toFixed(3)})`;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`
          );
          if (res.ok) {
            const data = await res.json();
            const addr = data.address || {};
            const area = addr.suburb || addr.neighbourhood || addr.city_district || addr.town || addr.city;
            const city = addr.city || addr.state_district || '';
            if (area && city && area !== city) placeName = `${area}, ${city}`;
            else if (area || city) placeName = area || city;
          }
        } catch {
          /* fallback to coords label */
        }
        onChange({ name: placeName, lat, lng });
        setSkipNextSearch(true);
        setQuery(placeName);
        setGpsBusy(false);
      },
      (err) => {
        setGpsError(err.message || 'Location permission denied. Switch to Manual Location.');
        setGpsBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div
      className="p-3 rounded-4 border"
      style={{
        background: isMapTarget ? '#FFFDF7' : '#F9FAFB',
        borderColor: isMapTarget ? '#F5B81C' : '#E5E7EB',
      }}
    >
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
        <span className="fw-bold small text-dark">
          <span className={dotClass} />
          {label}
        </span>

        <div className="d-flex gap-1">
          <Button
            type="button"
            size="sm"
            variant={mode === 'gps' ? 'dark' : 'outline-dark'}
            onClick={handleUseCurrentGps}
            disabled={gpsBusy}
            style={{ borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700 }}
          >
            {gpsBusy ? 'Locating…' : '📍 Use My Current Location'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === 'manual' ? 'warning' : 'outline-secondary'}
            onClick={() => {
              setMode('manual');
              onSelectForMapClick?.();
            }}
            style={{ borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700 }}
          >
            ✍️ Use Manual Location
          </Button>
        </div>
      </div>

      {gpsError && <Alert variant="danger" className="py-1 px-2 small mb-2">{gpsError}</Alert>}

      {mode === 'gps' ? (
        <div className="p-2 rounded-3 bg-white border">
          <div className="fw-bold small text-dark">{value?.name || 'Fetching current GPS…'}</div>
          {value && (
            <div className="small font-monospace text-muted">
              Lat: {value.lat} · Lng: {value.lng}
            </div>
          )}
        </div>
      ) : (
        <div className="position-relative">
          <div className="d-flex gap-2">
            <div className="position-relative flex-grow-1">
              <Form.Control
                size="sm"
                placeholder="Type area/city (e.g. Hinjawadi, Dadar, Nashik)…"
                value={query}
                onChange={(e) => {
                  setSkipNextSearch(false);
                  setQuery(e.target.value);
                }}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSuggestions([]);
                    setSkipNextSearch(false);
                  }}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    border: 0,
                    background: 'transparent',
                    color: '#6b7280',
                    fontWeight: 800,
                    fontSize: '0.85rem',
                  }}
                  title="Clear search"
                >
                  ✕
                </button>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              variant={isMapTarget ? 'dark' : 'outline-dark'}
              onClick={onSelectForMapClick}
              title="Tap anywhere on the map above to drop this pin"
              style={{ whiteSpace: 'nowrap', borderRadius: '10px', fontWeight: 700 }}
            >
              {isMapTarget ? '🎯 Clicking Map' : '🗺️ Pick on Map'}
            </Button>
          </div>

          {searchingPlace && (
            <div className="small text-muted mt-1">Searching places…</div>
          )}

          {suggestions.length > 0 && (
            <ListGroup
              className="mt-1 shadow"
              style={{
                position: 'absolute',
                zIndex: 1050,
                width: '100%',
                maxHeight: '210px',
                overflowY: 'auto',
                borderRadius: '12px',
              }}
            >
              {suggestions.map((item) => {
                const shortName = item.display_name.split(',').slice(0, 2).join(', ');
                return (
                  <ListGroup.Item
                    key={item.place_id}
                    action
                    type="button"
                    className="py-2 px-3 small"
                    onClick={() => {
                      const lat = Number(Number(item.lat).toFixed(5));
                      const lng = Number(Number(item.lon).toFixed(5));
                      setSkipNextSearch(true);
                      onChange({ name: shortName, lat, lng });
                      setQuery(shortName);
                      setSuggestions([]);
                    }}
                  >
                    <strong>📍 {shortName}</strong>
                    <div className="text-muted text-truncate" style={{ fontSize: '0.72rem' }}>
                      {item.display_name}
                    </div>
                  </ListGroup.Item>
                );
              })}
            </ListGroup>
          )}

          <Row className="g-2 mt-2">
            <Col xs={6}>
              <Form.Control
                type="number"
                size="sm"
                step="0.0001"
                placeholder="Latitude"
                value={value?.lat ?? ''}
                onChange={(e) =>
                  onChange({
                    name: query || 'Custom Pin',
                    lat: Number(e.target.value),
                    lng: value?.lng ?? 73.8567,
                  })
                }
              />
            </Col>
            <Col xs={6}>
              <Form.Control
                type="number"
                size="sm"
                step="0.0001"
                placeholder="Longitude"
                value={value?.lng ?? ''}
                onChange={(e) =>
                  onChange({
                    name: query || 'Custom Pin',
                    lat: value?.lat ?? 18.5204,
                    lng: Number(e.target.value),
                  })
                }
              />
            </Col>
          </Row>
        </div>
      )}
    </div>
  );
}

/** Passenger dashboard: Nearest Driver Ranking + Segment KM Fare + GPS/Manual Location. */
export default function PassengerPage() {
  const [activeTab, setActiveTab] = useState('search');

  const [pickupPoint, setPickupPoint] = useState({ name: 'Pune (Manual)', lat: 18.5204, lng: 73.8567 });
  const [dropPoint, setDropPoint] = useState({ name: 'Mumbai (Manual)', lat: 19.076, lng: 72.8777 });
  const [mapClickTarget, setMapClickTarget] = useState('pickup');

  const [searchError, setSearchError] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);

  // Smart Search Filters
  const [maxFare, setMaxFare] = useState('');
  const [minSeats, setMinSeats] = useState(1);
  const [parcelOnly, setParcelOnly] = useState(false);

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
    return [pickupPoint, dropPoint];
  }, [pickupPoint, dropPoint, selectedTrip]);

  // Rank nearby drivers on top & compute proportional segment KM fare for each ride
  const filteredResults = useMemo(() => {
    return results
      .map((trip) => {
        const distKm = distanceFromPointToTripKm(trip, pickupPoint);
        const pricing = calculateSegmentAndDetourPricing(trip, pickupPoint, dropPoint);
        const segFare = pricing.segmentBaseFare + pricing.detourCharge;
        return { ...trip, _pickupDistanceKm: distKm, _segmentFare: segFare };
      })
      .filter((trip) => {
        if (maxFare !== '' && Number(trip._segmentFare) > Number(maxFare)) return false;
        if (Number(trip.availableSeats) < Number(minSeats)) return false;
        if (parcelOnly && Number(trip.availableBootKg) <= 0) return false;
        return true;
      })
      .sort((a, b) => a._pickupDistanceKm - b._pickupDistanceKm);
  }, [results, pickupPoint, dropPoint, maxFare, minSeats, parcelOnly]);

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

  const handleMapPinClick = ({ lat, lng }) => {
    const label = `Pinned (${lat.toFixed(3)}, ${lng.toFixed(3)})`;
    if (mapClickTarget === 'pickup') {
      setPickupPoint({ name: label, lat, lng });
      setMapClickTarget('drop');
    } else {
      setDropPoint({ name: label, lat, lng });
      setMapClickTarget('pickup');
    }
  };

  const swapLocations = () => {
    const prevPickup = pickupPoint;
    setPickupPoint(dropPoint);
    setDropPoint(prevPickup);
  };

  const search = async (e) => {
    if (e) e.preventDefault();
    setSearchError('');
    setBookingAlert(null);
    if (
      Math.abs(pickupPoint.lat - dropPoint.lat) < 0.001 &&
      Math.abs(pickupPoint.lng - dropPoint.lng) < 0.001
    ) {
      setSearchError('Pickup and drop locations must be different.');
      return;
    }
    setSearching(true);
    setSearched(true);
    setSelectedTrip(null);
    setResult(null);
    try {
      const data = await api.searchTrips({
        pickupLat: pickupPoint.lat,
        pickupLng: pickupPoint.lng,
        dropLat: dropPoint.lat,
        dropLng: dropPoint.lng,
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
      <NavBar subtitle="Passenger" />
      <Container className="rm-container">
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
        </div>

        {activeTab === 'search' ? (
          <>
            <RouteMap
              points={mapPoints}
              height="295px"
              onMapClick={handleMapPinClick}
              clickHint={
                mapClickTarget === 'pickup'
                  ? '📍 Tap map to set PICKUP pin'
                  : '🔵 Tap map to set DROP pin'
              }
            />

            <Card className="rm-card p-4 mb-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                <div>
                  <div className="rm-section-label">Set Locations</div>
                  <h5 className="mb-0">Where are you heading?</h5>
                </div>
                <Button
                  type="button"
                  variant="outline-dark"
                  size="sm"
                  onClick={swapLocations}
                  style={{ borderRadius: '10px', fontWeight: 700 }}
                >
                  ⇄ Swap Pickup &amp; Drop
                </Button>
              </div>
              <p className="text-muted small mb-3">
                Choose <strong>Use My Current Location</strong> for live GPS, or{' '}
                <strong>Use Manual Location</strong> to search any area or tap directly on the map.
              </p>

              <Form onSubmit={search}>
                <Row className="g-3">
                  <Col lg={6}>
                    <LocationSelector
                      label="PICKUP LOCATION"
                      dotClass="pin-dot-gold"
                      value={pickupPoint}
                      onChange={setPickupPoint}
                      isMapTarget={mapClickTarget === 'pickup'}
                      onSelectForMapClick={() => setMapClickTarget('pickup')}
                    />
                  </Col>
                  <Col lg={6}>
                    <LocationSelector
                      label="DROP LOCATION"
                      dotClass="pin-dot-blue"
                      value={dropPoint}
                      onChange={setDropPoint}
                      isMapTarget={mapClickTarget === 'drop'}
                      onSelectForMapClick={() => setMapClickTarget('drop')}
                    />
                  </Col>
                </Row>

                <Button className="btn-rm w-100 mt-3" type="submit" disabled={searching}>
                  {searching ? 'Searching Corridor…' : '🔍 Find Rides on This Route'}
                </Button>
              </Form>
              {searchError && <Alert variant="danger" className="mt-3 mb-0">{searchError}</Alert>}
            </Card>

            <Card className="rm-card p-4 mb-4">
              <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-3">
                <div>
                  <div className="rm-section-label">Available Rides (Nearest First)</div>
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
                <div className="empty-state">
                  Set your Pickup &amp; Drop above and tap &quot;Find Rides on This Route&quot;.
                </div>
              )}
              {!searching && searched && filteredResults.length === 0 && (
                <div className="empty-state">
                  No rides match these coordinates/filters. Try picking points closer to the highway corridor.
                </div>
              )}
              {!searching &&
                filteredResults.map((trip, idx) => (
                  <RideCard
                    key={trip.tripId}
                    trip={trip}
                    isNearest={idx === 0}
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

            {selectedTrip && !result && (
              <Card className="rm-card p-4 mb-4" id="booking-section">
                <div className="rm-section-label">Confirm</div>
                <h5 className="mb-1">Choose seat or parcel</h5>
                <div className="trip-summary mt-2">
                  <strong>
                    {selectedTrip.originName} → {selectedTrip.destinationName}
                  </strong>
                  {selectedTrip.driverName ? ` · ${selectedTrip.driverName}` : ''} · departs{' '}
                  {formatDateTime(selectedTrip.departureTime)} · full route fare {formatMoney(selectedTrip.baseFare)}
                </div>
                {bookingAlert && <Alert variant={bookingAlert.type}>{bookingAlert.message}</Alert>}
                <BookingForm
                  trip={selectedTrip}
                  pickupPoint={pickupPoint}
                  dropPoint={dropPoint}
                  onConfirmed={async (booking, bookingType) => {
                    setResult({ booking, bookingType });
                    pushNotification(
                      'Booking Confirmed!',
                      `${booking.originName} → ${booking.destinationName} · OTP: ${booking.otpCode}`
                    );
                    loadMyBookings();
                    try {
                      const data = await api.searchTrips({
                        pickupLat: pickupPoint.lat,
                        pickupLng: pickupPoint.lng,
                        dropLat: dropPoint.lat,
                        dropLng: dropPoint.lng,
                      });
                      setResults(asArray(data, 'trips'));
                    } catch {
                      /* non-critical */
                    }
                  }}
                />
              </Card>
            )}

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
