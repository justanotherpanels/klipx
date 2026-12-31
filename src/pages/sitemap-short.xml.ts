import type { APIRoute } from 'astro';
import { prisma } from '../lib/prisma';
import { cachedQuery } from '../lib/catalog-cache';
import { getSiteUrl } from '../lib/seo';
import { renderUrlset, sitemapResponse, type SitemapUrlEntry } from '../lib/sitemap';

export const GET: APIRoute = async () => {
  const siteUrl = getSiteUrl();

  const xml = await cachedQuery(`sitemap:short:${siteUrl}`, 60_000, async () => {
    const dramas = await prisma.short_drama.findMany({
      orderBy: { update_at: 'desc' },
      select: {
        uuid: true,
        title: true,
        seo_title: true,
        desc: true,
        seo_desc: true,
        cover_url: true,
        update_at: true,
      },
    });

    const entries: SitemapUrlEntry[] = dramas.map((drama) => {
      const title = drama.seo_title?.trim() || drama.title;
      const description = drama.seo_desc?.trim() || drama.desc?.trim() || drama.title;
      return {
        loc: `${siteUrl}/short/play?drama=${encodeURIComponent(drama.uuid)}`,
        lastmod: drama.update_at,
        title,
        description,
        image: drama.cover_url,
        includeVideo: true,
      };
    });

    return renderUrlset(entries, siteUrl);
  });

  return sitemapResponse(xml);
};
