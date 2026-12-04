import { useEffect, useRef, useState } from 'react';

/**
 * Interactive OpenStreetMap + OSRM Road Routing + Live Driver GPS + Click-to-Pin.
 * Props:
 *  - points: [{ name, lat, lng }, ...]
 *  - height: CSS height (default '290px')
 *  - enableDriverGps: boolean
 *  - onMapClick: ({ lat, lng }) => void — triggered when user taps map to set manual location
 *  - clickHint: string — optional badge shown on map when click-to-pin is active
 */
export default function RouteMap({
  points = [],
  height = '290px',
  enableDriverGps = false,
  onMapClick = null,
  clickHint = '',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const gpsLayerRef = useRef(null);
  const watchIdRef = useRef(null);
  const onMapClickRef = useRef(onMapClick);

  const [routeStats, setRouteStats] = useState(null);
  const [trackingGps, setTrackingGps] = useState(false);
  const [driverPos, setDriverPos] = useState(null);
  const [gpsError, setGpsError] = useState('');

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  useEffect(() => {
    const L = window.L;
    if (!L || !containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [18.5204, 73.8567], // Pune default
      zoom: 8,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e) => {
      if (onMapClickRef.current && e?.latlng) {
        onMapClickRef.current({
          lat: Number(e.latlng.lat.toFixed(5)),
          lng: Number(e.latlng.lng.toFixed(5)),
        });
      }
    });

    layerGroupRef.current = L.layerGroup().addTo(map);
    gpsLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Draw main route
  useEffect(() => {
    const L = window.L;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!L || !map || !group) return;

    group.clearLayers();
    setRouteStats(null);

    const valid = points.filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (valid.length === 0) return;

    const makePin = (color, label) =>
      L.divIcon({
        className: 'rm-custom-pin',
        html: `<div style="
          width:18px;height:18px;border-radius:50%;
          background:${color};border:3px solid #111111;
          box-shadow:0 3px 10px rgba(0,0,0,0.35);
        " title="${label}"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

    valid.forEach((pt, idx) => {
      const isStart = idx === 0;
      const isEnd = idx === valid.length - 1;
      const color = isStart ? '#F5B81C' : isEnd ? '#38BDF8' : '#111111';
      const role = isStart ? 'Pickup / Origin' : isEnd ? 'Drop / Destination' : `Stop ${idx}`;
      L.marker([pt.lat, pt.lng], { icon: makePin(color, pt.name || role) })
        .bindPopup(`<strong>${pt.name || role}</strong><br/><small>${role}</small>`)
        .addTo(group);
    });

    if (valid.length === 1) {
      map.setView([valid[0].lat, valid[0].lng], 12);
      return;
    }

    const fallbackCoords = valid.map((p) => [p.lat, p.lng]);
    const bounds = L.latLngBounds(fallbackCoords);
    map.fitBounds(bounds, { padding: [40, 40] });

    const coordStr = valid.map((p) => `${p.lng},${p.lat}`).join(';');
    const controller = new AbortController();

    fetch(`https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!mapRef.current || !layerGroupRef.current) return;
        const route = data?.routes?.[0];
        if (route?.geometry?.coordinates?.length) {
          const roadLatLngs = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
          L.polyline(roadLatLngs, { color: '#111111', weight: 7, opacity: 0.85 }).addTo(group);
          L.polyline(roadLatLngs, { color: '#F5B81C', weight: 4, opacity: 1 }).addTo(group);

          const km = Math.round(route.distance / 1000);
          const mins = Math.round(route.duration / 60);
          const hrs = Math.floor(mins / 60);
          const remMins = mins % 60;
          setRouteStats({
            distanceKm: km,
            durationText: hrs > 0 ? `${hrs}h ${remMins}m` : `${mins} min`,
          });
        } else {
          L.polyline(fallbackCoords, { color: '#F5B81C', weight: 5, dashArray: '8 6' }).addTo(group);
        }
      })
      .catch(() => {
        if (layerGroupRef.current) {
          L.polyline(fallbackCoords, { color: '#F5B81C', weight: 5, dashArray: '8 6' }).addTo(group);
        }
      });

    return () => controller.abort();
  }, [points]);

  // Draw Driver Live GPS position
  useEffect(() => {
    const L = window.L;
    const map = mapRef.current;
    const gpsGroup = gpsLayerRef.current;
    if (!L || !map || !gpsGroup) return;

    gpsGroup.clearLayers();
    if (!driverPos) return;

    const carIcon = L.divIcon({
      className: 'rm-driver-gps',
      html: `<div style="
        width:26px;height:26px;border-radius:50%;
        background:#111111;color:#F5B81C;border:2.5px solid #F5B81C;
        display:flex;align-items:center;justify-content:center;
        font-size:13px;font-weight:800;box-shadow:0 4px 14px rgba(0,0,0,0.45);
      " title="Your Live Location">🚗</div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

    L.marker([driverPos.lat, driverPos.lng], { icon: carIcon })
      .bindPopup('<strong>Your Live Location</strong><br/><small>Active Driver GPS</small>')
      .addTo(gpsGroup);

    const valid = points.filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (valid.length > 0) {
      const firstStop = valid[0];
      fetch(
        `https://router.project-osrm.org/route/v1/driving/${driverPos.lng},${driverPos.lat};${firstStop.lng},${firstStop.lat}?overview=full&geometries=geojson`
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const approach = d?.routes?.[0]?.geometry?.coordinates;
          if (approach?.length && gpsLayerRef.current) {
            const latLngs = approach.map(([lng, lat]) => [lat, lng]);
            L.polyline(latLngs, { color: '#0284c7', weight: 4, dashArray: '6 6' }).addTo(gpsLayerRef.current);
          }
        })
        .catch(() => {});
    }

    map.setView([driverPos.lat, driverPos.lng], 12);
  }, [driverPos, points]);

  const toggleLiveGps = () => {
    setGpsError('');
    if (trackingGps) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setTrackingGps(false);
      setDriverPos(null);
      return;
    }
    if (!navigator.geolocation) {
      setGpsError('GPS not supported in this browser.');
      return;
    }
    setTrackingGps(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setDriverPos({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      (err) => {
        setGpsError(err.message || 'Location permission denied.');
        setTrackingGps(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  };

  const openGoogleMapsDirections = () => {
    const valid = points.filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (valid.length < 2) return;

    const origin = driverPos
      ? `${driverPos.lat},${driverPos.lng}`
      : `${valid[0].lat},${valid[0].lng}`;
    const destination = `${valid[valid.length - 1].lat},${valid[valid.length - 1].lng}`;

    const midPoints = driverPos ? valid.slice(0, -1) : valid.slice(1, -1);
    const waypointsParam = midPoints.length
      ? `&waypoints=${encodeURIComponent(midPoints.map((p) => `${p.lat},${p.lng}`).join('|'))}`
      : '';

    const gmapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}${waypointsParam}&travelmode=driving`;
    window.open(gmapsUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="rm-map-box position-relative" style={{ height, cursor: onMapClick ? 'crosshair' : 'grab' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      {clickHint && (
        <div
          style={{
            position: 'absolute',
            top: 12,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 900,
            background: '#111111',
            color: '#F5B81C',
            padding: '0.35rem 0.9rem',
            borderRadius: '999px',
            fontSize: '0.76rem',
            fontWeight: 800,
            border: '1.5px solid #F5B81C',
            boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
            whiteSpace: 'nowrap',
          }}
        >
          {clickHint}
        </div>
      )}

      {routeStats && (
        <div
          style={{
            position: 'absolute',
            bottom: 12,
            left: 12,
            zIndex: 900,
            background: '#111111',
            color: '#ffffff',
            padding: '0.42rem 0.9rem',
            borderRadius: '999px',
            fontSize: '0.82rem',
            fontWeight: 700,
            boxShadow: '0 6px 18px rgba(0,0,0,0.28)',
            border: '1.5px solid #F5B81C',
          }}
        >
          🛣️ {routeStats.distanceKm} km &nbsp;·&nbsp; ⏱️ {routeStats.durationText}
        </div>
      )}

      {enableDriverGps && (
        <div
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            zIndex: 900,
            display: 'flex',
            gap: '0.45rem',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            onClick={toggleLiveGps}
            style={{
              background: trackingGps ? '#10B981' : '#111111',
              color: '#ffffff',
              border: '1.5px solid #F5B81C',
              borderRadius: '999px',
              padding: '0.38rem 0.85rem',
              fontSize: '0.78rem',
              fontWeight: 800,
              boxShadow: '0 4px 14px rgba(0,0,0,0.25)',
            }}
          >
            {trackingGps ? '🟢 GPS Live' : '📍 My Live GPS'}
          </button>
          <button
            type="button"
            onClick={openGoogleMapsDirections}
            style={{
              background: '#F5B81C',
              color: '#111111',
              border: '1.5px solid #111111',
              borderRadius: '999px',
              padding: '0.38rem 0.9rem',
              fontSize: '0.78rem',
              fontWeight: 800,
              boxShadow: '0 4px 14px rgba(0,0,0,0.25)',
            }}
          >
            🧭 Google Maps Directions
          </button>
        </div>
      )}

      {gpsError && (
        <div
          style={{
            position: 'absolute',
            bottom: 12,
            right: 12,
            zIndex: 900,
            background: '#DC2626',
            color: '#fff',
            padding: '0.35rem 0.75rem',
            borderRadius: '10px',
            fontSize: '0.75rem',
            fontWeight: 700,
          }}
        >
          {gpsError}
        </div>
      )}
    </div>
  );
}
