import type { APIRoute } from 'astro';
import { prisma } from '../lib/prisma';
import { cachedQuery } from '../lib/catalog-cache';
import { getSiteUrl } from '../lib/seo';
import { renderUrlset, sitemapResponse, type SitemapUrlEntry } from '../lib/sitemap';

export const GET: APIRoute = async () => {
  const siteUrl = getSiteUrl();

  const xml = await cachedQuery(`sitemap:movie:${siteUrl}`, 60_000, async () => {
    const films = await prisma.film.findMany({
      orderBy: { update_at: 'desc' },
      select: {
        slug: true,
        name: true,
        desc: true,
        cover: true,
        type: true,
        update_at: true,
      },
    });

    const entries: SitemapUrlEntry[] = films.map((film) => {
      const section = film.type === 'Series' ? 'series' : 'movie';
      return {
        loc: `${siteUrl}/${section}/play?slug=${encodeURIComponent(film.slug)}`,
        lastmod: film.update_at,
        title: film.name,
        description: film.desc?.trim() || film.name,
        image: film.cover,
        includeVideo: true,
      };
    });

    return renderUrlset(entries, siteUrl);
  });

  return sitemapResponse(xml);
};
