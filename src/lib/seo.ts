export const DEFAULT_SITE_URL = 'https://xclips-liard.vercel.app';

/** URL origin situs (tanpa trailing slash), dari `site` di astro.config atau fallback. */
export function getSiteUrl(): string {
  const configured =
    typeof import.meta.env.SITE === 'string' && import.meta.env.SITE.trim()
      ? import.meta.env.SITE.trim()
      : DEFAULT_SITE_URL;
  return configured.replace(/\/+$/, '');
}

/** Ubah URL absolut/relatif (cover, logo, image) menjadi URL absolut untuk OG/sitemap. */
export function toAbsoluteUrl(
  value: string | null | undefined,
  siteUrl: string = getSiteUrl(),
): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('//')) return `https:${trimmed}`;
    return new URL(trimmed, `${siteUrl}/`).toString();
  } catch {
    return null;
  }
}
