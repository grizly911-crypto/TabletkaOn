import { createHash } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

export function subscriptionKeyFor(endpoint) {
  return createHash('sha256').update(endpoint).digest('hex');
}

export function createS3Store({ bucket, endpoint, region, accessKeyId, secretAccessKey, prefix = 'subs/' }) {
  const client = new S3Client({
    endpoint,
    region,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  });
  const fullKey = (key) => `${prefix}${key}.json`;

  return {
    async get(key) {
      try {
        const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: fullKey(key) }));
        const text = await res.Body.transformToString('utf8');
        return JSON.parse(text);
      } catch (err) {
        if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) return null;
        throw err;
      }
    },
    async put(key, value) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: fullKey(key),
          Body: JSON.stringify(value),
          ContentType: 'application/json',
        }),
      );
    },
    async del(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: fullKey(key) }));
    },
    async list() {
      const keys = [];
      let token;
      do {
        const res = await client.send(
          new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
        );
        for (const item of res.Contents ?? []) {
          const key = item.Key ?? '';
          if (!key.startsWith(prefix) || !key.endsWith('.json')) continue;
          keys.push(key.slice(prefix.length, -'.json'.length));
        }
        token = res.IsTruncated ? res.NextContinuationToken : undefined;
      } while (token);
      return keys;
    },
  };
}

export function createMemoryStore() {
  const map = new Map();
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
      return [...map.keys()];
    },
  };
}
