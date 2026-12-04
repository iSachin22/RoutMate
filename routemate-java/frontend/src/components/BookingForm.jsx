import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Col, Form, Row } from 'react-bootstrap';
import {
  api,
  calculateSegmentAndDetourPricing,
  DETOUR_RATE_PER_KM,
  estimateFare,
  formatMoney,
} from '../api.js';

/** Seat / Parcel toggle + Proportional Segment KM Fare & Detour Fuel Calculation. */
export default function BookingForm({ trip, pickupPoint, dropPoint, onConfirmed }) {
  const [bookingType, setBookingType] = useState('SEAT');
  const [bookedSeats, setBookedSeats] = useState(1);
  const [parcelWeightKg, setParcelWeightKg] = useState(5);
  const [fieldErrors, setFieldErrors] = useState({});
  const [alert, setAlert] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const pricing = useMemo(
    () => calculateSegmentAndDetourPricing(trip, pickupPoint, dropPoint),
    [trip, pickupPoint, dropPoint]
  );

  const estimate = estimateFare({
    bookingType,
    baseFare: pricing.segmentBaseFare,
    bookedSeats,
    parcelWeightKg,
    detourCharge: pricing.detourCharge,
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
      // Use proportional segment fare + detour fuel adjustment
      const mergedBooking = {
        ...booking,
        calculatedFare: estimate,
        passengerTripKm: pricing.passengerTripKm,
        detourKm: pricing.detourKm,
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

      {/* Segment KM Fare + Off-Route Fuel Detour Breakdown */}
      <div
        className="mt-3 p-3 rounded-4"
        style={{
          background: '#FFF8E6',
          border: '1.5px solid #FDE68A',
        }}
      >
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 small">
          <div>
            <div>
              🛣️ <strong>Your Segment Distance:</strong> ~{pricing.passengerTripKm} km of{' '}
              {pricing.fullTripKm} km total route →{' '}
              <strong>Segment Base: {formatMoney(pricing.segmentBaseFare)}</strong>
              {pricing.segmentBaseFare < Number(trip.baseFare) && (
                <span className="text-muted"> (Full route: {formatMoney(trip.baseFare)})</span>
              )}
            </div>
            <div className="mt-1">
              ⛽ <strong>Off-Route Fuel Detour:</strong>{' '}
              {pricing.detourKm > 0.5 ? (
                <>
                  +{pricing.detourKm} km (+{formatMoney(pricing.detourCharge)} @ ₹{DETOUR_RATE_PER_KM}/km)
                </>
              ) : (
                '0 km (Directly on driver corridor)'
              )}
            </div>
          </div>
          {pricing.detourKm > 0.5 && (
            <Badge bg="warning" text="dark">
              +{formatMoney(pricing.detourCharge)} Fuel Detour
            </Badge>
          )}
        </div>
      </div>

      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mt-4 pt-3 border-top">
        <div>
          <span className="text-muted small">Segment Total Fare</span>{' '}
          <strong className="estimate-amount">{formatMoney(estimate)}</strong>
        </div>
        <Button className="btn-rm px-4" type="submit" disabled={submitting}>
          {submitting ? 'Confirming…' : 'Confirm Booking'}
        </Button>
      </div>
    </Form>
  );
}
