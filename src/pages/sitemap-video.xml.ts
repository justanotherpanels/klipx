import type { APIRoute } from 'astro';
import { prisma } from '../lib/prisma';
import { cachedQuery } from '../lib/catalog-cache';
import { getSiteUrl } from '../lib/seo';
import { renderUrlset, sitemapResponse, type SitemapUrlEntry } from '../lib/sitemap';

export const GET: APIRoute = async () => {
  const siteUrl = getSiteUrl();

  const xml = await cachedQuery(`sitemap:video:${siteUrl}`, 60_000, async () => {
    const videos = await prisma.video.findMany({
      orderBy: { update_at: 'desc' },
      select: {
        slug: true,
        name: true,
        cover: true,
        update_at: true,
      },
    });

    const entries: SitemapUrlEntry[] = videos.map((video) => ({
      loc: `${siteUrl}/video/play?slug=${encodeURIComponent(video.slug)}`,
      lastmod: video.update_at,
      title: video.name,
      description: video.name,
      image: video.cover,
      includeVideo: true,
    }));

    return renderUrlset(entries, siteUrl);
  });

  return sitemapResponse(xml);
};
