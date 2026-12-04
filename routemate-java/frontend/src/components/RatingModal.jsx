import { useState } from 'react';
import { Button, Form, Modal } from 'react-bootstrap';
import { pushNotification } from '../api.js';

const RATINGS_KEY = 'rm_tripRatings';

export function getSavedRating(bookingId) {
  try {
    const map = JSON.parse(localStorage.getItem(RATINGS_KEY) || '{}');
    return map[bookingId] || null;
  } catch {
    return null;
  }
}

/** 1–5 Star Post-Ride Rating & Feedback Modal. */
export default function RatingModal({ show, onHide, booking, onRated }) {
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');

  if (!booking) return null;

  const bookingId = booking.bookingId || booking.id;

  const handleSubmit = (e) => {
    e.preventDefault();
    try {
      const map = JSON.parse(localStorage.getItem(RATINGS_KEY) || '{}');
      map[bookingId] = {
        stars,
        comment: comment.trim(),
        driverName: booking.driverName,
        ratedAt: new Date().toISOString(),
      };
      localStorage.setItem(RATINGS_KEY, JSON.stringify(map));
    } catch {
      /* ignore storage quota */
    }
    pushNotification(
      `Rated ${stars}★`,
      `Feedback submitted for ${booking.driverName || 'Driver'} (${booking.originName} → ${booking.destinationName}).`
    );
    onRated?.(bookingId, stars);
    setComment('');
    onHide();
  };

  return (
    <Modal show={show} onHide={onHide} centered>
      <Modal.Header closeButton>
        <Modal.Title>Rate Your Trip</Modal.Title>
      </Modal.Header>
      <Modal.Body className="p-4">
        <div className="text-center mb-3">
          <div className="small text-muted">How was your ride with</div>
          <div className="fw-bold fs-5 text-dark">{booking.driverName || 'your Driver'}?</div>
          <div className="small text-muted">
            {booking.originName} → {booking.destinationName}
          </div>
        </div>

        <Form onSubmit={handleSubmit}>
          <div className="d-flex justify-content-center gap-2 my-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setStars(n)}
                className="btn"
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: '14px',
                  fontSize: '1.45rem',
                  background: n <= stars ? '#F5B81C' : '#F3F4F6',
                  color: n <= stars ? '#111111' : '#9CA3AF',
                  border: n <= stars ? '2px solid #111111' : '1px solid #E5E7EB',
                }}
              >
                ★
              </button>
            ))}
          </div>

          <Form.Group className="mb-3">
            <Form.Label>Feedback (optional)</Form.Label>
            <Form.Control
              as="textarea"
              rows={2}
              placeholder="Smooth driving, punctual pickup, safe parcel handling..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </Form.Group>

          <Button className="btn-rm w-100" type="submit">
            Submit {stars}-Star Rating
          </Button>
        </Form>
      </Modal.Body>
    </Modal>
  );
}
