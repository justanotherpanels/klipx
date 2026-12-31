import { setPublicApiCache } from './page-cache';
import { getSiteUrl, toAbsoluteUrl } from './seo';

export interface SitemapUrlEntry {
  loc: string;
  lastmod?: Date | string | null;
  title?: string | null;
  description?: string | null;
  image?: string | null;
  /** Sertakan ekstensi video sitemap (butuh thumbnail dari cover/image). */
  includeVideo?: boolean;
}

export interface SitemapIndexEntry {
  path: string;
  lastmod?: Date | string | null;
}

function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function xmlText(value: string): string {
  return escapeXml(value.replace(/\s+/g, ' ').trim());
}

function formatLastmod(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function renderUrlEntry(entry: SitemapUrlEntry, siteUrl: string): string {
  const loc = escapeXml(entry.loc);
  const image = toAbsoluteUrl(entry.image, siteUrl);
  const lastmod = formatLastmod(entry.lastmod);

  const lines = ['  <url>', `    <loc>${loc}</loc>`];
  if (lastmod) lines.push(`    <lastmod>${lastmod}</lastmod>`);

  if (image) {
    lines.push(
      '    <image:image>',
      `      <image:loc>${escapeXml(image)}</image:loc>`,
      '    </image:image>',
    );
  }

  if (image && entry.includeVideo) {
    const title = xmlText(entry.title || entry.description || '');
    const description = xmlText(entry.description || entry.title || '');
    if (title && description) {
      lines.push(
        '    <video:video>',
        `      <video:thumbnail_loc>${escapeXml(image)}</video:thumbnail_loc>`,
        `      <video:title>${title}</video:title>`,
        `      <video:description>${description}</video:description>`,
        `      <video:player_loc>${loc}</video:player_loc>`,
        '    </video:video>',
      );
    }
  }

  lines.push('  </url>');
  return lines.join('\n');
}

export function renderUrlset(entries: SitemapUrlEntry[], siteUrl: string = getSiteUrl()): string {
  const body = entries.map((entry) => renderUrlEntry(entry, siteUrl)).join('\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"',
    '        xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">',
    body,
    '</urlset>',
    '',
  ].join('\n');
}

export function renderSitemapIndex(
  entries: SitemapIndexEntry[],
  siteUrl: string = getSiteUrl(),
): string {
  const body = entries
    .map((entry) => {
      const loc = escapeXml(new URL(entry.path, `${siteUrl}/`).toString());
      const lastmod = formatLastmod(entry.lastmod);
      return [
        '  <sitemap>',
        `    <loc>${loc}</loc>`,
        ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
        '  </sitemap>',
      ].join('\n');
    })
    .join('\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    body,
    '</sitemapindex>',
    '',
  ].join('\n');
}

export function sitemapResponse(xml: string, maxAgeSeconds = 300): Response {
  const headers = new Headers({
    'Content-Type': 'application/xml; charset=utf-8',
  });
  setPublicApiCache(headers, maxAgeSeconds, maxAgeSeconds * 2);
  return new Response(xml, { status: 200, headers });
}
