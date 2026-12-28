import { createHash } from 'node:crypto';
import { prisma } from './prisma';

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfter: number; unavailable?: boolean };

/** Fixed-window limiter backed by PostgreSQL so limits are shared across serverless instances. */
export async function consumeRateLimit(scope: string, identity: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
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

export async function clearRateLimit(scope: string, identity: string, windowSeconds: number): Promise<void> {
  const windowStart = Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds * 1000;
  const key = createHash('sha256').update(`${scope}\0${identity}\0${windowStart}`).digest('hex');
  await prisma.rate_limit_bucket.deleteMany({ where: { key } });
}
