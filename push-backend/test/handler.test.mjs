import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, loadConfig } from '../src/handler.js';
import { createMemoryStore } from '../src/store.js';
import { ValidationError } from '../src/validate.js';

const APPLE_ENDPOINT = 'https://web.push.apple.com/QH8xY2FkZGFkZmFkZmFkZmFk';
const SUBSCRIPTION = {
  endpoint: APPLE_ENDPOINT,
  expirationTime: null,
  keys: { p256dh: 'BOr7xQ6b2j-Yx1n8aPq0oQ', auth: 'hV3z0yQ8k1s2Xw' },
};
const ORIGIN = 'https://grizly911-crypto.github.io';

function makeHarness(sendResult = { ok: true, statusCode: 201 }) {
  const state = { nowMs: Date.parse('2026-12-20T05:00:25Z') };
  const store = createMemoryStore();
  const sentPayloads = [];
  const sender = {
    async send(subscription, payload) {
      sentPayloads.push({ subscription, payload });
      return typeof sendResult === 'function' ? sendResult(subscription, payload) : sendResult;
    },
  };
  const config = {
    ...loadConfig({}),
    vapidPublicKey: 'BTestPublicKey',
    allowedOrigins: [ORIGIN],
    dueWindowMs: 150_000,
  };
  const logger = { info() {}, warn() {}, error() {} };
  const handler = createHandler({ config, store, sender, now: () => state.nowMs, logger });
  return { handler, store, sender, state, sentPayloads };
}

function httpEvent(method, action, { body, origin = ORIGIN, headers = {} } = {}) {
  return {
    httpMethod: method,
    path: action ? `/${action}` : '/',
    queryStringParameters: action ? { action } : null,
    headers: {
      ...(origin ? { origin } : {}),
      ...headers,
    },
    body: body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body),
    isBase64Encoded: false,
  };
}

const SCHEDULE = {
  timezone: 'Europe/Moscow',
  lang: 'ru',
  meds: [
    {
      id: 'm1',
      name: 'Should not be stored',
      times: [480],
      weekdays: [7],
      endsOn: null,
      createdAt: 0,
    },
  ],
};

test('config endpoint returns VAPID key with CORS for allowed origin', async () => {
  const { handler } = makeHarness();
  const res = await handler(httpEvent('GET', 'config'));
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['access-control-allow-origin'], ORIGIN);
  assert.deepEqual(JSON.parse(res.body), { v: 1, vapidPublicKey: 'BTestPublicKey' });
});

test('disallowed origin and preflight are rejected', async () => {
  const { handler } = makeHarness();
  const res = await handler(httpEvent('GET', 'config', { origin: 'https://evil.example' }));
  assert.equal(res.statusCode, 403);
  const pre = await handler(httpEvent('OPTIONS', '', { origin: ORIGIN }));
  assert.equal(pre.statusCode, 204);
  assert.equal(pre.headers['access-control-allow-methods'], 'GET,POST,OPTIONS');
});

test('sync stores minimal schedule and timer sends payload without med names', async () => {
  const { handler, store, state, sentPayloads } = makeHarness();
  const sync = await handler(httpEvent('POST', 'sync', { body: { subscription: SUBSCRIPTION, schedule: SCHEDULE } }));
  assert.equal(sync.statusCode, 200);
  assert.equal(JSON.parse(sync.body).ok, true);

  const keys = await store.list();
  assert.equal(keys.length, 1);
  const record = await store.get(keys[0]);
  assert.equal(record.schedule.meds[0].name, undefined);
  assert.equal(record.schedule.meds[0].id, 'm1');
  assert.equal(JSON.stringify(record).includes('Should not be stored'), false);

  const tick = await handler({ messages: ['tick'] });
  assert.equal(tick.sent, 1);
  assert.equal(tick.errors, 0);
  assert.equal(sentPayloads.length, 1);
  const payload = sentPayloads[0].payload;
  assert.deepEqual(payload, {
    v: 1,
    type: 'dose',
    medId: 'm1',
    occurrenceKey: 'm1|2026-12-20|08:00',
    date: '2026-12-20',
    timeMin: 480,
    dueAt: Date.parse('2026-12-20T05:00:00Z'),
    lang: 'ru',
  });
  assert.equal(JSON.stringify(payload).includes('Should not be stored'), false);

  const again = await handler({ messages: ['tick'] });
  assert.equal(again.sent, 0);
  assert.equal(sentPayloads.length, 1);

  state.nowMs += 60_000;
  const next = await handler({ messages: ['tick'] });
  assert.equal(next.sent, 0);
});

