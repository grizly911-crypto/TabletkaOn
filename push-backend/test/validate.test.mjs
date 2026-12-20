import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ValidationError,
  readJsonBody,
  validateEndpoint,
  validateSchedule,
  validateSubscription,
} from '../src/validate.js';

const APPLE_ENDPOINT = 'https://web.push.apple.com/QH8xY2FkZGFkZmFkZmFkZmFk';
const FCM_ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc123';

test('validateEndpoint accepts known push services and rejects others', () => {
  assert.equal(validateEndpoint(APPLE_ENDPOINT), APPLE_ENDPOINT);
  assert.equal(validateEndpoint(FCM_ENDPOINT), FCM_ENDPOINT);
  assert.equal(
    validateEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc'),
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
  );
  assert.throws(() => validateEndpoint('http://web.push.apple.com/x'), ValidationError);
  assert.throws(() => validateEndpoint('https://evil.example/x'), ValidationError);
  assert.throws(() => validateEndpoint('not a url'), ValidationError);
  assert.equal(
    validateEndpoint('https://localhost:9000/push', { allowAnyHost: true }),
    'https://localhost:9000/push',
  );
});

test('validateSubscription requires endpoint and keys', () => {
  const sub = validateSubscription({
    endpoint: APPLE_ENDPOINT,
    expirationTime: null,
    keys: { p256dh: 'BOr7xQ6b2j-Yx1n8aPq0oQ', auth: 'hV3z0yQ8k1s2Xw' },
  });
  assert.deepEqual(sub, {
    endpoint: APPLE_ENDPOINT,
    expirationTime: null,
    keys: { p256dh: 'BOr7xQ6b2j-Yx1n8aPq0oQ', auth: 'hV3z0yQ8k1s2Xw' },
  });
  assert.throws(() => validateSubscription({ endpoint: APPLE_ENDPOINT }), ValidationError);
  assert.throws(
    () => validateSubscription({ endpoint: APPLE_ENDPOINT, keys: { p256dh: 'short', auth: 'hV3z0yQ8k1s2Xw' } }),
    ValidationError,
  );
  const ignored = validateSubscription({
    endpoint: APPLE_ENDPOINT,
    keys: { p256dh: 'BOr7xQ6b2j-Yx1n8aPq0oQ', auth: 'hV3z0yQ8k1s2Xw' },
    extra: 'ignored',
  });
  assert.equal('extra' in ignored, false);
});

test('validateSchedule normalizes meds and limits', () => {
  const schedule = validateSchedule({
    timezone: 'Europe/Moscow',
    lang: 'en',
    meds: [
      {
        id: 'm1',
        name: 'Secret name is ignored',
        times: [1200, 480, 480],
        weekdays: [7, 1, 7],
        endsOn: '2026-12-31',
        createdAt: 123,
      },
      { id: 'm2', times: [60] },
    ],
  });
  assert.deepEqual(schedule, {
    timezone: 'Europe/Moscow',
    lang: 'en',
    meds: [
      { id: 'm1', times: [480, 1200], weekdays: [1, 7], endsOn: '2026-12-31', createdAt: 123 },
      { id: 'm2', times: [60], weekdays: [], endsOn: null, createdAt: 0 },
    ],
  });
  assert.throws(() => validateSchedule({ timezone: 'Mars/Olympus', meds: [] }), ValidationError);
  assert.throws(() => validateSchedule({ timezone: 'UTC', meds: 'nope' }), ValidationError);
  assert.throws(() => validateSchedule({ timezone: 'UTC', meds: [{ id: 'm', times: [1440] }] }), ValidationError);
  assert.throws(() => validateSchedule({ timezone: 'UTC', meds: [{ id: 'm', times: [10], weekdays: [0] }] }), ValidationError);
  assert.throws(
    () => validateSchedule({ timezone: 'UTC', meds: [{ id: 'm', times: [10], endsOn: '31.12.2026' }] }),
    ValidationError,
  );
  assert.throws(
    () => validateSchedule({ timezone: 'UTC', meds: [{ id: 'a', times: [1] }, { id: 'a', times: [2] }] }),
    ValidationError,
  );
});

test('readJsonBody parses base64 and rejects oversized or malformed input', () => {
  assert.deepEqual(readJsonBody({ body: '{"a":1}' }), { a: 1 });
  assert.deepEqual(readJsonBody({ body: Buffer.from('{"a":2}').toString('base64'), isBase64Encoded: true }), { a: 2 });
  assert.deepEqual(readJsonBody({}), {});
  assert.throws(() => readJsonBody({ body: 'nope' }), ValidationError);
  assert.throws(() => readJsonBody({ body: '[]' }), ValidationError);
  assert.throws(() => readJsonBody({ body: 'x'.repeat(70 * 1024) }), ValidationError);
  assert.throws(() => readJsonBody({ body: '{}', headers: { 'Content-Length': String(70 * 1024) } }), ValidationError);
});
