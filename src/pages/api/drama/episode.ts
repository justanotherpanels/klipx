import type { APIRoute } from 'astro';
import { prisma } from '../../../lib/prisma';
import {
  apiJson,
  authenticateDramaApi,
  parseJsonBody,
  slugifyDramaText,
} from '../../../lib/drama-api-auth';

export async function createDramaEpisodeFromPayload(body: Record<string, unknown>): Promise<Response> {
  const uuid_short_drama =
    typeof body.uuid_short_drama === 'string'
      ? body.uuid_short_drama.trim()
      : typeof body.drama_uuid === 'string'
        ? body.drama_uuid.trim()
        : '';
  const url = typeof body.url === 'string' ? body.url.trim() : '';
  const rawType = typeof body.type === 'string' ? body.type.trim().toLowerCase() : 'mp4';
  const type = rawType === 'm3u8' ? 'm3u8' : 'mp4';
  const rawSlug = typeof body.slug === 'string' ? body.slug.trim() : '';

  if (!uuid_short_drama || !url) {
    return apiJson(
      {
        success: false,
        error: 'validation_error',
        message: 'Field "uuid_short_drama" dan "url" wajib diisi.',
      },
      400,
    );
  }

  const drama = await prisma.short_drama.findUnique({
    where: { uuid: uuid_short_drama },
    select: { uuid: true, title: true },
  });
  if (!drama) {
    return apiJson(
      {
        success: false,
        error: 'drama_not_found',
        message: `Drama dengan UUID "${uuid_short_drama}" tidak ditemukan.`,
      },
      404,
    );
  }

  let episodeNum = Number(body.episode ?? 0);
  if (!Number.isInteger(episodeNum) || episodeNum < 1) {
    const lastEp = await prisma.short_drama_episode.findFirst({
      where: { uuid_short_drama },
      orderBy: { episode: 'desc' },
      select: { episode: true },
    });
    episodeNum = (lastEp?.episode ?? 0) + 1;
  }

  const baseSlug = rawSlug ? slugifyDramaText(rawSlug) : `${uuid_short_drama.slice(0, 8)}-ep-${episodeNum}`;
  const existingSlug = await prisma.short_drama_episode.findUnique({
    where: { slug: baseSlug },
    select: { id: true },
  });
  const slug = existingSlug ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

  const created = await prisma.short_drama_episode.create({
    data: {
      uuid_short_drama,
      episode: episodeNum,
      slug,
      url,
      type,
    },
    select: {
      id: true,
      uuid_short_drama: true,
      episode: true,
      slug: true,
      url: true,
      type: true,
      create_at: true,
    },
  });

  return apiJson({ success: true, data: created }, 201);
}

export const GET: APIRoute = async ({ request, url }) => {
  const auth = await authenticateDramaApi(request);
  if (!auth.ok) return auth.response;

  const dramaUuid = url.searchParams.get('drama')?.trim() ?? url.searchParams.get('uuid_short_drama')?.trim() ?? '';
  if (!dramaUuid) {
    return apiJson(
      {
        success: false,
        error: 'validation_error',
        message: 'Sertakan query parameter ?drama=<uuid_short_drama>.',
      },
      400,
    );
  }

  try {
    const episodes = await prisma.short_drama_episode.findMany({
      where: { uuid_short_drama: dramaUuid },
      orderBy: { episode: 'asc' },
      select: {
        id: true,
        uuid_short_drama: true,
        episode: true,
        slug: true,
        url: true,
        type: true,
        create_at: true,
      },
    });
    return apiJson({ success: true, data: episodes });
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
    return await createDramaEpisodeFromPayload(parsed.body);
  } catch (err: any) {
    return apiJson({ success: false, error: 'server_error', message: err?.message ?? 'Database error.' }, 500);
  }
};
