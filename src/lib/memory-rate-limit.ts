export type MemoryRateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfter: number };

interface MemoryBucket {
  count: number;
  resetAt: number;
}

interface MemoryRateLimitState {
  buckets: Map<string, MemoryBucket>;
}

const MAX_BUCKETS = 5_000;

const globalForRateLimit = globalThis as unknown as {
  __klipxMemoryRateLimit?: MemoryRateLimitState;
};

function getState(): MemoryRateLimitState {
  if (!globalForRateLimit.__klipxMemoryRateLimit) {
    globalForRateLimit.__klipxMemoryRateLimit = { buckets: new Map() };
  }
  return globalForRateLimit.__klipxMemoryRateLimit;
}

function cleanupExpired(state: MemoryRateLimitState, now: number): void {
  for (const [key, bucket] of state.buckets) {
    if (bucket.resetAt <= now) state.buckets.delete(key);
  }
  // Map menjaga urutan insert; hapus entri terlama jika masih penuh.
  while (state.buckets.size >= MAX_BUCKETS) {
    const oldestKey = state.buckets.keys().next().value;
    if (oldestKey === undefined) break;
    state.buckets.delete(oldestKey);
  }
}

/**
 * Fixed-window limiter ringan di memori proses.
 *
 * Cocok untuk endpoint read-only/heavy-hit yang tidak perlu berbagi state
 * antar instance, atau sebagai pre-filter sebelum limiter database agar
 * lonjakan traffic tidak menghasilkan satu query tulis per request.
 */
export function consumeMemoryRateLimit(
  scope: string,
  identity: string,
  limit: number,
  windowSeconds: number,
): MemoryRateLimitResult {
  const now = Date.now();
  const windowMs = Math.max(1, windowSeconds) * 1_000;
  const resetAt = Math.floor(now / windowMs) * windowMs + windowMs;
  const key = `${scope}\0${identity}\0${resetAt}`;
  const state = getState();

  let bucket = state.buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    if (!bucket && state.buckets.size >= MAX_BUCKETS) cleanupExpired(state, now);
    bucket = { count: 0, resetAt };
    state.buckets.set(key, bucket);
  }

  bucket.count += 1;
  if (bucket.count > limit) {
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((resetAt - now) / 1_000)),
    };
  }
  return { allowed: true };
}

/** Hanya dipakai test agar state global tidak bocor antar kasus. */
export function resetMemoryRateLimitsForTests(): void {
  delete globalForRateLimit.__klipxMemoryRateLimit;
}
