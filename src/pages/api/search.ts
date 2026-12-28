import type { APIRoute } from 'astro';
import { prisma } from '../../lib/prisma';
import { getLocale } from '../../i18n/server';
import { t } from '../../i18n/translate';
import { consumeRateLimit } from '../../lib/rate-limit';

export const GET: APIRoute = async ({ url, locals, clientAddress }) => {
  const locale = getLocale({ locals });
  const q = (url.searchParams.get('q') ?? '').trim();
  if (q.length > 100) return new Response(JSON.stringify({ error: 'query_too_long' }), { status: 400 });
  const rate = await consumeRateLimit('search', clientAddress || 'unknown', 60, 60);
  if (!rate.allowed) return new Response(JSON.stringify({ error: rate.unavailable ? 'temporarily_unavailable' : 'rate_limited' }), { status: rate.unavailable ? 503 : 429, headers: { 'Retry-After': String(rate.retryAfter), 'Cache-Control': 'no-store' } });
  if (!q) {
    return new Response(JSON.stringify({ results: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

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

  const results = [
    ...dramas.map((d) => ({
      title: d.title,
      category: t(locale, 'media.shortDrama'),
      cover: d.cover_url,
      href: `/short/play?drama=${d.uuid}`,
    })),
    ...films.map((f) => ({
      title: f.name,
      category: f.type === 'Series' ? t(locale, 'media.series') : t(locale, 'media.movie'),
      cover: f.cover,
      href: f.type === 'Series' ? `/series/play?slug=${f.slug}` : `/movie/play?slug=${f.slug}`,
    })),
    ...channels.map((c) => ({
      title: c.name,
      category: t(locale, 'kind.live'),
      cover: c.cover,
      href: `/tv/play?slug=${c.slug}`,
    })),
  ];

  return new Response(JSON.stringify({ results }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
