import type { APIRoute } from 'astro';
import { getSiteUrl } from '../lib/seo';
import { renderUrlset, sitemapResponse } from '../lib/sitemap';

const STATIC_PATHS = ['/', '/movie', '/video', '/tv', '/short', '/music'];

export const GET: APIRoute = async () => {
  const siteUrl = getSiteUrl();
  const xml = renderUrlset(
    STATIC_PATHS.map((path) => ({ loc: `${siteUrl}${path}` })),
    siteUrl,
  );
  return sitemapResponse(xml);
};
