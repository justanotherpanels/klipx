import type { APIRoute } from 'astro';
import { getShortDramaPage } from '../../lib/catalog-data';
import { consumeRateLimitGuarded } from '../../lib/rate-limit';
import { isTransientDbError } from '../../lib/overload';
import { setPublicApiCache } from '../../lib/page-cache';
import { logAppError } from '../../lib/security-log';

function json(data: unknown, status: number, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...headers,
    },
  });
}

export const GET: APIRoute = async ({ url, clientAddress }) => {
  const rate = await consumeRateLimitGuarded('drama-list', clientAddress || 'unknown', 120, 60);
  if (!rate.allowed) {
    return json({ error: 'rate_limited' }, 429, {
      'Retry-After': String(rate.retryAfter),
      'Cache-Control': 'no-store',
    });
  }

  const tab = url.searchParams.get('tab') ?? 'new-post';
  const cat = url.searchParams.get('cat') ?? '';
  if (cat.length > 80) return json({ error: 'invalid_category' }, 400, { 'Cache-Control': 'no-store' });
  const page = Math.min(10000, Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1));
  const limit = Math.min(30, Math.max(1, Number(url.searchParams.get('limit') ?? 9) || 9));

  try {
    const { dramas, hasMore } = await getShortDramaPage(tab, cat, page, limit);
    const headers = new Headers();
    setPublicApiCache(headers, 30, 60);
    return json({ dramas, hasMore }, 200, Object.fromEntries(headers));
  } catch (error) {
    if (isTransientDbError(error)) {
      return json({ error: 'temporarily_unavailable' }, 503, {
        'Retry-After': '2',
        'Cache-Control': 'no-store',
      });
    }
    logAppError('api.short-dramas.error', error);
    return json({ error: 'server_error' }, 500, { 'Cache-Control': 'no-store' });
  }
};
