import type { APIRoute } from 'astro';
import { prisma } from '../../lib/prisma';
import { cachedQuery } from '../../lib/catalog-cache';
import { consumeRateLimitGuarded } from '../../lib/rate-limit';
import { isTransientDbError } from '../../lib/overload';
import { setPublicApiCache } from '../../lib/page-cache';
import { getStreamTvJsonChannels } from '../../lib/stream-tv-json';
import { logAppError } from '../../lib/security-log';

interface SearchItem {
  title: string;
  kind: 'shortDrama' | 'movie' | 'series' | 'live';
  cover: string | null;
  href: string;
}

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
  const q = (url.searchParams.get('q') ?? '').trim();
  if (q.length > 100) {
    return json({ error: 'query_too_long' }, 400, { 'Cache-Control': 'no-store' });
  }

  const rate = await consumeRateLimitGuarded('search', clientAddress || 'unknown', 60, 60);
  if (!rate.allowed) {
    return json({ error: 'rate_limited' }, 429, {
      'Retry-After': String(rate.retryAfter),
      'Cache-Control': 'no-store',
    });
  }

  if (!q) {
    const headers = new Headers();
    setPublicApiCache(headers, 60, 60);
    return json({ results: [] }, 200, Object.fromEntries(headers));
  }

  try {
    const results = await cachedQuery<SearchItem[]>(`search:${q.toLowerCase()}`, 30_000, async () => {
      const [dramas, films, channels] = await Promise.all([
        prisma.short_drama.findMany({
          where: { title: { contains: q, mode: 'insensitive' } },
          take: 6,
          select: { uuid: true, title: true, cover_url: true },
        }),
        prisma.film.findMany({
          where: { name: { contains: q, mode: 'insensitive' } },
          take: 6,
          select: { slug: true, name: true, cover: true, type: true },
        }),
        prisma.live_tv.findMany({
          where: { name: { contains: q, mode: 'insensitive' } },
          take: 6,
          select: { slug: true, name: true, cover: true },
        }),
      ]);

      const qLower = q.toLowerCase();
      const jsonChannels = getStreamTvJsonChannels()
        .filter(
          (ch) =>
            ch.name.toLowerCase().includes(qLower) ||
            ch.category_tv.name.toLowerCase().includes(qLower) ||
            ch.country.name.toLowerCase().includes(qLower),
        )
        .slice(0, 6);

      return [
        ...dramas.map((drama) => ({
          title: drama.title,
          kind: 'shortDrama' as const,
          cover: drama.cover_url,
          href: `/short/play?drama=${drama.uuid}`,
        })),
        ...films.map((film) => ({
          title: film.name,
          kind: film.type === 'Series' ? ('series' as const) : ('movie' as const),
          cover: film.cover,
          href: film.type === 'Series' ? `/series/play?slug=${film.slug}` : `/movie/play?slug=${film.slug}`,
        })),
        ...channels.map((channel) => ({
          title: channel.name,
          kind: 'live' as const,
          cover: channel.cover,
          href: `/tv/play?slug=${channel.slug}`,
        })),
        ...jsonChannels.map((channel) => ({
          title: channel.name,
          kind: 'live' as const,
          cover: channel.cover,
          href: `/tv/play?slug=${channel.slug}`,
        })),
      ];
    });

    const headers = new Headers();
    setPublicApiCache(headers, 30, 60);
    return json({ results }, 200, Object.fromEntries(headers));
  } catch (error) {
    if (isTransientDbError(error)) {
      return json({ error: 'temporarily_unavailable' }, 503, {
        'Retry-After': '2',
        'Cache-Control': 'no-store',
      });
    }
    logAppError('api.search.error', error);
    return json({ error: 'server_error' }, 500, { 'Cache-Control': 'no-store' });
  }
};
