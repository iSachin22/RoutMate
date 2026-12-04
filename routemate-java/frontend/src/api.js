/* =============================================================
 * RouteMate frontend · api.js (Segment KM Fare + Detour Pricing + Proximity Sort)
 * ============================================================= */

const API_BASE = import.meta.env.VITE_API_BASE || '/api/v1';

export const STORAGE_KEYS = {
  token: 'rm_jwtToken',
  userId: 'rm_userId',
  userRole: 'rm_userRole',
  userName: 'rm_userName',
  userEmail: 'rm_userEmail',
  savedRoutes: 'rm_savedRoutes',
  notifications: 'rm_notifications',
};

export const PARCEL_RATE_PER_KG = 15;
export const DETOUR_RATE_PER_KM = 8; // ₹8/km extra fuel when driver goes off-route

export class ApiError extends Error {
  constructor(message, { kind = 'UNKNOWN', status = 0, userMessage = message, errors = [] } = {}) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.userMessage = userMessage;
    this.errors = errors;
  }
}

function extractServerMessage(payload) {
  if (!payload) return '';
  if (typeof payload === 'string') return payload;
  return payload.message || payload.error || payload.detail || '';
}

function buildHttpError(status, payload, path) {
  const serverMessage = extractServerMessage(payload);
  if (status === 401) {
    if (path.includes('/auth/login')) {
      return new ApiError(serverMessage || 'Unauthorized', {
        kind: 'AUTH', status, userMessage: 'Invalid email or password.',
      });
    }
    return new ApiError(serverMessage || 'Unauthorized', {
      kind: 'AUTH', status, userMessage: 'Session expired or invalid token. Please log in again.',
    });
  }
  if (status === 403) {
    return new ApiError(serverMessage || 'Forbidden', {
      kind: 'FORBIDDEN', status,
      userMessage: 'Unauthorized / Role Mismatch: your account is not allowed to perform this action.',
    });
  }
  if (status === 400 || status === 422) {
    return new ApiError(serverMessage || 'Bad request', {
      kind: 'VALIDATION', status,
      userMessage: 'The backend rejected the data' + (serverMessage ? ': ' + serverMessage : '.'),
    });
  }
  if (status === 404) {
    return new ApiError(serverMessage || 'Not found', {
      kind: 'NOT_FOUND', status, userMessage: 'Not found: the requested resource does not exist.',
    });
  }
  if (status >= 500) {
    return new ApiError(serverMessage || 'Server error', {
      kind: 'SERVER', status, userMessage: `Server error (${status}): the backend failed to process the request.`,
    });
  }
  return new ApiError(serverMessage || `HTTP ${status}`, {
    kind: 'HTTP', status,
    userMessage: `Request failed with HTTP ${status}${serverMessage ? ': ' + serverMessage : '.'}`,
  });
}

async function request(method, path, options = {}) {
  const { body, auth = true, role, query } = options;

  if (role && getSession()?.role !== role) {
    throw new ApiError('Role mismatch', {
      kind: 'FORBIDDEN', status: 403,
      userMessage: `Unauthorized / Role Mismatch: this action requires a ${role} account.`,
    });
  }

  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (auth) {
    const token = sessionStorage.getItem(STORAGE_KEYS.token);
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let url = API_BASE + path;
  if (query) {
    const params = Object.entries(query)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
    if (params.length) url += `?${params.join('&')}`;
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined && body !== null ? JSON.stringify(body) : undefined,
    });
  } catch (networkErr) {
    throw new ApiError(`Network Error: ${networkErr.message}`, {
      kind: 'NETWORK', status: 0,
      userMessage: 'Network Error: could not reach the RouteMate backend.',
    });
  }

  const text = await response.text();
  let payload = null;
  if (text) {
    try { payload = JSON.parse(text); } catch { payload = text; }
  }
  if (!response.ok) {
    const err = buildHttpError(response.status, payload, path);
    if (err.kind === 'AUTH' && !path.includes('/auth/login')) clearSession();
    throw err;
  }
  return payload;
}

/* ---------------- Tab-Isolated Session ---------------- */

