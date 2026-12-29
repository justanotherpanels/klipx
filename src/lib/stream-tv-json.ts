interface RawStreamTvItem {
  name?: string;
  url?: string;
  tvg_id?: string;
  logo?: string;
  country?: string;
  categories?: string[];
}

export interface JsonTvChannel {
  slug: string;
  name: string;
  cover: string | null;
  url_stream: string;
  category_tv: { name: string };
  country: { name: string };
}

const jsonModules = import.meta.glob<{ default?: RawStreamTvItem[] } | RawStreamTvItem[]>(
  '../data/stream-tv/*.json',
  { eager: true },
);

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

let cachedJsonChannels: JsonTvChannel[] | null = null;

export function getStreamTvJsonChannels(): JsonTvChannel[] {
  if (cachedJsonChannels) return cachedJsonChannels;

  const result: JsonTvChannel[] = [];
  const seenSlugs = new Set<string>();

  for (const [filePath, mod] of Object.entries(jsonModules)) {
    const items = Array.isArray(mod) ? mod : Array.isArray(mod?.default) ? mod.default : [];
    const fileCode = filePath.split('/').pop()?.replace(/\.json$/i, '') ?? 'tv';

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const name = typeof item?.name === 'string' ? item.name.trim() : '';
      const url = typeof item?.url === 'string' ? item.url.trim() : '';
      if (!name || !url) continue;

      const baseSlug = toSlug(`${fileCode}-${name}`) || `${fileCode}-${i}`;
      let slug = `json-${baseSlug}`;
      if (seenSlugs.has(slug)) {
        slug = `json-${baseSlug}-${i}`;
      }
      seenSlugs.add(slug);

      const categoryName =
        Array.isArray(item.categories) && typeof item.categories[0] === 'string' && item.categories[0].trim()
          ? item.categories[0].trim()
          : 'General';
      const countryName =
        typeof item.country === 'string' && item.country.trim()
          ? item.country.trim().toUpperCase()
          : fileCode.toUpperCase();

      result.push({
        slug,
        name,
        cover: typeof item.logo === 'string' && item.logo.trim() ? item.logo.trim() : null,
        url_stream: url,
        category_tv: { name: categoryName },
        country: { name: countryName },
      });
    }
  }

  cachedJsonChannels = result;
  return result;
}
