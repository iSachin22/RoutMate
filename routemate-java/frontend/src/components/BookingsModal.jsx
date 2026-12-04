import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Badge, Button, Form, Modal, Spinner } from 'react-bootstrap';
import { api, asArray, formatMoney, haversineDistanceKm, pushNotification } from '../api.js';
import ReceiptModal from './ReceiptModal.jsx';

/** Driver modal showing bookings sorted by Proximity + High Fare Priority for OTP Verification. */
export default function BookingsModal({ show, onHide, trip }) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [otpByBooking, setOtpByBooking] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [rowError, setRowError] = useState({});
  const [receiptBooking, setReceiptBooking] = useState(null);

  const load = useCallback(() => {
    if (!trip?.tripId) return;
    setLoading(true);
    setError('');
    setRowError({});
    api.getTripBookings(trip.tripId)
      .then((data) => setBookings(asArray(data, 'bookings')))
      .catch((err) => setError(err.userMessage || err.message))
      .finally(() => setLoading(false));
  }, [trip]);

  useEffect(() => {
    if (show && trip?.tripId) load();
  }, [show, trip, load]);

  // Priority Ranking for Driver: Nearby pickup + Higher Fare first (maximizes driver earnings per km)
  const prioritizedBookings = useMemo(() => {
    const startWp = trip?.routeWaypoints?.[0];
    return bookings
      .map((b) => {
        const distKm =
          startWp && Number.isFinite(b.pickupLat) && Number.isFinite(b.pickupLng)
            ? Math.round(haversineDistanceKm(startWp.lat, startWp.lng, b.pickupLat, b.pickupLng) * 10) / 10
            : 999;
        const fare = Number(b.calculatedFare) || 0;
        // Higher score = closer pickup + higher revenue
        const priorityScore = fare * 2 - distKm * 3;
        return { ...b, _pickupKm: distKm, _priorityScore: priorityScore };
      })
      .sort((a, b) => {
        if (a.status === 'CANCELLED' && b.status !== 'CANCELLED') return 1;
        if (b.status === 'CANCELLED' && a.status !== 'CANCELLED') return -1;
        return b._priorityScore - a._priorityScore;
      });
  }, [bookings, trip]);

  const verify = async (b) => {
    const id = b.bookingId;
    const code = (otpByBooking[id] || '').trim();
    if (!/^\d{4}$/.test(code)) {
      setRowError((prev) => ({ ...prev, [id]: 'Enter the 4-digit numeric OTP from the passenger.' }));
      return;
    }
    setBusyId(id);
    setRowError((prev) => ({ ...prev, [id]: '' }));
    try {
      await api.verifyBookingOtp(id, code);
      const enrichedBooking = {
        ...b,
        originName: b.originName || trip?.originName,
        destinationName: b.destinationName || trip?.destinationName,
        departureTime: b.departureTime || trip?.departureTime,
        driverName: b.driverName || 'You (Driver)',
        status: 'VERIFIED & PAID',
      };
      pushNotification(
        'OTP Verified · Payment Receipt Ready',
        `${b.passengerName || 'Passenger'} verified (${formatMoney(b.calculatedFare)}).`
      );
      setReceiptBooking(enrichedBooking);
      load();
    } catch (err) {
      setRowError((prev) => ({ ...prev, [id]: err.userMessage || err.message }));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <Modal show={show} onHide={onHide} size="lg" centered>
        <Modal.Header closeButton>
          <Modal.Title>
            {trip ? `Bookings · ${trip.originName} → ${trip.destinationName}` : 'Trip bookings'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {loading && (
            <div className="empty-state">
              <Spinner animation="border" size="sm" className="me-2" /> Loading bookings…
            </div>
          )}
          {!loading && error && <Alert variant="danger">{error}</Alert>}
          {!loading && !error && prioritizedBookings.length === 0 && (
            <div className="empty-state">No bookings on this trip yet.</div>
          )}
          {!loading &&
            prioritizedBookings.map((b, idx) => {
              const verified = Boolean(b.otpVerified || b.verified);
              const cancelled = b.status === 'CANCELLED';
              const isTopPriority = idx === 0 && !cancelled;
              const enriched = {
                ...b,
                originName: b.originName || trip?.originName,
                destinationName: b.destinationName || trip?.destinationName,
                departureTime: b.departureTime || trip?.departureTime,
                driverName: b.driverName || 'Driver',
                status: verified ? 'OTP VERIFIED · PAID' : b.status,
              };

              return (
                <div
                  className="booking-row"
                  key={b.bookingId}
                  style={isTopPriority ? { borderColor: '#F5B81C', background: '#FFFDF7' } : undefined}
                >
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                    <div>
                      <div className="fw-bold d-flex align-items-center flex-wrap gap-1">
                        <span>{b.passengerName || 'Passenger'}</span>
                        {isTopPriority && (
                          <Badge bg="dark" style={{ color: '#F5B81C', fontSize: '0.68rem' }}>
                            ⭐ Top Priority Pickup
                          </Badge>
                        )}
                        {b._pickupKm < 900 && (
                          <Badge bg="light" text="dark" className="border" style={{ fontSize: '0.68rem' }}>
                            📍 {b._pickupKm} km away
                          </Badge>
                        )}
                        <Badge bg="secondary">
                          {b.bookingType === 'PARCEL'
                            ? `Parcel · ${b.parcelWeightKg} kg`
                            : `Seats · ${b.bookedSeats}`}
                        </Badge>
                        {cancelled && <Badge bg="danger">CANCELLED</Badge>}
                      </div>
                      <div className="small text-muted mt-1">
                        Booking ID: <code>{b.bookingId}</code> · Fare:{' '}
                        <strong className="text-dark">{formatMoney(b.calculatedFare)}</strong>
                      </div>
                    </div>

                    {cancelled ? (
                      <Badge bg="secondary">Cancelled</Badge>
                    ) : verified ? (
                      <div className="d-flex align-items-center gap-2">
                        <Badge bg="success" className="verified-pill">
                          ✓ OTP Verified · Paid
                        </Badge>
                        <Button
                          size="sm"
                          className="btn-gold"
                          onClick={() => setReceiptBooking(enriched)}
                        >
                          🧾 Payment Receipt
                        </Button>
                      </div>
                    ) : (
                      <div className="otp-verify-box">
                        <Form.Control
                          className="otp-input"
                          maxLength={4}
                          inputMode="numeric"
                          placeholder="0000"
                          value={otpByBooking[b.bookingId] || ''}
                          onChange={(e) =>
                            setOtpByBooking((prev) => ({ ...prev, [b.bookingId]: e.target.value }))
                          }
                        />
                        <Button
                          className="btn-rm py-2 px-3"
                          disabled={busyId === b.bookingId}
                          onClick={() => verify(b)}
                        >
                          {busyId === b.bookingId ? 'Verifying…' : 'Verify OTP'}
                        </Button>
                      </div>
                    )}
                  </div>
                  {rowError[b.bookingId] && (
                    <Alert variant="danger" className="mt-2 mb-0 py-2 small">
                      {rowError[b.bookingId]}
                    </Alert>
                  )}
                </div>
              );
            })}
        </Modal.Body>
      </Modal>

      <ReceiptModal
        show={!!receiptBooking}
        onHide={() => setReceiptBooking(null)}
        booking={receiptBooking}
      />
    </>
  );
}
