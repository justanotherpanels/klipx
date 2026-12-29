import { prisma } from './prisma';
import { cachedQuery } from './catalog-cache';
import { getStreamTvJsonChannels } from './stream-tv-json';

const CATALOG_TTL_MS = 30_000;

export const SHORT_TABS = ['new-post', 'trending', 'rekomendasi', 'hot'] as const;
export type ShortTab = (typeof SHORT_TABS)[number];

export function normalizeShortTab(value: string | null | undefined): ShortTab {
  return SHORT_TABS.includes(value as ShortTab) ? (value as ShortTab) : 'new-post';
}

export function normalizeShortCategory(value: string | null | undefined): string {
  const category = value?.trim() ?? '';
  return category.length <= 80 ? category : '';
}

export interface HomeFilm {
  slug: string;
  name: string;
  type: string;
  cover: string | null;
  desc: string | null;
  genre: { name: string };
}

export interface HomeShort {
  uuid: string;
  title: string;
  cover_url: string | null;
  _count: { episodes: number };
}

export interface HomeChannel {
  slug: string;
  name: string;
  cover: string | null;
  category_tv: { name: string };
}

export interface HomeData {
  heroFilms: HomeFilm[];
  latestFilms: HomeFilm[];
  latestShorts: HomeShort[];
  channels: HomeChannel[];
  featureChannel: HomeChannel | null;
}

export interface TvCategory {
  name: string;
}

export interface TvChannel {
  slug: string;
  name: string;
  cover: string | null;
  category_tv: { name: string };
  country: { name: string };
}

export interface TvData {
  categories: TvCategory[];
  channels: TvChannel[];
}

export interface MovieCard {
  slug: string;
  name: string;
  type: string;
  cover: string | null;
  genre: { name: string };
  genres: { name: string }[];
  country: { name: string };
}

export interface ShortCategory {
  uuid: string;
  name: string;
}

export interface ShortDramaCard {
  uuid: string;
  title: string;
  cover_url: string | null;
  _count: { episodes: number };
}

export interface ShortPageData {
  activeTab: ShortTab;
  activeCat: string;
  menuCategories: ShortCategory[];
  dramas: ShortDramaCard[];
  hasMore: boolean;
}

export interface ShortDramaPage {
  dramas: ShortDramaCard[];
  hasMore: boolean;
}

function shortOrderBy(tab: ShortTab) {
  if (tab === 'trending' || tab === 'hot') return { total_view: 'desc' } as const;
  if (tab === 'rekomendasi') return { update_at: 'desc' } as const;
  return { create_at: 'desc' } as const;
}

const shortDramaSelect = {
  uuid: true,
  title: true,
  cover_url: true,
  _count: { select: { episodes: true } },
} as const;

export async function getHomeData(): Promise<HomeData> {
  const [films, latestShorts, channels] = await Promise.all([
    cachedQuery('home:films', CATALOG_TTL_MS, () =>
      prisma.film.findMany({
        orderBy: { create_at: 'desc' },
        take: 8,
        select: {
          slug: true,
          name: true,
          type: true,
          cover: true,
          desc: true,
          genre: { select: { name: true } },
        },
      }),
    ),
    cachedQuery('home:shorts', CATALOG_TTL_MS, () =>
      prisma.short_drama.findMany({
        orderBy: { create_at: 'desc' },
        take: 6,
        select: shortDramaSelect,
      }),
    ),
    cachedQuery('home:channels', CATALOG_TTL_MS, () =>
      prisma.live_tv.findMany({
        orderBy: { id: 'desc' },
        take: 4,
        select: {
          slug: true,
          name: true,
          cover: true,
          category_tv: { select: { name: true } },
        },
      }),
    ),
  ]);

  const jsonChannels = getStreamTvJsonChannels()
    .slice(0, 4)
    .map(({ slug, name, cover, category_tv }) => ({
      slug,
      name,
      cover,
      category_tv,
    }));

  const mergedChannels = [...channels, ...jsonChannels].slice(0, 4);

  return {
    heroFilms: films,
    latestFilms: films.slice(0, 6),
    latestShorts,
    channels: mergedChannels,
    featureChannel: mergedChannels[0] ?? null,
  };
}

