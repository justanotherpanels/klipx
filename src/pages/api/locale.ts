import type { APIRoute } from 'astro';
import { LOCALE_COOKIE, isLocale, DEFAULT_LOCALE } from '../../i18n/config';
import { isSecureRequest } from '../../lib/auth';

function sanitizeNext(raw: string | null): string {
  if (!raw) return '/';
  // Only allow same-site path redirects.
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/';
  if (raw.startsWith('/api/locale')) return '/';
  return raw;
}

export const GET: APIRoute = ({ url, cookies, request, redirect }) => {
  const requested = url.searchParams.get('lang');
  const locale = isLocale(requested) ? requested : DEFAULT_LOCALE;
  const next = sanitizeNext(url.searchParams.get('next'));

  cookies.set(LOCALE_COOKIE, locale, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    httpOnly: false,
    secure: isSecureRequest(url, request),
  });

  return redirect(next, 303);
};

export const ALL: APIRoute = () =>
  new Response('Method Not Allowed', {
    status: 405,
    headers: { Allow: 'GET', 'Content-Type': 'text/plain; charset=utf-8' },
  });
