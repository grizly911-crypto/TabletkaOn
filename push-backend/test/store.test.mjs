import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, loadConfig } from '../src/handler.js';
import { createS3Store } from '../src/store.js';

function createFakeS3() {
  const objects = new Map();
  const ops = { get: 0, put: 0, list: 0, del: 0 };

  function notFound() {
    const err = new Error('NoSuchKey');
    err.name = 'NoSuchKey';
    err.$metadata = { httpStatusCode: 404 };
    return err;
  }

  const client = {
    async send(command) {
      const name = command.constructor.name;
      const input = command.input;
      if (name === 'GetObjectCommand') {
        ops.get++;
        if (!objects.has(input.Key)) throw notFound();
        const body = objects.get(input.Key);
        return {
          Body: {
            async transformToString() {
              return body;
            },
          },
        };
      }
      if (name === 'PutObjectCommand') {
        ops.put++;
        objects.set(input.Key, input.Body);
        return {};
      }
      if (name === 'DeleteObjectCommand') {
        ops.del++;
        objects.delete(input.Key);
        return {};
      }
      if (name === 'ListObjectsV2Command') {
        ops.list++;
        const prefix = input.Prefix ?? '';
        const keys = [...objects.keys()].filter((key) => key.startsWith(prefix));
        return {
          Contents: keys.map((Key) => ({ Key })),
          IsTruncated: false,
        };
      }
      throw new Error(`unexpected command ${name}`);
    },
  };

  return { objects, ops, client };
}

function makeStore(fake) {
  return createS3Store({
    bucket: 'bucket',
    endpoint: 'https://storage.yandexcloud.net',
    region: 'ru-central1',
    accessKeyId: 'id',
    secretAccessKey: 'secret',
    prefix: 'subs/',
    client: fake.client,
  });
}

test('s3 store migrates legacy objects to an index and then lists with GET only', async () => {
  const fake = createFakeS3();
  const legacyKey = 'a'.repeat(64);
  fake.objects.set(`subs/${legacyKey}.json`, JSON.stringify({ v: 1 }));
  const store = makeStore(fake);

  assert.deepEqual(await store.list(), [legacyKey]);
  assert.equal(fake.ops.list, 1);
  assert.equal(fake.ops.put, 1);
  assert.deepEqual(JSON.parse(fake.objects.get('subs/_index.json')), { v: 1, keys: [legacyKey] });

  fake.ops.get = 0;
  fake.ops.put = 0;
  fake.ops.list = 0;
  assert.deepEqual(await store.list(), [legacyKey]);
  assert.equal(fake.ops.list, 0);
  assert.equal(fake.ops.get, 1);
  assert.equal(fake.ops.put, 0);
});

test('s3 store creates an empty index once so empty buckets never repeat LIST', async () => {
  const fake = createFakeS3();
  const store = makeStore(fake);

  assert.deepEqual(await store.list(), []);
  assert.equal(fake.ops.list, 1);
  assert.deepEqual(await store.list(), []);
  assert.equal(fake.ops.list, 1);
  assert.deepEqual(JSON.parse(fake.objects.get('subs/_index.json')), { v: 1, keys: [] });
});

test('s3 store index add/remove skips redundant writes and ignores _index during migration', async () => {
  const fake = createFakeS3();
  const store = makeStore(fake);

  fake.objects.set('subs/_index.json', '{broken');
  fake.objects.set('subs/legacy.json', JSON.stringify({ v: 1 }));
  assert.deepEqual(await store.list(), ['legacy']);
  assert.equal(fake.ops.list, 1);
  assert.deepEqual(JSON.parse(fake.objects.get('subs/_index.json')).keys, ['legacy']);

  await store.addToIndex('k1');
  assert.deepEqual(JSON.parse(fake.objects.get('subs/_index.json')).keys, ['legacy', 'k1']);
  fake.ops.put = 0;
  await store.addToIndex('k1');
  assert.equal(fake.ops.put, 0);

  await store.removeFromIndex(['legacy', 'missing']);
  assert.deepEqual(JSON.parse(fake.objects.get('subs/_index.json')).keys, ['k1']);
  await store.removeFromIndex(['missing']);
  assert.deepEqual(await store.list(), ['k1']);
});

test('timer tick over an indexed subscription uses GET only and never LIST', async () => {
  const fake = createFakeS3();
  const key = 'b'.repeat(64);
  fake.objects.set('subs/_index.json', JSON.stringify({ v: 1, keys: [key] }));
  fake.objects.set(
    `subs/${key}.json`,
    JSON.stringify({
      v: 1,
      endpoint: 'https://web.push.apple.com/QH8xY2FkZGFkZmFkZmFkZmFk',
      keys: { p256dh: 'BOr7xQ6b2j-Yx1n8aPq0oQ', auth: 'hV3z0yQ8k1s2Xw' },
      schedule: { timezone: 'UTC', lang: 'ru', meds: [] },
      sent: {},
    }),
  );
  const store = makeStore(fake);
  const config = { ...loadConfig({}), vapidPublicKey: 'BTestPublicKey', dueWindowMs: 150_000 };
  const handler = createHandler({
    config,
    store,
    sender: { async send() { throw new Error('should not send'); } },
    now: () => Date.parse('2026-12-20T05:00:25Z'),
    logger: { info() {}, warn() {}, error() {} },
  });

  const tick = await handler({ messages: ['tick'] });
  assert.equal(tick.checked, 1);
  assert.equal(tick.sent, 0);
  assert.equal(fake.ops.list, 0);
  assert.equal(fake.ops.get, 2);
  assert.equal(fake.ops.put, 0);
});
