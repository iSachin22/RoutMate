import {
  addSavedRoute,
  api,
  asArray,
  calculateSegmentAndDetourPricing,
  distanceFromPointToTripKm,
  formatDateTime,
  formatMoney,
  pushNotification,
} from '../api.js';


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
