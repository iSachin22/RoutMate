import { Badge, Button, Modal } from 'react-bootstrap';
import { formatDateTime, formatMoney } from '../api.js';

/** Printable Digital Fare Receipt for Seat & Parcel bookings. */
export default function ReceiptModal({ show, onHide, booking }) {
  if (!booking) return null;

  const isParcel = booking.bookingType === 'PARCEL';
  const total = Number(booking.calculatedFare ?? booking.totalFare ?? 0);
  const qtyLabel = isParcel
    ? `${booking.parcelWeightKg || 0} kg Parcel`
    : `${booking.bookedSeats || booking.seatsBooked || 1} Seat(s)`;

  const handlePrint = () => {
    window.print();
  };

  return (
    <Modal show={show} onHide={onHide} centered>
      <Modal.Header closeButton>
        <Modal.Title className="d-flex align-items-center gap-2">
          <span className="rm-brand-badge" style={{ width: 28, height: 28, fontSize: '0.82rem' }}>RM</span>
          <span>Digital Fare Receipt</span>
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="p-4">
        <div
          className="p-3 rounded-4 mb-3"
          style={{ background: '#FFF8E6', border: '1.5px solid #FDE68A' }}
        >
          <div className="d-flex justify-content-between align-items-center">
            <span className="small fw-bold text-uppercase" style={{ color: '#855800' }}>
              {isParcel ? '📦 Parcel Delivery Pass' : '💺 Co-Traveler Seat Pass'}
            </span>
            <Badge bg={booking.status === 'CANCELLED' ? 'secondary' : 'dark'}>
              {booking.status}
            </Badge>
          </div>
          <div className="fw-bold fs-5 mt-2 text-dark">
            {booking.originName} ⟶ {booking.destinationName}
          </div>
          <div className="small text-muted mt-1">
            Departure: {formatDateTime(booking.departureTime)}
          </div>
        </div>

        <div className="border rounded-4 p-3 mb-3 bg-light">
          <div className="d-flex justify-content-between py-1 small">
            <span className="text-muted">Booking Reference</span>
            <strong className="font-monospace">
              #{(booking.bookingId || booking.id || '').slice(0, 8).toUpperCase()}
            </strong>
          </div>
          <div className="d-flex justify-content-between py-1 small">
            <span className="text-muted">Driver</span>
            <strong>{booking.driverName || 'Verified Driver'}</strong>
          </div>
          <div className="d-flex justify-content-between py-1 small">
            <span className="text-muted">Booking Category</span>
            <strong>{qtyLabel}</strong>
          </div>
          {booking.otpCode && booking.status === 'CONFIRMED' && (
            <div className="d-flex justify-content-between py-1 small">
              <span className="text-muted">Verification OTP</span>
              <strong className="font-monospace" style={{ color: '#855800' }}>{booking.otpCode}</strong>
            </div>
          )}
          <hr className="my-2" />
          <div className="d-flex justify-content-between align-items-center">
            <span className="fw-bold">Total Paid / Payable</span>
            <span className="fs-4 fw-bold text-dark">{formatMoney(total)}</span>
          </div>
        </div>

        <div className="d-flex gap-2">
          <Button className="btn-rm flex-grow-1" onClick={handlePrint}>
            🖨️ Print / Save PDF
          </Button>
          <Button variant="outline-dark" onClick={onHide} style={{ borderRadius: '14px' }}>
            Close
          </Button>
        </div>
      </Modal.Body>
    </Modal>
  );
}
