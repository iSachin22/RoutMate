import { Badge, Button } from 'react-bootstrap';
import { formatDateTime, formatMoney } from '../api.js';

/** Single search-result row ranked by nearest driver proximity + segment fare preview. */
export default function RideCard({ trip, isNearest = false, onSelect }) {
  const hasBoot = Number(trip.availableBootKg) > 0;
  const distKm = trip._pickupDistanceKm;
  const segFare = trip._segmentFare;

  return (
    <div
      className="ride-card p-3 mb-3"
      style={isNearest ? { borderColor: '#F5B81C', background: '#FFFDF7' } : undefined}
    >
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div>
          <div className="fw-bold fs-6 d-flex align-items-center flex-wrap gap-2">
            <span>
              {trip.originName} <span className="route-arrow">⟶</span> {trip.destinationName}
            </span>
            {isNearest && (
              <Badge bg="dark" style={{ color: '#F5B81C', fontSize: '0.7rem', borderRadius: '999px' }}>
                ⚡ Nearest Driver
              </Badge>
            )}
            {Number.isFinite(distKm) && (
              <Badge bg="light" text="dark" className="border" style={{ fontSize: '0.7rem', borderRadius: '999px' }}>
                📍 {distKm} km from pickup
              </Badge>
            )}
            {hasBoot && (
              <Badge
                bg="warning"
                text="dark"
                style={{ fontSize: '0.7rem', borderRadius: '999px' }}
              >
                📦 Parcel Ready
              </Badge>
            )}
          </div>
          <div className="small text-muted mt-1">
            {trip.driverName ? (
              <>
                Driver: <strong>{trip.driverName}</strong>{' '}
                <span className="text-warning fw-bold">★ 4.9</span> ·{' '}
              </>
            ) : (
              ''
            )}
            Departs: {formatDateTime(trip.departureTime)}
          </div>
          <div className="mt-2 d-flex flex-wrap gap-2">
            <span className="badge-soft">
              💺 Seats: <strong>{trip.availableSeats}</strong>
            </span>
            <span className="badge-soft">
              🧳 Boot: <strong>{trip.availableBootKg} kg</strong>
            </span>
            <span className="badge-soft" style={{ background: '#FFF8E6', borderColor: '#FDE68A' }}>
              Your segment fare: <strong>{formatMoney(segFare ?? trip.baseFare)}</strong>
            </span>
          </div>
        </div>
        <Button className="btn-rm" onClick={onSelect}>
          Select ride
        </Button>
      </div>
    </div>
  );
}