test('sync keeps sent state so updated schedule does not resend', async () => {
  const { handler, store, sentPayloads } = makeHarness();
  await handler(httpEvent('POST', 'sync', { body: { subscription: SUBSCRIPTION, schedule: SCHEDULE } }));
  await handler({});
  assert.equal(sentPayloads.length, 1);
  await handler(httpEvent('POST', 'sync', { body: { subscription: SUBSCRIPTION, schedule: SCHEDULE } }));
  await handler({});
  assert.equal(sentPayloads.length, 1);
  const record = await store.get((await store.list())[0]);
  assert.equal(record.sent['m1|2026-12-20|08:00'], Date.parse('2026-12-20T05:00:00Z'));
});

test('gone subscriptions are removed on 410', async () => {
  const { handler, store } = makeHarness({ ok: false, statusCode: 410, message: 'Gone' });
  await handler(httpEvent('POST', 'sync', { body: { subscription: SUBSCRIPTION, schedule: SCHEDULE } }));
  const tick = await handler({});
  assert.equal(tick.removed, 1);
  assert.equal((await store.list()).length, 0);
});

test('transient send failure keeps subscription and retries within window', async () => {
  let fail = true;
  const { handler, store, state } = makeHarness(() => (fail ? { ok: false, statusCode: 500, message: 'oops' } : { ok: true, statusCode: 201 }));
  await handler(httpEvent('POST', 'sync', { body: { subscription: SUBSCRIPTION, schedule: SCHEDULE } }));
  const first = await handler({});
  assert.equal(first.errors, 1);
  assert.equal(first.sent, 0);
  assert.equal((await store.list()).length, 1);
  fail = false;
  state.nowMs += 60_000;
  const second = await handler({});
  assert.equal(second.sent, 1);
});

test('test action sends localized test push and reports gone', async () => {
  const { handler, sentPayloads } = makeHarness();
  const ok = await handler(httpEvent('POST', 'test', { body: { subscription: SUBSCRIPTION, lang: 'en' } }));
  assert.equal(ok.statusCode, 200);
  assert.equal(sentPayloads[0].payload.type, 'test');
  assert.equal(sentPayloads[0].payload.lang, 'en');

  const gone = makeHarness({ ok: false, statusCode: 404, message: 'Not found' });
  const res = await gone.handler(httpEvent('POST', 'test', { body: { subscription: SUBSCRIPTION } }));
  assert.equal(res.statusCode, 410);
});

test('unsubscribe deletes subscription', async () => {
  const { handler, store } = makeHarness();
  await handler(httpEvent('POST', 'sync', { body: { subscription: SUBSCRIPTION, schedule: SCHEDULE } }));
  assert.equal((await store.list()).length, 1);
  const res = await handler(httpEvent('POST', 'unsubscribe', { body: { endpoint: APPLE_ENDPOINT } }));
  assert.equal(res.statusCode, 200);
  assert.equal((await store.list()).length, 0);
});

test('stale index entries without a stored record are pruned on tick', async () => {
  const { handler, store } = makeHarness();
  await store.addToIndex('ghost');
  const tick = await handler({});
  assert.equal(tick.checked, 1);
  assert.equal(tick.removed, 0);
  assert.deepEqual(await store.list(), []);
});

test('rejects malformed sync bodies and wrong methods', async () => {
  const { handler } = makeHarness();
  const bad = await handler(httpEvent('POST', 'sync', { body: { subscription: { endpoint: 'https://evil.example/x' }, schedule: SCHEDULE } }));
  assert.equal(bad.statusCode, 400);
  assert.equal(JSON.parse(bad.body).error, 'invalid_request');

  const invalid = await handler(httpEvent('POST', 'sync', { body: '{oops' }));
  assert.equal(invalid.statusCode, 400);

  const wrongMethod = await handler(httpEvent('GET', 'sync'));
  assert.equal(wrongMethod.statusCode, 404);

  const noOrigin = await handler(httpEvent('GET', 'config', { origin: null }));
  assert.equal(noOrigin.statusCode, 200);
  assert.equal(noOrigin.headers['access-control-allow-origin'], undefined);

  assert.ok(new ValidationError('x') instanceof Error);
});
