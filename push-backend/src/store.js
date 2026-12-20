import { createHash } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

export const INDEX_KEY = '_index';

export function subscriptionKeyFor(endpoint) {
  return createHash('sha256').update(endpoint).digest('hex');
}

export function createS3Store({
  bucket,
  endpoint,
  region,
  accessKeyId,
  secretAccessKey,
  prefix = 'subs/',
  client: providedClient,
}) {
  const client =
    providedClient ??
    new S3Client({
      endpoint,
      region,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    });
  const fullKey = (key) => `${prefix}${key}.json`;

  async function getObject(key) {
    try {
      const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: fullKey(key) }));
      const text = await res.Body.transformToString('utf8');
      return JSON.parse(text);
    } catch (err) {
      if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) return null;
      throw err;
    }
  }

  async function putObject(key, value) {
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: fullKey(key),
        Body: JSON.stringify(value),
        ContentType: 'application/json',
      }),
    );
  }

  async function deleteObject(key) {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: fullKey(key) }));
  }

  async function readIndex() {
    let record;
    try {
      record = await getObject(INDEX_KEY);
    } catch (err) {
      if (err instanceof SyntaxError) return null;
      throw err;
    }
    if (!record || !Array.isArray(record.keys)) return null;
    return [...new Set(record.keys.filter((k) => typeof k === 'string' && k.length > 0))];
  }

  async function writeIndex(keys) {
    await putObject(INDEX_KEY, { v: 1, keys });
  }

  async function listObjects() {
    const keys = [];
    let token;
    do {
      const res = await client.send(
        new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
      );
      for (const item of res.Contents ?? []) {
        const key = item.Key ?? '';
        if (!key.startsWith(prefix) || !key.endsWith('.json')) continue;
        const shortKey = key.slice(prefix.length, -'.json'.length);
        if (shortKey === INDEX_KEY) continue;
        keys.push(shortKey);
      }
      token = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (token);
    return [...new Set(keys)];
  }

  async function loadIndex() {
    const indexed = await readIndex();
    if (indexed) return indexed;
    const keys = await listObjects();
    await writeIndex(keys);
    return keys;
  }

  return {
    async get(key) {
      return getObject(key);
    },
    async put(key, value) {
      await putObject(key, value);
    },
    async del(key) {
      await deleteObject(key);
    },
    async list() {
      return loadIndex();
    },
    async addToIndex(key) {
      const keys = await loadIndex();
      if (keys.includes(key)) return;
      await writeIndex([...keys, key]);
    },
    async removeFromIndex(keysToRemove) {
      const remove = new Set(keysToRemove);
      if (remove.size === 0) return;
      const keys = await loadIndex();
      const next = keys.filter((key) => !remove.has(key));
      if (next.length !== keys.length) await writeIndex(next);
    },
  };
}

export function createMemoryStore() {
  const map = new Map();
  const index = new Set();
  return {
    map,
    async get(key) {
      return map.has(key) ? structuredClone(map.get(key)) : null;
    },
    async put(key, value) {
      map.set(key, structuredClone(value));
    },
    async del(key) {
      map.delete(key);
    },
    async list() {
      return [...index];
    },
    async addToIndex(key) {
      index.add(key);
    },
    async removeFromIndex(keys) {
      for (const key of keys) index.delete(key);
    },
  };
}
