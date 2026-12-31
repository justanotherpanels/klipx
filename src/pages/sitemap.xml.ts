import type { APIRoute } from 'astro';
import { getSiteUrl } from '../lib/seo';
import { renderSitemapIndex, sitemapResponse, type SitemapIndexEntry } from '../lib/sitemap';

export const GET: APIRoute = async () => {
  const siteUrl = getSiteUrl();
  const entries: SitemapIndexEntry[] = [
    { path: '/sitemap-pages.xml' },
    { path: '/sitemap-movie.xml' },
    { path: '/sitemap-video.xml' },
    { path: '/sitemap-tv.xml' },
    { path: '/sitemap-short.xml' },
  ];
  return sitemapResponse(renderSitemapIndex(entries, siteUrl));
};
