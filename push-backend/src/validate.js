import { isValidTimeZone } from './schedule.js';

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = 400;
  }
}

const ENDPOINT_SUFFIXES = [
  '.push.apple.com',
  '.push.services.mozilla.com',
  '.notify.windows.com',
  '.fcm.googleapis.com',
  '.android.googleapis.com',
  'fcm.googleapis.com',
  'push.apple.com',
];

const BASE64URL_RE = /^[A-Za-z0-9_-]+=*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const MAX_BODY_BYTES = 64 * 1024;
export const MAX_MEDS = 200;
export const MAX_TIMES_PER_MED = 64;
export const MAX_ENDPOINT_LENGTH = 2048;
export const MAX_WEEKLY_DUE_PER_SUB = 400;

export function validateEndpoint(raw, { allowAnyHost = false } = {}) {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_ENDPOINT_LENGTH) {
    throw new ValidationError('Invalid subscription endpoint');
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new ValidationError('Invalid subscription endpoint');
  }
  if (url.protocol !== 'https:') throw new ValidationError('Subscription endpoint must use HTTPS');
  const host = url.hostname.toLowerCase();
  const allowed = allowAnyHost || ENDPOINT_SUFFIXES.some((s) => host === s || host.endsWith(s));
  if (!allowed) throw new ValidationError('Unsupported push service host');
  return raw;
}

function validateKeyString(raw, field) {
  if (typeof raw !== 'string' || raw.length < 8 || raw.length > 512 || !BASE64URL_RE.test(raw)) {
    throw new ValidationError(`Invalid subscription key: ${field}`);
  }
  return raw;
}

export function validateSubscription(raw, options = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('Subscription is required');
  }
  const endpoint = validateEndpoint(raw.endpoint, options);
  const keysRaw = raw.keys;
  if (!keysRaw || typeof keysRaw !== 'object') {
    throw new ValidationError('Subscription keys are required');
  }
  const keys = {
    p256dh: validateKeyString(keysRaw.p256dh, 'p256dh'),
    auth: validateKeyString(keysRaw.auth, 'auth'),
  };
  const expirationTime =
    typeof raw.expirationTime === 'number' && Number.isFinite(raw.expirationTime)
      ? raw.expirationTime
      : null;
  return { endpoint, keys, expirationTime };
}

export function validateLang(raw, fallback = 'ru') {
  if (raw === undefined || raw === null) return fallback;
  return raw === 'en' ? 'en' : 'ru';
}

export function validateSchedule(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('Schedule is required');
  }
  const timezone = raw.timezone;
  if (!isValidTimeZone(timezone)) throw new ValidationError('Invalid timezone');
  const lang = validateLang(raw.lang);
  if (!Array.isArray(raw.meds)) throw new ValidationError('Schedule meds must be an array');
  if (raw.meds.length > MAX_MEDS) throw new ValidationError('Too many medications');
  const seenIds = new Set();
  const meds = [];
  for (const item of raw.meds) {
    if (!item || typeof item !== 'object') throw new ValidationError('Invalid medication entry');
    if (typeof item.id !== 'string' || item.id.length === 0 || item.id.length > 80) {
      throw new ValidationError('Invalid medication id');
    }
    if (seenIds.has(item.id)) throw new ValidationError('Duplicate medication id');
    seenIds.add(item.id);
    if (!Array.isArray(item.times) || item.times.length > MAX_TIMES_PER_MED) {
      throw new ValidationError('Invalid medication times');
    }
    const times = [];
    for (const t of item.times) {
      if (!Number.isInteger(t) || t < 0 || t >= 24 * 60) throw new ValidationError('Invalid time value');
      if (!times.includes(t)) times.push(t);
    }
    times.sort((a, b) => a - b);
    let weekdays = [];
    if (item.weekdays !== undefined && item.weekdays !== null) {
      if (!Array.isArray(item.weekdays) || item.weekdays.length > 7) {
        throw new ValidationError('Invalid weekdays');
      }
      for (const d of item.weekdays) {
        if (!Number.isInteger(d) || d < 1 || d > 7) throw new ValidationError('Invalid weekday value');
        if (!weekdays.includes(d)) weekdays.push(d);
      }
      weekdays.sort((a, b) => a - b);
    }
    let endsOn = null;
    if (item.endsOn !== undefined && item.endsOn !== null && item.endsOn !== '') {
      if (typeof item.endsOn !== 'string' || !DATE_RE.test(item.endsOn)) {
        throw new ValidationError('Invalid endsOn date');
      }
      endsOn = item.endsOn;
    }
    let createdAt = 0;
    if (item.createdAt !== undefined && item.createdAt !== null) {
      if (typeof item.createdAt !== 'number' || !Number.isFinite(item.createdAt) || item.createdAt < 0) {
        throw new ValidationError('Invalid createdAt');
      }
      createdAt = Math.trunc(item.createdAt);
    }
    meds.push({ id: item.id, times, weekdays, endsOn, createdAt });
  }
  const totalWeekly = meds.reduce((sum, m) => sum + m.times.length * (m.weekdays.length || 7), 0);
  if (totalWeekly > MAX_WEEKLY_DUE_PER_SUB) throw new ValidationError('Schedule is too large');
  return { timezone, lang, meds };
}

export function readJsonBody(event) {
  const headers = lowerCaseHeaders(event.headers);
  const contentLength = Number(headers['content-length'] ?? NaN);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    throw new ValidationError('Request body is too large');
  }
  let raw = event.body;
  if (raw === undefined || raw === null || raw === '') return {};
  if (typeof raw !== 'string') throw new ValidationError('Unsupported body');
  if (event.isBase64Encoded) {
    try {
      raw = Buffer.from(raw, 'base64').toString('utf8');
    } catch {
      throw new ValidationError('Invalid request body');
    }
  }
  if (raw.length > MAX_BODY_BYTES) throw new ValidationError('Request body is too large');
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new ValidationError('Request body must be a JSON object');
    }
    return parsed;
  } catch (err) {
    if (err instanceof ValidationError) throw err;
    throw new ValidationError('Invalid JSON body');
  }
}

export function lowerCaseHeaders(headers) {
  const out = {};
  if (!headers || typeof headers !== 'object') return out;
  for (const [k, v] of Object.entries(headers)) out[k.toLowerCase()] = v;
  return out;
}
