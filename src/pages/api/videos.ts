import type { APIRoute } from 'astro';
import { prisma } from '../../lib/prisma';

export const GET: APIRoute = async ({ url }) => {
  const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') ?? 20) || 20));
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.video.findMany({
      orderBy: { id: 'desc' },
      skip,
      take: limit,
      select: {
        id: true,
        name: true,
        slug: true,
        cover: true,
        type: true,
        url_stream: true,
        create_at: true,
      },
    }),
    prisma.video.count(),
  ]);

  return new Response(
    JSON.stringify({
      items,
      page,
      limit,
      total,
      hasMore: skip + items.length < total,
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }
  );
};
