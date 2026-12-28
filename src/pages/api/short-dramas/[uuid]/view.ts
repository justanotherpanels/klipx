import type { APIRoute } from 'astro';
import { prisma } from '../../../../lib/prisma';
import { getLocale } from '../../../../i18n/server';
import { t } from '../../../../i18n/translate';
import { consumeRateLimit } from '../../../../lib/rate-limit';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

/** Increment short_drama.total_view by 1 (called when an episode starts playing). */
export const POST: APIRoute = async ({ params, locals, clientAddress }) => {
  const locale = getLocale({ locals });
  const rate = await consumeRateLimit('drama-view', clientAddress || 'unknown', 30, 60);
  if (!rate.allowed) return json({ error: rate.unavailable ? 'temporarily_unavailable' : 'rate_limited' }, rate.unavailable ? 503 : 429);
  const uuid = params.uuid ?? '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uuid)) {
    return json({ error: 'not_found', message: t(locale, 'api.dramaNotFound') }, 404);
  }

  try {
    const drama = await prisma.short_drama.update({
      where: { uuid },
      data: { total_view: { increment: 1 } },
      select: { uuid: true, total_view: true },
    });

    return json({ uuid: drama.uuid, total_view: drama.total_view });
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return json({ error: 'not_found', message: t(locale, 'api.dramaNotFound') }, 404);
    }
    console.error('[api/short-dramas/view]', err);
    return json({ error: 'server_error', message: t(locale, 'api.viewFailed') }, 500);
  }
};
