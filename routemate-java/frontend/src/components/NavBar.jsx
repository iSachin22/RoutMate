import { useEffect, useState } from 'react';
import { Badge, Dropdown } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import {
  getNotifications,
  getSavedRoutes,
  getSession,
  logout,
  markAllNotificationsRead,
} from '../api.js';

/** Top navigation bar with Saved Corridors, Notifications Bell & Profile Menu. */
export default function NavBar({ subtitle, onSelectSavedRoute }) {
  const navigate = useNavigate();
  const session = getSession();
  const [notifications, setNotifications] = useState(() => getNotifications());
  const [savedRoutes, setSavedRoutes] = useState(() => getSavedRoutes());

  useEffect(() => {
    const sync = () => setNotifications(getNotifications());
    window.addEventListener('rm-notifications-updated', sync);
    return () => window.removeEventListener('rm-notifications-updated', sync);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="rm-navbar">
      <div className="rm-navbar-inner">
        <a
          className="rm-brand"
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <span className="rm-brand-badge">RM</span>
          <span>
            RouteMate <span className="rm-nav-sub">{subtitle}</span>
          </span>
        </a>

        <div className="rm-nav-right">
          {/* Saved Favorite Corridors Menu */}
          {onSelectSavedRoute && (
            <Dropdown
              align="end"
              onToggle={(isOpen) => {
                if (isOpen) setSavedRoutes(getSavedRoutes());
              }}
            >
              <Dropdown.Toggle
                variant="light"
                size="sm"
                className="rounded-pill fw-bold border"
                style={{ padding: '0.4rem 0.9rem' }}
              >
                ⭐ Saved Routes
              </Dropdown.Toggle>
              <Dropdown.Menu style={{ minWidth: '230px', borderRadius: '16px', padding: '0.5rem' }}>
                <div className="px-2 py-1 small fw-bold text-muted text-uppercase">
                  Quick Corridors
                </div>
                {savedRoutes.map((r) => (
                  <Dropdown.Item
                    key={r.id}
                    className="rounded-3 fw-semibold py-2"
                    onClick={() => onSelectSavedRoute(r.originIdx, r.destIdx)}
                  >
                    🛣️ {r.label}
                  </Dropdown.Item>
                ))}
              </Dropdown.Menu>
            </Dropdown>
          )}

          {/* Notifications Bell */}
          <Dropdown
            align="end"
            onToggle={(isOpen) => {
              if (isOpen && unreadCount > 0) {
                markAllNotificationsRead();
              }
            }}
          >
            <Dropdown.Toggle
              variant="light"
              size="sm"
              className="rounded-pill fw-bold border position-relative"
              style={{ padding: '0.4rem 0.85rem' }}
              aria-label="Notifications"
            >
              🔔
              {unreadCount > 0 && (
                <Badge
                  bg="warning"
                  text="dark"
                  pill
                  className="ms-1"
                  style={{ fontSize: '0.7rem' }}
                >
                  {unreadCount}
                </Badge>
              )}
            </Dropdown.Toggle>
            <Dropdown.Menu
              style={{ width: '310px', maxHeight: '340px', overflowY: 'auto', borderRadius: '18px', padding: '0.6rem' }}
            >
              <div className="d-flex justify-content-between align-items-center px-2 pb-2 border-bottom">
                <span className="small fw-bold text-uppercase text-muted">Notifications</span>
                <span className="badge bg-light text-dark border">{notifications.length}</span>
              </div>
              {notifications.length === 0 ? (
                <div className="text-center text-muted small py-3">No notifications yet.</div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="p-2 border-bottom" style={{ fontSize: '0.84rem' }}>
                    <div className="d-flex justify-content-between">
                      <strong className="text-dark">{n.title}</strong>
                      <span className="text-muted" style={{ fontSize: '0.72rem' }}>{n.time}</span>
                    </div>
                    <div className="text-muted mt-1">{n.body}</div>
                  </div>
                ))
              )}
            </Dropdown.Menu>
          </Dropdown>

          {/* Account & Profile Dropdown */}
          <Dropdown align="end">
            <Dropdown.Toggle
              variant="light"
              className="user-chip d-inline-flex align-items-center gap-2 border"
              style={{ cursor: 'pointer' }}
            >
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: '#F5B81C',
                  color: '#111111',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                }}
              >
                {(session?.name || 'U').charAt(0).toUpperCase()}
              </span>
              <span>{session?.name || 'User'}</span>
            </Dropdown.Toggle>

            <Dropdown.Menu style={{ minWidth: '250px', borderRadius: '18px', padding: '0.75rem' }}>
              <div className="px-2 pb-2 mb-2 border-bottom">
                <div className="fw-bold text-dark">{session?.name || 'RouteMate User'}</div>
                {session?.email && (
                  <div className="small text-muted text-truncate">{session.email}</div>
                )}
                <div className="d-flex align-items-center gap-2 mt-2">
                  <span
                    className="badge"
                    style={{ background: '#FFF8E6', color: '#855800', border: '1px solid #FDE68A' }}
                  >
                    {session?.role || subtitle}
                  </span>
                  <span className="badge bg-light text-dark border">★ 4.9 Verified</span>
                </div>
              </div>
              <Dropdown.Item
                className="rounded-3 fw-bold text-danger py-2"
                onClick={handleLogout}
              >
                🚪 Sign Out
              </Dropdown.Item>
            </Dropdown.Menu>
          </Dropdown>
        </div>
      </div>
    </header>
  );
}
