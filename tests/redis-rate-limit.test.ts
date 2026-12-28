import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearRedisRateLimit,
  consumeRedisRateLimit,
  type RedisRateLimitClient,
} from '../src/lib/redis-rate-limit.ts';

class FakeRedis implements RedisRateLimitClient {
  readonly buckets = new Map<string, { count: number; ttl: number }>();
  lastEval?: { script: string; key: string; arguments: string[] };

  async eval(
    script: string,
    options: { keys: string[]; arguments: string[] },
  ): Promise<unknown> {
    const [key] = options.keys;
    const [ttlRaw, limitRaw] = options.arguments;
    const ttl = Number(ttlRaw);
    const limit = Number(limitRaw);
    const bucket = this.buckets.get(key) ?? { count: 0, ttl };
    bucket.count += 1;
    this.buckets.set(key, bucket);
    this.lastEval = { script, key, arguments: options.arguments };
    return [bucket.count > limit ? 0 : 1, bucket.ttl];
  }

  async del(key: string): Promise<number> {
    return Number(this.buckets.delete(key));
  }
}

test('Redis limiter atomically allows up to the configured limit and returns retry time', async () => {
  const redis = new FakeRedis();
  const now = 1_700_000_025_000;
  const options = [redis, 'login', 'private-user-id', 2, 60, now] as const;

  assert.deepEqual(await consumeRedisRateLimit(...options), { allowed: true });
  assert.deepEqual(await consumeRedisRateLimit(...options), { allowed: true });
  assert.deepEqual(await consumeRedisRateLimit(...options), { allowed: false, retryAfter: 15 });
  assert.ok(redis.lastEval?.script.includes("redis.call('INCR'"));
  assert.deepEqual(redis.lastEval?.arguments, ['15', '2']);
  assert.ok(redis.lastEval?.key.startsWith('klipx:rate-limit:'));
  assert.equal(redis.lastEval?.key.includes('private-user-id'), false);
});

test('Redis clear removes the current fixed-window bucket', async () => {
  const redis = new FakeRedis();
  const now = 1_700_000_025_000;

  assert.deepEqual(
    await consumeRedisRateLimit(redis, 'login', 'user-1', 1, 60, now),
    { allowed: true },
  );
  assert.deepEqual(
    await consumeRedisRateLimit(redis, 'login', 'user-1', 1, 60, now),
    { allowed: false, retryAfter: 15 },
  );

  await clearRedisRateLimit(redis, 'login', 'user-1', 60, now);
  assert.deepEqual(
    await consumeRedisRateLimit(redis, 'login', 'user-1', 1, 60, now),
    { allowed: true },
  );
});
