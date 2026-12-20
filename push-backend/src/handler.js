import { createWebPushSender } from './push.js';
import { findDueOccurrences, pruneSent } from './schedule.js';
import { createMemoryStore, createS3Store, subscriptionKeyFor } from './store.js';
import {
  ValidationError,
  lowerCaseHeaders,
  readJsonBody,
  validateEndpoint,
  validateLang,
  validateSchedule,
  validateSubscription,
} from './validate.js';

export const DUE_WINDOW_MS = 150 * 1000;
const SEND_CONCURRENCY = 4;

const DEFAULT_ORIGINS = [
  'https://grizly911-crypto.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
];

export function loadConfig(env = process.env) {
  const originsRaw = env.ALLOWED_ORIGINS;
  const allowedOrigins =
    typeof originsRaw === 'string' && originsRaw.trim().length > 0
      ? originsRaw
          .split(/[\s,;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : DEFAULT_ORIGINS;
  return {
    vapidPublicKey: env.VAPID_PUBLIC_KEY ?? '',
    vapidPrivateKey: env.VAPID_PRIVATE_KEY ?? '',
    vapidSubject: env.VAPID_SUBJECT ?? 'mailto:tabletkaon@localhost',
    bucket: env.S3_BUCKET ?? '',
    s3Endpoint: env.S3_ENDPOINT ?? 'https://storage.yandexcloud.net',
    s3Region: env.S3_REGION ?? 'ru-central1',
    s3AccessKeyId: env.AWS_ACCESS_KEY_ID ?? '',
    s3SecretAccessKey: env.AWS_SECRET_ACCESS_KEY ?? '',
    s3Prefix: env.S3_PREFIX ?? 'subs/',
    allowedOrigins,
    allowAnyPushHost: env.ALLOW_ANY_PUSH_HOST === '1',
    dueWindowMs: Number(env.DUE_WINDOW_MS) > 0 ? Number(env.DUE_WINDOW_MS) : DUE_WINDOW_MS,
  };
}

function createUnavailableStore() {
  const fail = async () => {
    throw new Error('Storage is not configured (S3_BUCKET / AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY)');
  };
  return { get: fail, put: fail, del: fail, list: fail, addToIndex: fail, removeFromIndex: fail };
}

function createUnavailableSender(message) {
  return {
    async send() {
      return { ok: false, statusCode: 0, message };
    },
  };
}

export function createDefaultDeps(env = process.env) {
  const config = loadConfig(env);
  const store =
    config.bucket && config.s3AccessKeyId && config.s3SecretAccessKey
      ? createS3Store({
          bucket: config.bucket,
          endpoint: config.s3Endpoint,
          region: config.s3Region,
          accessKeyId: config.s3AccessKeyId,
          secretAccessKey: config.s3SecretAccessKey,
          prefix: config.s3Prefix,
        })
      : createUnavailableStore();
  const sender =
    config.vapidPublicKey && config.vapidPrivateKey
      ? createWebPushSender({
          publicKey: config.vapidPublicKey,
          privateKey: config.vapidPrivateKey,
          subject: config.vapidSubject,
        })
      : createUnavailableSender('VAPID keys are not configured');
  return { config, store, sender, now: () => Date.now(), logger: console };
}

function corsHeaders(event, config) {
  const headers = lowerCaseHeaders(event.headers);
  const origin = headers.origin;
  if (!origin) return { allowed: true, headers: {} };
  const allowed = config.allowedOrigins.includes('*') || config.allowedOrigins.includes(origin);
  if (!allowed) return { allowed: false, headers: {} };
  return {
    allowed: true,
    headers: {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '86400',
      vary: 'Origin',
    },
  };
}

function jsonResponse(statusCode, body, cors, extraHeaders = {}) {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...cors.headers,
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

function resolveAction(event) {
  const q = event.queryStringParameters || {};
  const fromQuery = q.action ?? q.Action;
  if (typeof fromQuery === 'string' && fromQuery.length > 0) return fromQuery.toLowerCase();
  const path = String(event.path || '').replace(/\/+$/, '');
  const last = path.split('/').pop() ?? '';
  return last.toLowerCase();
}

export async function processSubscriptions({ store, sender, config, nowMs, logger = console }) {
  const keys = await store.list();
  const summary = { checked: keys.length, sent: 0, removed: 0, errors: 0 };
  const unregisterKeys = [];
  let cursor = 0;
  const workers = Array.from({ length: Math.min(SEND_CONCURRENCY, keys.length) }, async () => {
    while (cursor < keys.length) {
      const key = keys[cursor++];
      try {
        const record = await store.get(key);
        if (!record) {
          unregisterKeys.push(key);
          continue;
        }
        if (!record.endpoint || !record.keys || !record.schedule) continue;
        const cleanedSent = pruneSent(record.sent || {}, nowMs);
        const due = findDueOccurrences({ ...record, sent: cleanedSent }, nowMs, config.dueWindowMs);
        if (due.length === 0) continue;
        record.sent = cleanedSent;
        let changed = false;
        let gone = false;
        for (const occ of due) {
          const payload = {
            v: 1,
            type: 'dose',
            medId: occ.medId,
            occurrenceKey: occ.occurrenceKey,
            date: occ.date,
            timeMin: occ.timeMin,
            dueAt: occ.dueAt,
            lang: validateLang(record.schedule.lang),
          };
          const res = await sender.send(record, payload);
          if (res.ok) {
            record.sent[occ.occurrenceKey] = occ.dueAt;
            changed = true;
            summary.sent++;
          } else if (res.statusCode === 404 || res.statusCode === 410) {
            await store.del(key);
            unregisterKeys.push(key);
            summary.removed++;
            gone = true;
            break;
          } else {
            summary.errors++;
            logger.warn?.('push send failed', { key, statusCode: res.statusCode, message: res.message });
          }
        }
        if (!gone && changed) {
          record.updatedAt = nowMs;
          await store.put(key, record);
        }
      } catch (err) {
        summary.errors++;
        logger.error?.('subscription processing failed', { key, error: String(err?.message ?? err) });
      }
    }
  });
  await Promise.all(workers);
  if (unregisterKeys.length > 0) {
    try {
      await store.removeFromIndex(unregisterKeys);
    } catch (err) {
      summary.errors++;
      logger.error?.('subscription index update failed', { error: String(err?.message ?? err) });
    }
  }
  return summary;
}

export function createHandler({ config, store, sender, now = () => Date.now(), logger = console }) {
  return async function handler(event = {}, context = {}) {
    const timerInvocation = !event || typeof event !== 'object' || !event.httpMethod;
    if (timerInvocation) {
      const nowMs = now();
      const result = await processSubscriptions({ store, sender, config, nowMs, logger });
      if (result.sent > 0 || result.removed > 0 || result.errors > 0) {
        logger.info?.('push tick', result);
      }
      return { ok: true, ...result, requestId: context?.requestId };
    }

    const cors = corsHeaders(event, config);
    if (!cors.allowed) {
      return jsonResponse(403, { error: 'origin_not_allowed' }, { headers: {} });
    }
    const method = String(event.httpMethod || 'GET').toUpperCase();
    if (method === 'OPTIONS') {
      return { statusCode: 204, headers: { ...cors.headers }, body: '' };
    }

    const action = resolveAction(event);
    try {
      if (action === 'config' && method === 'GET') {
        if (!config.vapidPublicKey) {
          return jsonResponse(503, { error: 'not_configured' }, cors);
        }
        return jsonResponse(200, { v: 1, vapidPublicKey: config.vapidPublicKey }, cors);
      }

      if (action === '' && method === 'GET') {
        return jsonResponse(200, { ok: true, service: 'tabletkaon-push', version: 1 }, cors);
      }

      if (action === 'sync' && method === 'POST') {
        const body = readJsonBody(event);
        const subscription = validateSubscription(body.subscription, { allowAnyHost: config.allowAnyPushHost });
        const schedule = validateSchedule(body.schedule);
        const key = subscriptionKeyFor(subscription.endpoint);
        const existing = await store.get(key);
        const nowMs = now();
        const record = {
          v: 1,
          endpoint: subscription.endpoint,
          expirationTime: subscription.expirationTime,
          keys: subscription.keys,
          schedule,
          createdAt: existing?.createdAt ?? nowMs,
          updatedAt: nowMs,
          sent: pruneSent(existing?.sent || {}, nowMs),
        };
        await store.put(key, record);
        await store.addToIndex(key);
        return jsonResponse(200, { ok: true }, cors);
      }

      if (action === 'unsubscribe' && method === 'POST') {
        const body = readJsonBody(event);
        const endpoint = validateEndpoint(body.endpoint, { allowAnyHost: config.allowAnyPushHost });
        const key = subscriptionKeyFor(endpoint);
        await store.del(key);
        await store.removeFromIndex([key]);
        return jsonResponse(200, { ok: true }, cors);
      }

      if (action === 'test' && method === 'POST') {
        const body = readJsonBody(event);
        const subscription = validateSubscription(body.subscription, { allowAnyHost: config.allowAnyPushHost });
        const lang = validateLang(body.lang);
        const res = await sender.send(subscription, { v: 1, type: 'test', lang, ts: now() });
        if (res.ok) return jsonResponse(200, { ok: true }, cors);
        if (res.statusCode === 404 || res.statusCode === 410) {
          return jsonResponse(410, { ok: false, error: 'subscription_gone' }, cors);
        }
        logger.warn?.('test push failed', { statusCode: res.statusCode, message: res.message });
        return jsonResponse(502, { ok: false, error: 'send_failed' }, cors);
      }

      return jsonResponse(404, { error: 'not_found' }, cors);
    } catch (err) {
      if (err instanceof ValidationError) {
        return jsonResponse(400, { error: 'invalid_request', message: err.message }, cors);
      }
      logger.error?.('request failed', { action, error: String(err?.message ?? err) });
      return jsonResponse(500, { error: 'internal_error' }, cors);
    }
  };
}

let cachedHandler = null;

export async function handler(event, context) {
  if (!cachedHandler) cachedHandler = createHandler(createDefaultDeps(process.env));
  return cachedHandler(event, context);
}