export function saveSession(data, email = '') {
  if (!data?.token) return null;
  sessionStorage.setItem(STORAGE_KEYS.token, data.token);
  sessionStorage.setItem(STORAGE_KEYS.userId, data.userId || '');
  sessionStorage.setItem(STORAGE_KEYS.userRole, data.role || '');
  sessionStorage.setItem(STORAGE_KEYS.userName, data.name || '');
  if (email) sessionStorage.setItem(STORAGE_KEYS.userEmail, email);
  return data;
}

export function getSession() {
  const token = sessionStorage.getItem(STORAGE_KEYS.token);
  if (!token) return null;
  return {
    token,
    userId: sessionStorage.getItem(STORAGE_KEYS.userId),
    role: sessionStorage.getItem(STORAGE_KEYS.userRole),
    name: sessionStorage.getItem(STORAGE_KEYS.userName),
    email: sessionStorage.getItem(STORAGE_KEYS.userEmail) || '',
  };
}

export function clearSession() {
  [STORAGE_KEYS.token, STORAGE_KEYS.userId, STORAGE_KEYS.userRole, STORAGE_KEYS.userName, STORAGE_KEYS.userEmail]
    .forEach((k) => sessionStorage.removeItem(k));
}

export function logout() {
  clearSession();
}

/* ---------------- Saved Favorite Corridors ---------------- */

const DEFAULT_SAVED_ROUTES = [
  { id: 'r1', originIdx: 0, destIdx: 1, label: 'Pune ⇄ Mumbai' },
  { id: 'r2', originIdx: 4, destIdx: 0, label: 'Ahilyanagar ⇄ Pune' },
  { id: 'r3', originIdx: 0, destIdx: 2, label: 'Pune ⇄ Nashik' },
];

export function getSavedRoutes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.savedRoutes);
    if (!raw) return DEFAULT_SAVED_ROUTES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : DEFAULT_SAVED_ROUTES;
  } catch {
    return DEFAULT_SAVED_ROUTES;
  }
}

export function addSavedRoute(originIdx, destIdx, label) {
  const list = getSavedRoutes();
  const exists = list.some((r) => r.originIdx === originIdx && r.destIdx === destIdx);
  if (exists) return list;
  const updated = [{ id: `r_${Date.now()}`, originIdx, destIdx, label }, ...list].slice(0, 6);
  localStorage.setItem(STORAGE_KEYS.savedRoutes, JSON.stringify(updated));
  return updated;
}

/* ---------------- In-App Notifications ---------------- */

export function getNotifications() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.notifications);
    return raw ? JSON.parse(raw) : [
      {
        id: 'welcome',
        title: 'Welcome to RouteMate',
        body: 'All bookings are protected with 4-digit OTP pickup verification.',
        time: 'Just now',
        read: false,
      },
    ];
  } catch {
    return [];
  }
}

export function pushNotification(title, body) {
  const list = getNotifications();
  const next = [
    { id: `n_${Date.now()}`, title, body, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), read: false },
    ...list,
  ].slice(0, 12);
  localStorage.setItem(STORAGE_KEYS.notifications, JSON.stringify(next));
  window.dispatchEvent(new Event('rm-notifications-updated'));
  return next;
}

export function markAllNotificationsRead() {
  const next = getNotifications().map((n) => ({ ...n, read: true }));
  localStorage.setItem(STORAGE_KEYS.notifications, JSON.stringify(next));
  window.dispatchEvent(new Event('rm-notifications-updated'));
  return next;
}

/* ---------------- Validators ---------------- */

