import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createClient } from 'redis';
import { prisma } from './prisma';
import { consumeMemoryRateLimit } from './memory-rate-limit';
import {
  clearRedisRateLimit,
  consumeRedisRateLimit,
  type RedisRateLimitClient,
} from './redis-rate-limit';

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfter: number; unavailable?: boolean };

interface RedisClient extends RedisRateLimitClient {
  isReady: boolean;
  on(event: 'error', listener: (error: Error) => void): unknown;
  connect(): Promise<unknown>;
  destroy(): void;
}

interface RedisState {
  client?: RedisClient;
  connection?: Promise<RedisClient>;
  lastFailureLogAt: number;
}

const globalForRedis = globalThis as unknown as {
  __klipxRateLimitRedis?: RedisState;
};

function getRedisState(): RedisState {
  if (!globalForRedis.__klipxRateLimitRedis) {
    globalForRedis.__klipxRateLimitRedis = { lastFailureLogAt: 0 };
  }
  return globalForRedis.__klipxRateLimitRedis;
}

function logRedisFallback(error: unknown): void {
  const state = getRedisState();
  const now = Date.now();
  if (now - state.lastFailureLogAt < 30_000) return;
  state.lastFailureLogAt = now;
  console.error(
    '[rate-limit] Redis unavailable; using PostgreSQL fallback:',
    error instanceof Error ? error.message : error,
  );
}

async function getRedisClient(): Promise<RedisClient | null> {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;

  const state = getRedisState();
  if (state.client?.isReady) return state.client;
  if (state.connection) {
    const client = await state.connection;
    if (!client.isReady) throw new Error('Redis client is not ready');
    return client;
  }

  const caPath = process.env.REDIS_TLS_CA_PATH?.trim();
  const caValue = process.env.REDIS_TLS_CA?.replace(/\\n/g, '\n').trim();
  const ca = caValue || (caPath ? readFileSync(caPath) : undefined);
  const tlsEnabled =
    url.toLowerCase().startsWith('rediss://') ||
    process.env.REDIS_TLS?.trim().toLowerCase() === 'true' ||
    Boolean(ca);

  const client = createClient({
    url,
    socket: {
      ...(tlsEnabled ? { tls: true } : {}),
      ...(ca ? { ca } : {}),
      connectTimeout: 1_500,
      reconnectStrategy(retries) {
        if (retries >= 3) return false;
        return Math.min(100 * 2 ** retries, 500);
      },
    },
  }) as unknown as RedisClient;
  client.on('error', (error) => logRedisFallback(error));
  state.client = client;

  const connection = client.connect()
    .then(() => {
      if (!client.isReady) throw new Error('Redis connection did not become ready');
      return client;
    })
    .catch((error) => {
      if (state.client === client) {
        state.client = undefined;
        state.connection = undefined;
      }
      try {
        client.destroy();
      } catch {
        // Client may already have been closed during a failed connection.
      }
      throw error;
    });
  state.connection = connection;
  return connection;
}

/** Shared fixed-window limiter: Redis when REDIS_URL is configured, PostgreSQL otherwise. */
export async function consumeRateLimit(
  scope: string,
  identity: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  if (process.env.REDIS_URL?.trim()) {
    try {
      const client = await getRedisClient();
      if (client) {
        return await consumeRedisRateLimit(
          client as unknown as RedisRateLimitClient,
          scope,
          identity,
          limit,
          windowSeconds,
        );
      }
    } catch (error) {
      logRedisFallback(error);
    }
  }

  return consumeDatabaseRateLimit(scope, identity, limit, windowSeconds);
}

async function consumeDatabaseRateLimit(
  scope: string,
  identity: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const resetAt = new Date(windowStart + windowMs);
  const key = createHash('sha256').update(`${scope}\0${identity}\0${windowStart}`).digest('hex');

  try {
    const bucket = await prisma.rate_limit_bucket.upsert({
      where: { key },
      create: { key, count: 1, reset_at: resetAt },
      update: { count: { increment: 1 } },
      select: { count: true },
    });
    if (Math.random() < 0.005) {
      void prisma.rate_limit_bucket.deleteMany({ where: { reset_at: { lt: new Date(now - 60_000) } } }).catch(() => {});
    }
    return bucket.count > limit
      ? { allowed: false, retryAfter: Math.max(1, Math.ceil((resetAt.getTime() - now) / 1000)) }
      : { allowed: true };
  } catch (error) {
    console.error('[rate-limit] database unavailable:', error);
    return { allowed: false, retryAfter: 30, unavailable: true };
  }
}

/**
 * Limiter untuk endpoint sensitif: gunakan pre-filter memori yang lebih longgar
 * dulu supaya banjir request dari satu IP tidak sempat menulis ke PostgreSQL,
 * lalu tetap cek limiter database untuk penegakan lintas instance.
 */
export async function consumeRateLimitGuarded(
  scope: string,
  identity: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const localLimit = Math.max(limit * 4, limit + 10);
  const local = consumeMemoryRateLimit(`${scope}:flood`, identity, localLimit, windowSeconds);
  if (!local.allowed) return local;
  return consumeRateLimit(scope, identity, limit, windowSeconds);
}

export async function clearRateLimit(scope: string, identity: string, windowSeconds: number): Promise<void> {
  if (process.env.REDIS_URL?.trim()) {
    try {
      const client = await getRedisClient();
      if (client) {
        await clearRedisRateLimit(
          client as unknown as RedisRateLimitClient,
          scope,
          identity,
          windowSeconds,
        );
        return;
      }
    } catch (error) {
      logRedisFallback(error);
    }
  }

  const windowStart = Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds * 1000;
  const key = createHash('sha256').update(`${scope}\0${identity}\0${windowStart}`).digest('hex');
  await prisma.rate_limit_bucket.deleteMany({ where: { key } });
}
