import type { APIRoute } from 'astro';
import { prisma } from '../../../../lib/prisma';
import { getLocale } from '../../../../i18n/server';
import { t } from '../../../../i18n/translate';
import { consumeRateLimitGuarded } from '../../../../lib/rate-limit';
import { isTransientDbError } from '../../../../lib/overload';
import { logAppError } from '../../../../lib/security-log';

function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

/**
 * Save / unsave a drama for the signed-in user.
 * Body (optional): JSON `{ "saved": true | false }` or form `saved=1|0`.
 * When `saved` is omitted, the state is toggled.
 * Without a login session -> 401.
 */
export const POST: APIRoute = async ({ params, locals, request }) => {
  const locale = getLocale({ locals });
  const user = locals.user;
  if (!user) {
    return json(
      { error: 'login_required', message: t(locale, 'api.saveLoginRequired') },
      401,
    );
  }
  const rate = await consumeRateLimitGuarded('drama-save', user.uuid, 60, 60);
  if (!rate.allowed) {
    return json({ error: 'rate_limited' }, 429, { 'Retry-After': String(rate.retryAfter) });
  }

  const uuid = params.uuid ?? '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uuid)) {
    return json({ error: 'not_found', message: t(locale, 'api.dramaNotFound') }, 404);
  }

  let desired: boolean | null = null;
  try {
    const contentLength = Number(request.headers.get('content-length') ?? 0);
    if (contentLength > 2048) return json({ error: 'payload_too_large' }, 413);
    const contentType = request.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const body: any = await request.json();
      const raw = body?.saved;
      if (typeof raw === 'boolean') desired = raw;
      else if (raw === 1 || raw === '1' || raw === 'true') desired = true;
      else if (raw === 0 || raw === '0' || raw === 'false') desired = false;
    } else {
      const form = await request.formData();
      const raw = form.get('saved');
      if (raw !== null) desired = raw === '1' || raw === 'true';
    }
  } catch {
    // Empty or non-JSON/form body -> treat as toggle.
  }

  try {
    const drama = await prisma.short_drama.findUnique({
      where: { uuid },
      select: { uuid: true },
    });
    if (!drama) return json({ error: 'not_found', message: t(locale, 'api.dramaNotFound') }, 404);

    const key = { user_uuid: user.uuid, uuid_short_drama: uuid };
    const existing = await prisma.short_drama_save.findUnique({
      where: { user_uuid_uuid_short_drama: key },
      select: { id: true },
    });

    const shouldSave = desired === null ? !existing : desired;

    if (shouldSave) {
      if (!existing) {
        try {
          await prisma.short_drama_save.create({ data: key });
        } catch (err: any) {
          if (err?.code !== 'P2002') throw err;
        }
      }
    } else if (existing) {
      await prisma.short_drama_save.deleteMany({ where: key });
    }

    const total_saved = await prisma.short_drama_save.count({
      where: { uuid_short_drama: uuid },
    });

    return json({ uuid, saved: shouldSave, total_saved });
  } catch (err) {
    if (isTransientDbError(err)) {
      return json({ error: 'temporarily_unavailable', message: t(locale, 'api.saveFailed') }, 503, {
        'Retry-After': '2',
      });
    }
    logAppError('api.short-drama.save.error', err);
    return json({ error: 'server_error', message: t(locale, 'api.saveFailed') }, 500);
  }
};
