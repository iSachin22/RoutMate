import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Col, Form, Row } from 'react-bootstrap';
import {
  api,
  calculateDetourKm,
  DETOUR_RATE_PER_KM,
  estimateFare,
  formatMoney,
} from '../api.js';

/** Seat / Parcel toggle + Dynamic Off-Route Fuel Detour Fare Calculation. */
export default function BookingForm({ trip, pickupPoint, dropPoint, onConfirmed }) {
  const [bookingType, setBookingType] = useState('SEAT');
  const [bookedSeats, setBookedSeats] = useState(1);
  const [parcelWeightKg, setParcelWeightKg] = useState(5);
  const [fieldErrors, setFieldErrors] = useState({});
  const [alert, setAlert] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const detourKm = useMemo(
    () => calculateDetourKm(trip, pickupPoint, dropPoint),
    [trip, pickupPoint, dropPoint]
  );
  const detourCharge = Math.round(detourKm * DETOUR_RATE_PER_KM);

  const estimate = estimateFare({
    bookingType,
    baseFare: trip.baseFare,
    bookedSeats,
    parcelWeightKg,
    detourKm,
  });

  const submit = async (e) => {
    e.preventDefault();
    setAlert(null);
    const errors = {};
    if (!pickupPoint || !Number.isFinite(pickupPoint.lat) || !Number.isFinite(pickupPoint.lng)) {
      errors.location = 'Please set a valid Pickup location first.';
    }
    if (!dropPoint || !Number.isFinite(dropPoint.lat) || !Number.isFinite(dropPoint.lng)) {
      errors.location = 'Please set a valid Drop location first.';
    }
    if (bookingType === 'SEAT') {
      const s = Number(bookedSeats);
      if (!Number.isInteger(s) || s < 1) errors.seats = 'Book at least 1 seat.';
      else if (trip.availableSeats && s > trip.availableSeats) {
        errors.seats = `Only ${trip.availableSeats} seat(s) are left on this trip.`;
      }
    } else {
      const w = Number(parcelWeightKg);
      if (!Number.isFinite(w) || w <= 0) errors.weight = 'Enter a parcel weight greater than 0 kg.';
      else if (trip.availableBootKg && w > trip.availableBootKg) {
        errors.weight = `Only ${trip.availableBootKg} kg of boot capacity is left on this trip.`;
      }
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    const payload = {
      tripId: trip.tripId,
      bookingType,
      bookedSeats: bookingType === 'SEAT' ? Number(bookedSeats) : 0,
      parcelWeightKg: bookingType === 'PARCEL' ? Number(parcelWeightKg) : 0,
      pickupLat: pickupPoint.lat,
      pickupLng: pickupPoint.lng,
      dropLat: dropPoint.lat,
      dropLng: dropPoint.lng,
    };

    setSubmitting(true);
    try {
      const booking = await api.createBooking(payload);
      // Merge client detour surcharge if backend returned base-only fare
      const finalServerFare = Number(booking?.calculatedFare ?? 0);
      const mergedBooking = {
        ...booking,
        calculatedFare: finalServerFare > 0 ? Math.max(finalServerFare, estimate) : estimate,
        detourKm,
        detourCharge,
      };
      onConfirmed(mergedBooking, bookingType);
    } catch (err) {
      setAlert({ type: 'danger', message: err.userMessage || err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Form onSubmit={submit} noValidate>
      <div className="type-toggle" role="tablist">
        <button
          type="button"
          className={bookingType === 'SEAT' ? 'active' : ''}
          onClick={() => setBookingType('SEAT')}
        >
          💺 Book a Seat
          <small>Travel with your luggage</small>
        </button>
        <button
          type="button"
          className={bookingType === 'PARCEL' ? 'active' : ''}
          onClick={() => setBookingType('PARCEL')}
        >
          📦 Send a Parcel
          <small>Boot-space delivery</small>
        </button>
      </div>

      {alert && <Alert variant={alert.type}>{alert.message}</Alert>}
      {fieldErrors.location && <Alert variant="warning">{fieldErrors.location}</Alert>}

      {/* Exact Selected Pickup & Drop Coordinates Summary */}
      <Row className="g-3 mb-3">
        <Col md={6}>
          <div className="p-3 rounded-4 border bg-light">
            <div className="small fw-bold text-muted">
              <span className="pin-dot-gold" /> PICKUP POINT
            </div>
            <div className="fw-bold text-dark mt-1">{pickupPoint?.name || 'Not selected'}</div>
            <div className="small font-monospace text-muted">
              {pickupPoint?.lat?.toFixed(4)}, {pickupPoint?.lng?.toFixed(4)}
            </div>
          </div>
        </Col>
        <Col md={6}>
          <div className="p-3 rounded-4 border bg-light">
            <div className="small fw-bold text-muted">
              <span className="pin-dot-blue" /> DROP POINT
            </div>
            <div className="fw-bold text-dark mt-1">{dropPoint?.name || 'Not selected'}</div>
            <div className="small font-monospace text-muted">
              {dropPoint?.lat?.toFixed(4)}, {dropPoint?.lng?.toFixed(4)}
            </div>
          </div>
        </Col>
      </Row>

      {bookingType === 'SEAT' ? (
        <Row className="g-3">
          <Col md={6}>
            <Form.Group>
              <Form.Label>Seats needed</Form.Label>
              <Form.Control
                type="number"
                min={1}
                max={trip.availableSeats || 8}
                step={1}
                value={bookedSeats}
                isInvalid={!!fieldErrors.seats}
                onChange={(e) => setBookedSeats(e.target.value)}
              />
              <Form.Control.Feedback type="invalid">{fieldErrors.seats}</Form.Control.Feedback>
            </Form.Group>
          </Col>
        </Row>
      ) : (
        <Row className="g-3">
          <Col md={6}>
            <Form.Group>
              <Form.Label>Parcel weight (kg)</Form.Label>
              <Form.Control
                type="number"
                min={0.5}
                max={trip.availableBootKg || 500}
                step={0.5}
                value={parcelWeightKg}
                isInvalid={!!fieldErrors.weight}
                onChange={(e) => setParcelWeightKg(e.target.value)}
              />
              <Form.Control.Feedback type="invalid">{fieldErrors.weight}</Form.Control.Feedback>
            </Form.Group>
          </Col>
        </Row>
      )}

      {/* Off-Route Detour & Fuel Surcharge Breakdown */}
      <div
        className="mt-3 p-3 rounded-4"
        style={{
          background: detourKm > 0.5 ? '#FFF8E6' : '#F3F4F6',
          border: detourKm > 0.5 ? '1.5px solid #FDE68A' : '1px solid #E5E7EB',
        }}
      >
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 small">
          <span>
            ⛽ <strong>Route Detour Fuel Adjustment:</strong>{' '}
            {detourKm > 0.5 ? (
              <>
                +{detourKm} km off-corridor (+{formatMoney(detourCharge)} @ ₹{DETOUR_RATE_PER_KM}/km)
              </>
            ) : (
              '0 km (Directly on driver route · No extra fuel charge)'
            )}
          </span>
          {detourKm > 0.5 && (
            <Badge bg="warning" text="dark">
              +{formatMoney(detourCharge)} Fuel Detour
            </Badge>
          )}
        </div>
      </div>

      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mt-4 pt-3 border-top">
        <div>
          <span className="text-muted small">Total Fare</span>{' '}
          <strong className="estimate-amount">{formatMoney(estimate)}</strong>
        </div>
        <Button className="btn-rm px-4" type="submit" disabled={submitting}>
          {submitting ? 'Confirming…' : 'Confirm Booking'}
        </Button>
      </div>
    </Form>
  );
}
