import { defineMiddleware } from 'astro:middleware';
import {
  SESSION_COOKIE,
  getSessionUser,
  isAdmin,
  isAdminPath,
  sanitizeNext,
  type SessionUser,
} from './lib/auth';
import { LOCALE_COOKIE, LOCALE_META, resolveLocale, type Locale } from './i18n/config';
import { t } from './i18n/translate';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function applySecurityHeaders(response: Response, secure: boolean): Response {
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Content-Security-Policy', "frame-ancestors 'none'");
  if (secure) headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/** Halaman 403 untuk user yang sudah login tetapi bukan Admin. */
function forbiddenResponse(user: SessionUser, nextPath: string, locale: Locale): Response {
  const name = escapeHtml(user.full_name);
  const email = escapeHtml(user.email);
  const loginHref = `/auth/login?next=${encodeURIComponent(nextPath)}`;
  const meta = LOCALE_META[locale];

  const html = `<!doctype html>
<html lang="${meta.htmlLang}" dir="${meta.dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex" />
  <title>${escapeHtml(t(locale, 'mw.forbidden.title'))}</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; min-height: 100%; }
    body {
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: 24px 18px;
      background-color: #050506;
      background-image:
        radial-gradient(60% 45% at 12% 0%, rgba(229, 9, 20, 0.22), transparent 62%),
        radial-gradient(45% 45% at 92% 100%, rgba(229, 9, 20, 0.12), transparent 70%);
      color: #f4f4f5;
      font-family: "Inter Variable", "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .card {
      width: 100%;
      max-width: 420px;
      padding: 28px 24px 24px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 20px;
      background: rgba(18, 18, 21, 0.88);
      box-shadow: 0 30px 60px -30px rgba(0, 0, 0, 0.9);
      text-align: center;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 11px;
      border-radius: 999px;
      border: 1px solid rgba(229, 9, 20, 0.35);
      background: rgba(229, 9, 20, 0.12);
      color: #ff8a91;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .icon {
      width: 60px;
      height: 60px;
      margin: 20px auto 14px;
      display: grid;
      place-items: center;
      border-radius: 18px;
      background: linear-gradient(135deg, rgba(255, 42, 53, 0.22), rgba(184, 7, 16, 0.18));
      border: 1px solid rgba(229, 9, 20, 0.3);
      color: #ff6b73;
    }
    h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.02em; color: #fff; }
    p { margin: 10px 0 0; font-size: 14px; line-height: 1.6; color: #a1a1aa; }
    .who {
      margin: 18px 0 0;
      padding: 10px 12px;
      border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.07);
      background: rgba(255, 255, 255, 0.03);
      font-size: 12px;
      color: #d4d4d8;
      line-height: 1.5;
      word-break: break-word;
    }
    .who strong { color: #fff; font-weight: 600; }
    .who .lvl {
      display: inline-block;
      margin-left: 4px;
      padding: 1px 7px;
      border-radius: 999px;
      background: rgba(161, 161, 170, 0.15);
      color: #d4d4d8;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    .actions { margin-top: 20px; display: grid; gap: 10px; }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      min-height: 44px;
      padding: 10px 16px;
      border-radius: 12px;
      border: 1px solid transparent;
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
      transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .btn-primary { background: #e50914; color: #fff; }
    .btn-primary:hover { background: #b80710; }
    .btn-ghost { background: rgba(255, 255, 255, 0.04); border-color: rgba(255, 255, 255, 0.1); color: #e4e4e7; }
    .btn-ghost:hover { background: rgba(255, 255, 255, 0.08); color: #fff; }
    .btn-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .btn-row form { margin: 0; display: flex; }
    .brand { margin-top: 22px; font-size: 11px; color: #52525b; letter-spacing: 0.04em; }
    .brand strong { color: #a1a1aa; font-weight: 700; }
  </style>
</head>
<body>
  <main class="card" role="main">
    <span class="badge">${escapeHtml(t(locale, 'mw.forbidden.badge'))}</span>
    <div class="icon" aria-hidden="true">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 3l7 3v5c0 4.4-2.9 8.3-7 9.5C7.9 19.3 5 15.4 5 11V6l7-3z" />
        <path d="M12 9v4" />
        <path d="M12 16h.01" />
      </svg>
    </div>
    <h1>${escapeHtml(t(locale, 'mw.forbidden.heading'))}</h1>
    <p>${t(locale, 'mw.forbidden.desc')}</p>
    <div class="who">
      ${escapeHtml(t(locale, 'mw.forbidden.signedInAs'))} <strong>${name}</strong><span class="lvl">${escapeHtml(user.level)}</span><br />
      <span>${email}</span>
    </div>
    <div class="actions">
      <a class="btn btn-primary" href="${loginHref}">${escapeHtml(t(locale, 'mw.forbidden.loginAdmin'))}</a>
      <div class="btn-row">
        <a class="btn btn-ghost" href="/">${escapeHtml(t(locale, 'mw.forbidden.home'))}</a>
        <form method="POST" action="/auth/logout">
          <button class="btn btn-ghost" type="submit">${escapeHtml(t(locale, 'mw.forbidden.logout'))}</button>
        </form>
      </div>
    </div>
    <div class="brand"><strong>KlipX</strong> Studio · ${escapeHtml(t(locale, 'admin.console'))}</div>
  </main>
</body>
</html>`;

  return new Response(html, {
    status: 403,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { cookies, url, request, locals } = context;
  const pathname = url.pathname;
  const secureRequest = url.protocol === 'https:' || request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase() === 'https';

  // 0. Tentukan bahasa aktif dari cookie (default English).
  const locale = resolveLocale(cookies.get(LOCALE_COOKIE)?.value);
  locals.locale = locale;

  // 1. Muat user dari cookie session (token mentah -> hash -> database).
  let user: SessionUser | null = null;
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    user = await getSessionUser(token);
    if (!user) {
      // Cookie kedaluwarsa / tidak dikenal: bersihkan agar tidak dikirim terus-menerus.
      cookies.delete(SESSION_COOKIE, { path: '/' });
    }
  }
  locals.user = user;

  const adminRoute = isAdminPath(pathname);

  // 2. Proteksi CSRF: setiap request non-GET harus berasal dari host yang sama.
  //    Dicek terhadap header Host / X-Forwarded-Host (bukan url.host) agar tetap benar
  //    saat aplikasi diakses lewat domain, reverse proxy, atau IP lokal.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim().toLowerCase();
    const requestHost = forwardedHost || request.headers.get('host')?.trim().toLowerCase() || url.host.toLowerCase();

    const origin = request.headers.get('origin');
    if (origin) {
      let originHost: string | null = null;
      try {
        originHost = new URL(origin).host.toLowerCase();
      } catch {
        originHost = null;
      }
      if (originHost !== requestHost) {
        return applySecurityHeaders(new Response(t(locale, 'mw.csrfOrigin'), {
          status: 403,
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
        }), secureRequest);
      }
    }

    const fetchSite = request.headers.get('sec-fetch-site');
    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
      return applySecurityHeaders(new Response(t(locale, 'mw.csrfCrossSite'), {
        status: 403,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      }), secureRequest);
    }
  }

  // 3. Semua halaman /admin dan /admin/* wajib session login dengan level Admin.
  if (adminRoute) {
    if (!user) {
      const nextUrl = encodeURIComponent(pathname + url.search);
      return applySecurityHeaders(context.redirect(`/auth/login?next=${nextUrl}`, 303), secureRequest);
    }
    if (!isAdmin(user)) {
      return applySecurityHeaders(forbiddenResponse(user, pathname + url.search, locale), secureRequest);
    }
  }

  // 4. Admin yang sudah login tidak perlu melihat halaman login/register lagi.
  if ((pathname === '/auth/login' || pathname === '/auth/register') && request.method === 'GET' && isAdmin(user)) {
    return applySecurityHeaders(context.redirect(sanitizeNext(url.searchParams.get('next')) ?? '/admin', 302), secureRequest);
  }

  return applySecurityHeaders(await next(), secureRequest);
});
