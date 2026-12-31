import type { APIRoute } from 'astro';
import { prisma } from '../../../lib/prisma';
import { apiJson, authenticateDramaApi, parseJsonBody } from '../../../lib/drama-api-auth';
import { createDramaCategoryFromPayload, listDramaCategoriesFromUrl } from './category';
import { createDramaEpisodeFromPayload } from './episode';

async function createDramaFromPayload(body: Record<string, unknown>): Promise<Response> {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) {
    return apiJson(
      {
        success: false,
        error: 'validation_error',
        message: 'Field "title" wajib diisi.',
      },
      400,
    );
  }

  const rawUuids: string[] = [];
  if (Array.isArray(body.category_uuids)) {
    for (const v of body.category_uuids) {
      if (typeof v === 'string' && v.trim()) rawUuids.push(v.trim());
    }
  }
  if (typeof body.uuid_short_drama_category === 'string' && body.uuid_short_drama_category.trim()) {
    rawUuids.push(body.uuid_short_drama_category.trim());
  }

  if (Array.isArray(body.category_slugs) && body.category_slugs.length > 0) {
    const slugs = body.category_slugs
      .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
      .map((s) => s.trim().toLowerCase());
    if (slugs.length > 0) {
      const matchedCats = await prisma.short_drama_category.findMany({
        where: { slug: { in: slugs } },
        select: { uuid: true },
      });
      for (const c of matchedCats) rawUuids.push(c.uuid);
    }
  }

  let validCategoryUuids: string[] = [];
  if (rawUuids.length > 0) {
    const uniqueUuids = Array.from(new Set(rawUuids));
    const existingCats = await prisma.short_drama_category.findMany({
      where: { uuid: { in: uniqueUuids } },
      select: { uuid: true },
    });
    const existingSet = new Set(existingCats.map((c) => c.uuid));
    validCategoryUuids = uniqueUuids.filter((u) => existingSet.has(u));
  }

  const uuid_short_drama_category = validCategoryUuids[0] ?? null;
  const seo_title =
    typeof body.seo_title === 'string' && body.seo_title.trim() ? body.seo_title.trim() : title;
  const desc = typeof body.desc === 'string' && body.desc.trim() ? body.desc.trim() : null;
  const seo_desc =
    typeof body.seo_desc === 'string' && body.seo_desc.trim() ? body.seo_desc.trim() : desc;
  const cover_url =
    typeof body.cover_url === 'string' && body.cover_url.trim() ? body.cover_url.trim() : null;
  const total_view = Math.max(0, Math.floor(Number(body.total_view ?? 0) || 0));

  const drama = await prisma.short_drama.create({
    data: {
      title,
      uuid_short_drama_category,
      seo_title,
      desc,
      seo_desc,
      cover_url,
      total_view,
      ...(validCategoryUuids.length > 0
        ? {
            category_links: {
              create: validCategoryUuids.map((uuid) => ({ uuid_short_drama_category: uuid })),
            },
          }
        : {}),
    },
    select: {
      id: true,
      uuid: true,
      title: true,
      seo_title: true,
      desc: true,
      seo_desc: true,
      cover_url: true,
      total_view: true,
      uuid_short_drama_category: true,
      create_at: true,
      category_links: {
        select: {
          category: { select: { uuid: true, name: true, slug: true } },
        },
      },
    },
  });

  return apiJson(
    {
      success: true,
      data: {
        ...drama,
        categories: drama.category_links.map((l) => l.category),
      },
    },
    201,
  );
}

export const GET: APIRoute = async ({ request, url }) => {
  const auth = await authenticateDramaApi(request);
  if (!auth.ok) return auth.response;

  const action = (url.searchParams.get('action') ?? url.searchParams.get('resource') ?? '').trim().toLowerCase();
  if (action === 'category' || action === 'categories') {
    try {
      return await listDramaCategoriesFromUrl(url);
    } catch (err: any) {
      return apiJson({ success: false, error: 'server_error', message: err?.message ?? 'Database error.' }, 500);
    }
  }

  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') ?? 20) || 20));

  try {
    const dramas = await prisma.short_drama.findMany({
      orderBy: { id: 'desc' },
      take: limit,
      select: {
        id: true,
        uuid: true,
        title: true,
        seo_title: true,
        desc: true,
        cover_url: true,
        total_view: true,
        uuid_short_drama_category: true,
        create_at: true,
        _count: { select: { episodes: true } },
        category_links: {
          select: {
            category: { select: { uuid: true, name: true, slug: true } },
          },
        },
      },
    });

    return apiJson({
      success: true,
      data: dramas.map((d) => ({
        id: d.id,
        uuid: d.uuid,
        title: d.title,
        seo_title: d.seo_title,
        desc: d.desc,
        cover_url: d.cover_url,
        total_view: d.total_view,
        episode_count: d._count.episodes,
        categories: d.category_links.map((l) => l.category),
        create_at: d.create_at,
      })),
    });
  } catch (err: any) {
    return apiJson({ success: false, error: 'server_error', message: err?.message ?? 'Database error.' }, 500);
  }
};

export const POST: APIRoute = async ({ request }) => {
  const auth = await authenticateDramaApi(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const action =
    typeof parsed.body.action === 'string'
      ? parsed.body.action.trim().toLowerCase()
      : typeof parsed.body.resource === 'string'
        ? parsed.body.resource.trim().toLowerCase()
        : 'drama';

  try {
    if (action === 'category' || action === 'create_category') {
      return await createDramaCategoryFromPayload(parsed.body);
    }
    if (action === 'episode' || action === 'create_episode') {
      return await createDramaEpisodeFromPayload(parsed.body);
    }
    return await createDramaFromPayload(parsed.body);
  } catch (err: any) {
    return apiJson({ success: false, error: 'server_error', message: err?.message ?? 'Database error.' }, 500);
  }
};
