import { Badge, Button } from 'react-bootstrap';
import { formatDateTime, formatMoney } from '../api.js';

/** Single search-result row with driver rating badge, capacity pills & select action. */
export default function RideCard({ trip, onSelect }) {
  const hasBoot = Number(trip.availableBootKg) > 0;
  return (
    <div className="ride-card p-3 mb-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div>
          <div className="fw-bold fs-6 d-flex align-items-center flex-wrap gap-2">
            <span>
              {trip.originName} <span className="route-arrow">⟶</span> {trip.destinationName}
            </span>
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
              Base fare: <strong>{formatMoney(trip.baseFare)}</strong>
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
