/**
 * Browser-side cache headers for catalog pages.
 *
 * Locale comes from the `klipx_lang` cookie, so shared/CDN caching of the
 * server-rendered HTML could leak one language to another user. Keeping the
 * response `private` with `Vary: Cookie` lets each browser reuse its own copy
 * (keyed by cookies) without any shared cache storing localized HTML.
 */
export function setPageCache(headers: Headers, maxAgeSeconds = 30): void {
  headers.set(
    'Cache-Control',
    `private, max-age=${maxAgeSeconds}, stale-while-revalidate=60`,
  );
  headers.append('Vary', 'Cookie');
}

/**
 * Shared CDN cache headers for locale-neutral public API responses (JSON).
 * Vercel's edge network uses `Vercel-CDN-Cache-Control` first, so bursts of
 * identical requests are served from the edge without invoking the function
 * or touching PostgreSQL. Browsers always revalidate to keep data fresh.
 */
export function setPublicApiCache(
  headers: Headers,
  maxAgeSeconds = 30,
  staleWhileRevalidateSeconds = 60,
): void {
  const cdn = `public, max-age=${maxAgeSeconds}, stale-while-revalidate=${staleWhileRevalidateSeconds}`;
  headers.set('Cache-Control', `public, max-age=0, s-maxage=${maxAgeSeconds}, stale-while-revalidate=${staleWhileRevalidateSeconds}`);
  headers.set('CDN-Cache-Control', cdn);
  headers.set('Vercel-CDN-Cache-Control', cdn);
}
