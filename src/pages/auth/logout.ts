import type { APIRoute } from 'astro';
import { SESSION_COOKIE, clearSessionCookie, destroySession, isSecureRequest } from '../../lib/auth';
import { getLocale } from '../../i18n/server';
import { t } from '../../i18n/translate';

export const POST: APIRoute = async ({ cookies, request, url, redirect }) => {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (token) await destroySession(token);

  clearSessionCookie(cookies, isSecureRequest(url, request));
  return redirect('/auth/login?loggedout=1', 303);
};

export const ALL: APIRoute = ({ locals }) => {
  const locale = getLocale({ locals });
  return new Response(t(locale, 'auth.logout.methodNotAllowed'), {
    status: 405,
    headers: {
      Allow: 'POST',
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
};
