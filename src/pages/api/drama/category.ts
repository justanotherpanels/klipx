import type { APIRoute } from 'astro';
import { prisma } from '../../../lib/prisma';
import {
  apiJson,
  authenticateDramaApi,
  parseJsonBody,
  slugifyDramaText,
} from '../../../lib/drama-api-auth';

export async function createDramaCategoryFromPayload(body: Record<string, unknown>): Promise<Response> {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const rawSlug = typeof body.slug === 'string' ? body.slug.trim() : '';
  const slug = rawSlug ? slugifyDramaText(rawSlug) : slugifyDramaText(name);
  const is_menu = body.is_menu === 1 || body.is_menu === '1' || body.is_menu === true ? 1 : 0;

  if (!name || !slug) {
    return apiJson(
      {
        success: false,
        error: 'validation_error',
        message: 'Field "name" wajib diisi.',
      },
      400,
    );
  }

  const existing = await prisma.short_drama_category.findUnique({
    where: { slug },
    select: { id: true, uuid: true, name: true, slug: true, is_menu: true },
  });
  if (existing) {
    return apiJson(
      {
        success: false,
        error: 'duplicate_slug',
        message: `Kategori dengan slug "${slug}" sudah ada.`,
        data: existing,
      },
      409,
    );
  }

  const category = await prisma.short_drama_category.create({
    data: { name, slug, is_menu },
    select: {
      id: true,
      uuid: true,
      name: true,
      slug: true,
      is_menu: true,
      create_at: true,
    },
  });

  return apiJson({ success: true, data: category }, 201);
}

export async function listDramaCategoriesFromUrl(url: URL): Promise<Response> {
  const q = url.searchParams.get('q')?.trim() ?? '';
  const isMenuParam = url.searchParams.get('is_menu')?.trim();

  const where: {
    OR?: Array<{ name?: { contains: string; mode: 'insensitive' }; slug?: { contains: string; mode: 'insensitive' } }>;
    is_menu?: number;
  } = {};

  if (q) {
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { slug: { contains: q, mode: 'insensitive' } },
    ];
  }
  if (isMenuParam === '0' || isMenuParam === '1') {
    where.is_menu = Number(isMenuParam);
  }

  const categories = await prisma.short_drama_category.findMany({
    where,
    orderBy: { name: 'asc' },
    select: {
      id: true,
      uuid: true,
      name: true,
      slug: true,
      is_menu: true,
      create_at: true,
      _count: {
        select: {
          dramas: true,
          category_links: true,
        },
      },
    },
  });

  const data = categories.map((c) => ({
    id: c.id,
    uuid: c.uuid,
    name: c.name,
    slug: c.slug,
    is_menu: c.is_menu,
    drama_count: Math.max(c._count.dramas, c._count.category_links),
    create_at: c.create_at,
  }));

  return apiJson({ success: true, total: data.length, data });
}

export const GET: APIRoute = async ({ request, url }) => {
  const auth = await authenticateDramaApi(request);
  if (!auth.ok) return auth.response;

  try {
    return await listDramaCategoriesFromUrl(url);
  } catch (err: any) {
    return apiJson({ success: false, error: 'server_error', message: err?.message ?? 'Database error.' }, 500);
  }
};

export const POST: APIRoute = async ({ request }) => {
  const auth = await authenticateDramaApi(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  try {
    return await createDramaCategoryFromPayload(parsed.body);
  } catch (err: any) {
    return apiJson({ success: false, error: 'server_error', message: err?.message ?? 'Database error.' }, 500);
  }
};
