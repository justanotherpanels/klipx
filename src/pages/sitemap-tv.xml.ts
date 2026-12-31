import type { APIRoute } from 'astro';
import { prisma } from '../lib/prisma';
import { cachedQuery } from '../lib/catalog-cache';
import { getStreamTvJsonChannels } from '../lib/stream-tv-json';
import { getSiteUrl } from '../lib/seo';
import { renderUrlset, sitemapResponse, type SitemapUrlEntry } from '../lib/sitemap';

export const GET: APIRoute = async () => {
  const siteUrl = getSiteUrl();

  const xml = await cachedQuery(`sitemap:tv:${siteUrl}`, 60_000, async () => {
    const dbChannels = await prisma.live_tv.findMany({
      orderBy: { update_at: 'desc' },
      select: {
        slug: true,
        name: true,
        cover: true,
        update_at: true,
      },
    });

    const seen = new Set<string>();
    const entries: SitemapUrlEntry[] = [];

    for (const channel of dbChannels) {
      if (seen.has(channel.slug)) continue;
      seen.add(channel.slug);
      entries.push({
        loc: `${siteUrl}/tv/play?slug=${encodeURIComponent(channel.slug)}`,
        lastmod: channel.update_at,
        image: channel.cover,
      });
    }

    // Kanal dari berkas JSON tidak punya timestamp; sitemap tetap memuat loc + logo.
    // Ekstensi video sengaja tidak dipakai di sini karena 12rb+ kanal akan
    // melewati batas ukuran respons serverless.
    for (const channel of getStreamTvJsonChannels()) {
      if (seen.has(channel.slug)) continue;
      seen.add(channel.slug);
      entries.push({
        loc: `${siteUrl}/tv/play?slug=${encodeURIComponent(channel.slug)}`,
        image: channel.cover,
      });
    }

    return renderUrlset(entries, siteUrl);
  });

  return sitemapResponse(xml);
};
