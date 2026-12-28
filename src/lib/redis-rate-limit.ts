import { createHash } from 'node:crypto';

export interface RedisRateLimitClient {
  eval(
    script: string,
    options: { keys: string[]; arguments: string[] },
  ): Promise<unknown>;
  del(key: string): Promise<unknown>;
}

const FIXED_WINDOW_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
local ttl = redis.call('TTL', KEYS[1])
if count > tonumber(ARGV[2]) then
  return { 0, ttl }
end
return { 1, ttl }
`;

function redisKey(scope: string, identity: string, windowStart: number): string {
  const digest = createHash('sha256')
    .update(`${scope}\0${identity}\0${windowStart}`)
    .digest('hex');
  return `klipx:rate-limit:${digest}`;
}

export async function consumeRedisRateLimit(
  client: RedisRateLimitClient,
  scope: string,
  identity: string,
  limit: number,
  windowSeconds: number,
  now = Date.now(),
): Promise<{ allowed: true } | { allowed: false; retryAfter: number }> {
  const safeWindowSeconds = Math.max(1, Math.floor(windowSeconds));
  const safeLimit = Math.max(1, Math.floor(limit));
  const windowMs = safeWindowSeconds * 1_000;
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const retryAfter = Math.max(1, Math.ceil((windowStart + windowMs - now) / 1_000));
  const key = redisKey(scope, identity, windowStart);

  const response = await client.eval(FIXED_WINDOW_SCRIPT, {
    keys: [key],
    arguments: [String(retryAfter), String(safeLimit)],
  });

  if (!Array.isArray(response) || response.length < 2) {
    throw new Error('Redis returned an invalid rate-limit response');
  }

  if (Number(response[0]) === 1) return { allowed: true };
  const ttl = Number(response[1]);
  return {
    allowed: false,
    retryAfter: Number.isFinite(ttl) && ttl > 0 ? ttl : retryAfter,
  };
}

export async function clearRedisRateLimit(
  client: RedisRateLimitClient,
  scope: string,
  identity: string,
  windowSeconds: number,
  now = Date.now(),
): Promise<void> {
  const safeWindowSeconds = Math.max(1, Math.floor(windowSeconds));
  const windowMs = safeWindowSeconds * 1_000;
  const windowStart = Math.floor(now / windowMs) * windowMs;
  await client.del(redisKey(scope, identity, windowStart));
}
