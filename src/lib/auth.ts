import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { AstroCookies } from 'astro';
import { prisma } from './prisma';
import { logAppError } from './security-log';

const scrypt = promisify(scryptCallback);

export const SESSION_COOKIE = 'klipx_session';

/** Umur session default: 7 hari. */
export const SESSION_TTL = 60 * 60 * 24 * 7;
/** Umur session bila "Ingat saya" dicentang: 30 hari. */
export const SESSION_TTL_REMEMBER = 60 * 60 * 24 * 30;

const SCRYPT_KEYLEN = 64;
const SCRYPT_PREFIX = 'scrypt';

export type UserLevel = 'Member' | 'Admin';

export interface SessionUser {
  id: number;
  uuid: string;
  full_name: string;
  email: string;
  level: UserLevel;
  mfa_enabled: boolean;
}

/* -------------------------------------------------------------------------- */
/*                               Password hash                                */
/* -------------------------------------------------------------------------- */

/** Hash password memakai scrypt + salt acak. Format: `scrypt$<salt>$<hash>` (base64url). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = (await scrypt(password.normalize('NFKC'), salt, SCRYPT_KEYLEN)) as Buffer;
  return `${SCRYPT_PREFIX}$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

/** Bandingkan password dengan hash tersimpan secara constant-time. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) return false;

  try {
    const salt = Buffer.from(parts[1], 'base64url');
    const expected = Buffer.from(parts[2], 'base64url');
    if (salt.length === 0 || expected.length !== SCRYPT_KEYLEN) return false;

    const derived = (await scrypt(password.normalize('NFKC'), salt, SCRYPT_KEYLEN)) as Buffer;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/*                                  Session                                   */
/* -------------------------------------------------------------------------- */

/** Token mentah hanya ada di cookie browser; database menyimpan hash SHA-256-nya. */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export interface SessionMeta {
  userAgent?: string | null;
  ip?: string | null;
}

export async function createSession(
  userUuid: string,
  maxAgeSeconds: number,
  meta?: SessionMeta,
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + maxAgeSeconds * 1000);

  await prisma.session.create({
    data: {
      token_hash: hashToken(token),
      user_uuid: userUuid,
      expires_at: expiresAt,
      user_agent: meta?.userAgent?.slice(0, 255) ?? null,
      ip_address: meta?.ip?.slice(0, 64) ?? null,
    },
  });

  return { token, expiresAt };
}

/** Ambil user dari token session. Session kedaluwarsa langsung dihapus dan dianggap tidak valid. */
export async function getSessionUser(token: string | undefined | null): Promise<SessionUser | null> {
  if (!token || token.length < 20 || token.length > 200) return null;

  try {
    const session = await prisma.session.findUnique({
      where: { token_hash: hashToken(token) },
      include: {
        user: {
          select: {
            id: true,
            uuid: true,
            full_name: true,
            email: true,
            level: true,
            mfa_enabled: true,
          },
        },
      },
    });

    if (!session) return null;

    if (session.expires_at.getTime() <= Date.now()) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      return null;
    }

    return session.user;
  } catch (err) {
    logAppError('auth.session.read-error', err);
    return null;
  }
}

export async function destroySession(token: string | undefined | null): Promise<void> {
  if (!token) return;
  try {
    await prisma.session.deleteMany({ where: { token_hash: hashToken(token) } });
  } catch (err) {
    logAppError('auth.session.delete-error', err);
  }
}

/* -------------------------------------------------------------------------- */
/*                                  Cookies                                   */
/* -------------------------------------------------------------------------- */

/** Cookie `Secure` hanya saat request benar-benar HTTPS (langsung atau lewat reverse proxy). */
export function isSecureRequest(url: URL, request?: Request): boolean {
  if (url.protocol === 'https:') return true;
  const forwardedProto = request?.headers.get('x-forwarded-proto');
  return forwardedProto?.split(',')[0]?.trim().toLowerCase() === 'https';
}

export function setSessionCookie(cookies: AstroCookies, token: string, maxAge: number, secure: boolean): void {
  cookies.set(SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge,
  });
}

export function clearSessionCookie(cookies: AstroCookies, secure: boolean): void {
  cookies.set(SESSION_COOKIE, '', {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge: 0,
  });
}

/* -------------------------------------------------------------------------- */
/*                              Helper validasi                               */
/* -------------------------------------------------------------------------- */

/**
 * Pastikan parameter `next` hanya berupa path internal (bukan open redirect).
 * Mengembalikan null bila tidak aman atau mengarah kembali ke halaman auth.
 */
export function sanitizeNext(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null;
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;

  try {
    const base = 'http://klipx.local';
    const parsed = new URL(value, base);
    if (parsed.origin !== base) return null;
    if (parsed.pathname === '/auth' || parsed.pathname.startsWith('/auth/')) return null;
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return null;
  }
}

export function isAdmin(user: SessionUser | null | undefined): boolean {
  return user?.level === 'Admin';
}

export function isAdminPath(path: string): boolean {
  return path === '/admin' || path.startsWith('/admin/');
}

export function normalizeEmail(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* -------------------------------------------------------------------------- */
/*                         Throttle percobaan login                           */
/* -------------------------------------------------------------------------- */

const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 8;

interface AttemptRecord {
  count: number;
  resetAt: number;
}

const loginAttempts = new Map<string, AttemptRecord>();

function getAttempt(key: string): AttemptRecord | undefined {
  const record = loginAttempts.get(key);
  if (!record) return undefined;
  if (record.resetAt <= Date.now()) {
    loginAttempts.delete(key);
    return undefined;
  }
  return record;
}

/** Sisa waktu blokir (detik) untuk key ini; 0 berarti boleh mencoba. */
export function loginBlockedFor(key: string): number {
  const record = getAttempt(key);
  if (!record || record.count < LOGIN_MAX_ATTEMPTS) return 0;
  return Math.max(1, Math.ceil((record.resetAt - Date.now()) / 1000));
}

export function recordLoginFailure(key: string): void {
  const record = getAttempt(key);
  if (record) {
    record.count += 1;
  } else {
    // Bersihkan entri kedaluwarsa sesekali agar Map tidak tumbuh tanpa batas.
    if (loginAttempts.size > 500) {
      const now = Date.now();
      for (const [k, v] of loginAttempts) {
        if (v.resetAt <= now) loginAttempts.delete(k);
      }
    }
    loginAttempts.set(key, { count: 1, resetAt: Date.now() + LOGIN_WINDOW_MS });
  }
}

export function clearLoginFailures(key: string): void {
  loginAttempts.delete(key);
}
