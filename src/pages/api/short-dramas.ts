import type { APIRoute } from 'astro';
import { prisma } from '../../lib/prisma';
import { consumeRateLimit } from '../../lib/rate-limit';

export const GET: APIRoute = async ({ url, clientAddress }) => {
  const rate = await consumeRateLimit('drama-list', clientAddress || 'unknown', 120, 60);
  if (!rate.allowed) return new Response(JSON.stringify({ error: rate.unavailable ? 'temporarily_unavailable' : 'rate_limited' }), { status: rate.unavailable ? 503 : 429, headers: { 'Retry-After': String(rate.retryAfter), 'Cache-Control': 'no-store' } });
  const tab = url.searchParams.get('tab') ?? 'new-post';
  const cat = url.searchParams.get('cat') ?? '';
  if (cat.length > 80) return new Response(JSON.stringify({ error: 'invalid_category' }), { status: 400 });
  const page = Math.min(10000, Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1));
  const limit = Math.min(30, Math.max(1, Number(url.searchParams.get('limit') ?? 9) || 9));
  const skip = (page - 1) * limit;

  const orderBy =
    tab === 'trending' || tab === 'hot'
      ? ({ total_view: 'desc' } as const)
      : tab === 'rekomendasi'
        ? ({ update_at: 'desc' } as const)
        : ({ create_at: 'desc' } as const);

  const items = await prisma.short_drama.findMany({
    where: cat ? { uuid_short_drama_category: cat } : undefined,
    orderBy,
    skip,
    take: limit + 1,
    include: {
      _count: { select: { episodes: true } },
    },
  });

  const hasMore = items.length > limit;
  const dramas = hasMore ? items.slice(0, limit) : items;

  return new Response(JSON.stringify({ dramas, hasMore }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
