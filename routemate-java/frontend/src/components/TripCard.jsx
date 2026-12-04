import { useState } from 'react';
import { Badge, Button, Col, Form, Row } from 'react-bootstrap';
import { api, asArray, formatDateTime, formatMoney, pushNotification } from '../api.js';

function toLocalInputValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Single driver trip card with First-Customer Pickup Navigation, Bookings, Edit & Lifecycle controls. */
export default function TripCard({ trip, onViewBookings, onTripChanged, onFocusMap, onStartWithCustomer }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editForm, setEditForm] = useState({
    availableSeats: trip.availableSeats ?? 0,
    availableBootKg: trip.availableBootKg ?? 0,
    baseFare: trip.baseFare ?? 350,
    departureTime: toLocalInputValue(trip.departureTime),
  });

  const status = trip.status || 'SCHEDULED';
  const isScheduled = status === 'SCHEDULED';
  const isInProgress = status === 'IN_PROGRESS';
  const isFinished = status === 'COMPLETED' || status === 'CANCELLED';

  const statusBadgeStyle = () => {
    if (status === 'IN_PROGRESS') return { bg: 'primary', text: 'light' };
    if (status === 'COMPLETED') return { bg: 'success', text: 'light' };
    if (status === 'CANCELLED') return { bg: 'secondary', text: 'light' };
    return { bg: 'warning', text: 'dark' };
  };

  const openGoogleMapsForTrip = () => {
    const wps = trip.routeWaypoints || [];
    if (wps.length >= 2) {
      const origin = `${wps[0].lat},${wps[0].lng}`;
      const destination = `${wps[wps.length - 1].lat},${wps[wps.length - 1].lng}`;
      const mid = wps.slice(1, -1);
      const wpParam = mid.length
        ? `&waypoints=${encodeURIComponent(mid.map((w) => `${w.lat},${w.lng}`).join('|'))}`
        : '';
      window.open(
        `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}${wpParam}&travelmode=driving`,
        '_blank',
        'noopener,noreferrer'
      );
    } else {
      window.open(
        `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(trip.originName)}&destination=${encodeURIComponent(trip.destinationName)}&travelmode=driving`,
        '_blank',
        'noopener,noreferrer'
      );
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.updateTrip(trip.tripId, {
        availableSeats: Number(editForm.availableSeats),
        availableBootKg: Number(editForm.availableBootKg),
        baseFare: Number(editForm.baseFare),
        departureTime: editForm.departureTime ? new Date(editForm.departureTime).toISOString() : null,
      });
      pushNotification('Trip Updated', `${trip.originName} → ${trip.destinationName} updated.`);
      setEditing(false);
      onTripChanged?.();
    } catch (err) {
      alert(err.userMessage || err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (nextStatus) => {
    setBusy(true);
    try {
      await api.updateTripStatus(trip.tripId, nextStatus);

      // When starting ride, fetch bookings & focus navigation on the FIRST booked customer's pickup
      if (nextStatus === 'IN_PROGRESS') {
        try {
          const bData = await api.getTripBookings(trip.tripId);
          const allBookings = asArray(bData, 'bookings').filter((b) => b.status !== 'CANCELLED');
          // Oldest booking first (first customer who booked)
          const firstCustomer = allBookings.length ? allBookings[allBookings.length - 1] : null;
          onStartWithCustomer?.(trip, firstCustomer);
          if (firstCustomer) {
            pushNotification(
              'Ride Started · Pickup Ready',
              `Navigate to ${firstCustomer.passengerName || 'First Customer'}'s pickup location.`
            );
          } else {
            pushNotification('Ride Started', `${trip.originName} → ${trip.destinationName} is now IN PROGRESS.`);
          }
        } catch {
          onStartWithCustomer?.(trip, null);
        }
      } else {
        pushNotification(
          `Ride ${nextStatus.replace('_', ' ')}`,
          `${trip.originName} → ${trip.destinationName} marked ${nextStatus}.`
        );
      }

      onTripChanged?.();
    } catch (err) {
      alert(err.userMessage || err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    const ok = window.confirm(
      `Delete/Cancel trip "${trip.originName} → ${trip.destinationName}"?\nAny active bookings will be cancelled automatically.`
    );
    if (!ok) return;
    setBusy(true);
    try {
      await api.deleteTrip(trip.tripId);
      pushNotification('Trip Cancelled/Deleted', `${trip.originName} → ${trip.destinationName} removed.`);
      onTripChanged?.();
    } catch (err) {
      alert(err.userMessage || err.message);
    } finally {
      setBusy(false);
    }
  };

  const badgeProps = statusBadgeStyle();

  return (
    <div className="trip-card p-3 mb-3">
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
        <div>
          <div className="fw-bold fs-6 d-flex align-items-center flex-wrap gap-2">
            <span>
              {trip.originName} <span className="route-arrow">⟶</span> {trip.destinationName}
            </span>
            <Badge
              bg={badgeProps.bg}
              text={badgeProps.text}
              style={{ borderRadius: '999px', fontSize: '0.72rem' }}
            >
              {status}
            </Badge>
          </div>
          <div className="small text-muted mt-1">
            Departure: <strong>{formatDateTime(trip.departureTime)}</strong> · ID:{' '}
            <code className="text-muted">{(trip.tripId || '').slice(0, 8)}…</code>
          </div>
          <div className="mt-2 d-flex flex-wrap gap-2">
            <span className="badge-soft">
              💺 Seats left: <strong>{trip.availableSeats}</strong>
            </span>
            <span className="badge-soft">
              🧳 Boot: <strong>{trip.availableBootKg} kg</strong>
            </span>
            <span className="badge-soft" style={{ background: '#FFF8E6', borderColor: '#FDE68A' }}>
              Base fare: <strong>{formatMoney(trip.baseFare)}</strong>
            </span>
          </div>
        </div>

        {/* Driver Action Toolbar */}
        <div className="d-flex flex-wrap align-items-center gap-2">
          <Button
            className="btn-gold"
            size="sm"
            onClick={onViewBookings}
            disabled={busy}
          >
            🎟️ Bookings &amp; OTP
          </Button>

          <Button
            variant="outline-dark"
            size="sm"
            onClick={openGoogleMapsForTrip}
            title="Open Turn-by-Turn Navigation in Google Maps"
            style={{ borderRadius: '10px', fontWeight: 700 }}
          >
            🧭 Google Maps
          </Button>

          {onFocusMap && (
            <Button
              variant="outline-secondary"
              size="sm"
              onClick={() => onFocusMap(trip)}
              title="Preview this route on dashboard map"
              style={{ borderRadius: '10px', fontWeight: 700 }}
            >
              🗺️ Map
            </Button>
          )}

          {!isFinished && (
            <Button
              variant="outline-dark"
              size="sm"
              disabled={busy}
              onClick={() => {
                setEditForm({
                  availableSeats: trip.availableSeats ?? 0,
                  availableBootKg: trip.availableBootKg ?? 0,
                  baseFare: trip.baseFare ?? 350,
                  departureTime: toLocalInputValue(trip.departureTime),
                });
                setEditing((v) => !v);
              }}
              style={{ borderRadius: '10px', fontWeight: 700 }}
            >
              {editing ? 'Close' : '✏️ Edit'}
            </Button>
          )}

          {isScheduled && (
            <Button
              variant="dark"
              size="sm"
              disabled={busy}
              onClick={() => handleStatusChange('IN_PROGRESS')}
              style={{ borderRadius: '10px', fontWeight: 700 }}
            >
              ▶️ Start Ride
            </Button>
          )}

          {isInProgress && (
            <Button
              variant="success"
              size="sm"
              disabled={busy}
              onClick={() => handleStatusChange('COMPLETED')}
              style={{ borderRadius: '10px', fontWeight: 700 }}
            >
              ✅ Complete
            </Button>
          )}

          <Button
            variant="outline-danger"
            size="sm"
            disabled={busy}
            onClick={handleDelete}
            title="Delete or Cancel Trip"
            style={{ borderRadius: '10px', fontWeight: 700 }}
          >
            🗑️
          </Button>
        </div>
      </div>

      {/* Inline Edit Panel */}
      {editing && (
        <Form
          onSubmit={handleSaveEdit}
          className="mt-3 pt-3 border-top"
          style={{ background: '#FFFDF7', borderRadius: '12px', padding: '0.85rem' }}
        >
          <div className="small fw-bold text-uppercase mb-2" style={{ color: '#855800' }}>
            Update Trip Capacity &amp; Schedule
          </div>
          <Row className="g-2 align-items-end">
            <Col xs={6} sm={3}>
              <Form.Label className="small mb-1">Seats</Form.Label>
              <Form.Control
                type="number"
                size="sm"
                min={0}
                max={8}
                value={editForm.availableSeats}
                onChange={(e) => setEditForm({ ...editForm, availableSeats: e.target.value })}
              />
            </Col>
            <Col xs={6} sm={3}>
              <Form.Label className="small mb-1">Boot (kg)</Form.Label>
              <Form.Control
                type="number"
                size="sm"
                min={0}
                max={500}
                value={editForm.availableBootKg}
                onChange={(e) => setEditForm({ ...editForm, availableBootKg: e.target.value })}
              />
            </Col>
            <Col xs={6} sm={2}>
              <Form.Label className="small mb-1">Fare (₹)</Form.Label>
              <Form.Control
                type="number"
                size="sm"
                min={1}
                value={editForm.baseFare}
                onChange={(e) => setEditForm({ ...editForm, baseFare: e.target.value })}
              />
            </Col>
            <Col xs={6} sm={4}>
              <Form.Label className="small mb-1">Departure</Form.Label>
              <Form.Control
                type="datetime-local"
                size="sm"
                value={editForm.departureTime}
                onChange={(e) => setEditForm({ ...editForm, departureTime: e.target.value })}
              />
            </Col>
          </Row>
          <div className="d-flex justify-content-end gap-2 mt-2">
            <Button size="sm" variant="outline-secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button size="sm" className="btn-rm py-1 px-3" type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save Changes'}
            </Button>
          </div>
        </Form>
      )}
    </div>
  );
}