export const validators = {
  isValidLat: (lat) => typeof lat === 'number' && Number.isFinite(lat) && lat >= -90 && lat <= 90,
  isValidLng: (lng) => typeof lng === 'number' && Number.isFinite(lng) && lng >= -180 && lng <= 180,

  validateTripPayload(p) {
    const errors = [];
    if (!p || typeof p !== 'object') return { valid: false, errors: ['Trip payload is missing.'] };
    if (!p.originName?.trim()) errors.push('Origin name is required.');
    if (!p.destinationName?.trim()) errors.push('Destination name is required.');
    if (!Array.isArray(p.routeWaypoints) || p.routeWaypoints.length < 2) {
      errors.push('routeWaypoints requires at least 2 valid coordinate pairs (lng, lat) to form a LineString.');
    } else {
      p.routeWaypoints.forEach((wp, i) => {
        if (!wp || !validators.isValidLng(wp.lng) || !validators.isValidLat(wp.lat)) {
          errors.push(`Waypoint ${i + 1} is invalid.`);
        }
      });
    }
    if (!Number.isInteger(p.availableSeats) || p.availableSeats < 0) errors.push('availableSeats must be 0 or more.');
    if (!(typeof p.availableBootKg === 'number' && p.availableBootKg >= 0)) errors.push('availableBootKg must be 0 or more.');
    if (typeof p.baseFare !== 'number' || !(p.baseFare > 0)) errors.push('baseFare must be a positive amount.');
    if (!p.departureTime || Number.isNaN(new Date(p.departureTime).getTime())) errors.push('departureTime must be valid.');
    return { valid: errors.length === 0, errors };
  },

  validateBookingPayload(p) {
    const errors = [];
    if (!p || typeof p !== 'object') return { valid: false, errors: ['Booking payload is missing.'] };
    if (!p.tripId) errors.push('tripId is required.');
    if (p.bookingType !== 'SEAT' && p.bookingType !== 'PARCEL') errors.push('bookingType must be "SEAT" or "PARCEL".');
    if (p.bookingType === 'SEAT') {
      if (!Number.isInteger(p.bookedSeats) || p.bookedSeats < 1) errors.push('A SEAT booking needs at least 1 seat.');
      if (p.parcelWeightKg) errors.push('A SEAT booking must have parcelWeightKg of 0.');
    }
    if (p.bookingType === 'PARCEL') {
      if (p.bookedSeats !== 0) errors.push('A PARCEL booking must have bookedSeats of 0.');
      if (!(p.parcelWeightKg > 0)) errors.push('A PARCEL booking needs parcelWeightKg greater than 0.');
    }
    if (!validators.isValidLat(p.pickupLat) || !validators.isValidLng(p.pickupLng)) errors.push('Invalid pickup coordinates.');
    if (!validators.isValidLat(p.dropLat) || !validators.isValidLng(p.dropLng)) errors.push('Invalid drop coordinates.');
    return { valid: errors.length === 0, errors };
  },
};

function clientValidationError(verdict) {
  return new ApiError('Validation failed', {
    kind: 'CLIENT_VALIDATION',
    errors: verdict.errors,
    userMessage: `Please fix the highlighted problems: ${verdict.errors.join(' ')}`,
  });
}

/* ---------------- API calls ---------------- */

export const api = {
  register: (payload) => request('POST', '/auth/register', { body: payload, auth: false }),
  login: async (payload) =>
    saveSession(await request('POST', '/auth/login', { body: payload, auth: false }), payload.email),

  publishTrip(payload) {
    const verdict = validators.validateTripPayload(payload);
    if (!verdict.valid) return Promise.reject(clientValidationError(verdict));
    return request('POST', '/trips', { body: payload, role: 'DRIVER' });
  },
  searchTrips: (payload) => request('POST', '/trips/search', { body: payload }),
  getDriverTrips: (driverId) => request('GET', `/trips/driver/${encodeURIComponent(driverId)}`, { role: 'DRIVER' }),
  updateTrip: (tripId, payload) =>
    request('POST', `/trips/${encodeURIComponent(tripId)}/update`, { body: payload, role: 'DRIVER' }),
  updateTripStatus: (tripId, status) =>
    request('POST', `/trips/${encodeURIComponent(tripId)}/status`, { body: { status }, role: 'DRIVER' }),
  deleteTrip: (tripId) =>
    request('POST', `/trips/${encodeURIComponent(tripId)}/delete`, { role: 'DRIVER' }),

  createBooking(payload) {
    const verdict = validators.validateBookingPayload(payload);
    if (!verdict.valid) return Promise.reject(clientValidationError(verdict));
    return request('POST', '/bookings', { body: payload, role: 'PASSENGER' });
  },
  getMyBookings: () => request('GET', '/bookings/me', { role: 'PASSENGER' }),
  cancelBooking: (bookingId) => request('PATCH', `/bookings/${encodeURIComponent(bookingId)}/cancel`),
  getTripBookings: (tripId) => request('GET', `/bookings/trip/${encodeURIComponent(tripId)}`, { role: 'DRIVER' }),
  verifyBookingOtp: (bookingId, otpCode) =>
    request('POST', `/bookings/${encodeURIComponent(bookingId)}/verify-otp`, {
      body: { otpCode: String(otpCode) }, role: 'DRIVER',
    }),
};