export async function getTvData(): Promise<TvData> {
  const [categories, channels] = await Promise.all([
    cachedQuery('tv:categories', CATALOG_TTL_MS, () =>
      prisma.category_tv.findMany({
        orderBy: { name: 'asc' },
        select: { name: true },
      }),
    ),
    cachedQuery('tv:channels', CATALOG_TTL_MS, () =>
      prisma.live_tv.findMany({
        orderBy: { id: 'desc' },
        select: {
          slug: true,
          name: true,
          cover: true,
          category_tv: { select: { name: true } },
          country: { select: { name: true } },
        },
      }),
    ),
  ]);

  const jsonChannels = getStreamTvJsonChannels();
  const categorySet = new Set(categories.map((c) => c.name));
  for (const ch of jsonChannels) {
    if (ch.category_tv?.name) categorySet.add(ch.category_tv.name);
  }
  const mergedCategories = Array.from(categorySet)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ name }));

  const mergedChannels = [
    ...channels,
    ...jsonChannels.map(({ slug, name, cover, category_tv, country }) => ({
      slug,
      name,
      cover,
      category_tv,
      country,
    })),
  ];

  return { categories: mergedCategories, channels: mergedChannels };
}

export async function getMovieData(): Promise<MovieCard[]> {
  return cachedQuery('movies:list', CATALOG_TTL_MS, () =>
    prisma.film.findMany({
      orderBy: { create_at: 'desc' },
      select: {
        slug: true,
        name: true,
        type: true,
        cover: true,
        genre: { select: { name: true } },
        genres: { select: { name: true } },
        country: { select: { name: true } },
      },
    }),
  );
}

export async function getShortMenuCategories(): Promise<ShortCategory[]> {
  return cachedQuery('short:menu-categories', CATALOG_TTL_MS, () =>
    prisma.short_drama_category.findMany({
      where: { is_menu: 1 },
      orderBy: { name: 'asc' },
      select: { uuid: true, name: true },
    }),
  );
}

export async function getShortPageData(
  tabInput: string | null | undefined,
  catInput: string | null | undefined,
): Promise<ShortPageData> {
  const activeTab = normalizeShortTab(tabInput);
  const activeCat = normalizeShortCategory(catInput);

  const [menuCategories, items] = await Promise.all([
    getShortMenuCategories(),
    cachedQuery(`short:list:${activeTab}:${activeCat}`, CATALOG_TTL_MS, () =>
      prisma.short_drama.findMany({
        where: activeCat ? { uuid_short_drama_category: activeCat } : undefined,
        orderBy: shortOrderBy(activeTab),
        take: 10,
        select: shortDramaSelect,
      }),
    ),
  ]);

  const hasMore = items.length > 9;
  return {
    activeTab,
    activeCat,
    menuCategories,
    dramas: hasMore ? items.slice(0, 9) : items,
    hasMore,
  };
}

export async function getShortDramaPage(
  tabInput: string | null | undefined,
  catInput: string | null | undefined,
  page: number,
  limit: number,
): Promise<ShortDramaPage> {
  const activeTab = normalizeShortTab(tabInput);
  const activeCat = normalizeShortCategory(catInput);
  const skip = (page - 1) * limit;

  const items = await cachedQuery(
    `short:api:${activeTab}:${activeCat}:${page}:${limit}`,
    CATALOG_TTL_MS,
    () =>
      prisma.short_drama.findMany({
        where: activeCat ? { uuid_short_drama_category: activeCat } : undefined,
        orderBy: shortOrderBy(activeTab),
        skip,
        take: limit + 1,
        select: shortDramaSelect,
      }),
  );

  const hasMore = items.length > limit;
  return {
    dramas: hasMore ? items.slice(0, limit) : items,
    hasMore,
  };
}