/* ---------------- Spatial Distance, Segment KM Pricing & Proximity Ranking ---------------- */

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  if (![lat1, lng1, lat2, lng2].every((v) => typeof v === 'number' && Number.isFinite(v))) return 0;
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/**
 * Shortest distance (km) from passenger's pickup point to driver's route waypoints/origin.
 * Used to rank nearby drivers at the top of passenger search results.
 */
export function distanceFromPointToTripKm(trip, point) {
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return Infinity;
  const wps = trip?.routeWaypoints;
  if (!Array.isArray(wps) || wps.length === 0) return Infinity;
  let minKm = Infinity;
  for (let i = 0; i < wps.length; i += 1) {
    const d = haversineDistanceKm(point.lat, point.lng, wps[i].lat, wps[i].lng);
    if (d < minKm) minKm = d;
  }
  return Math.round(minKm * 10) / 10;
}

/**
 * Calculates:
 * - fullTripKm: Total route km (e.g., Ahilyanagar -> Mumbai)
 * - passengerTripKm: Passenger segment km (e.g., Pune -> Mumbai)
 * - segmentBaseFare: Proportional fare based on passenger's travelled km ratio
 * - detourKm & detourCharge: Extra fuel cost if driver goes off-corridor
 */
export function calculateSegmentAndDetourPricing(trip, pickupPoint, dropPoint) {
  const fullBase = Number(trip?.baseFare) || 0;
  const wps = trip?.routeWaypoints;
  if (!Array.isArray(wps) || wps.length < 2 || !pickupPoint || !dropPoint) {
    return {
      fullTripKm: 0,
      passengerTripKm: 0,
      segmentRatio: 1,
      segmentBaseFare: fullBase,
      detourKm: 0,
      detourCharge: 0,
    };
  }

  let fullTripKm = 0;
  for (let i = 1; i < wps.length; i += 1) {
    fullTripKm += haversineDistanceKm(wps[i - 1].lat, wps[i - 1].lng, wps[i].lat, wps[i].lng);
  }
  fullTripKm = Math.max(1, fullTripKm);

  // Passenger segment distance (Pickup -> Drop)
  const passengerTripKm = Math.max(
    1,
    haversineDistanceKm(pickupPoint.lat, pickupPoint.lng, dropPoint.lat, dropPoint.lng)
  );

  // Proportional ratio clamped between 0.25 and 1.0 (so short hops pay fairly by km)
  const rawRatio = passengerTripKm / fullTripKm;
  const segmentRatio = Math.min(1, Math.max(0.25, rawRatio));
  const segmentBaseFare = Math.max(50, Math.round(fullBase * segmentRatio));

  // Extra off-corridor detour distance
  const origin = wps[0];
  const dest = wps[wps.length - 1];
  const withPassengerKm =
    haversineDistanceKm(origin.lat, origin.lng, pickupPoint.lat, pickupPoint.lng) +
    passengerTripKm +
    haversineDistanceKm(dropPoint.lat, dropPoint.lng, dest.lat, dest.lng);

  const detourKm = Math.round(Math.max(0, (withPassengerKm - fullTripKm) * 1.15) * 10) / 10;
  const detourCharge = Math.round(detourKm * DETOUR_RATE_PER_KM);

  return {
    fullTripKm: Math.round(fullTripKm),
    passengerTripKm: Math.round(passengerTripKm),
    segmentRatio,
    segmentBaseFare,
    detourKm,
    detourCharge,
  };
}

export function asArray(data, listKey) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (listKey && Array.isArray(data[listKey])) return data[listKey];
  return data.trips || data.bookings || data.content || data.data || data.results || [];
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString();
}

export function formatMoney(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return '—';
  return `₹${Number(amount).toLocaleString('en-IN')}`;
}

export function estimateFare({ bookingType, baseFare, bookedSeats, parcelWeightKg, detourCharge = 0 }) {
  const base = Number(baseFare) || 0;
  const extra = Number(detourCharge) || 0;
  if (bookingType === 'PARCEL') {
    return base + (Number(parcelWeightKg) || 0) * PARCEL_RATE_PER_KG + extra;
  }
  return base * (Number(bookedSeats) || 1) + extra;
}
