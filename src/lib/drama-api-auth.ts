import { createHash, randomBytes } from 'node:crypto';
import { prisma } from './prisma';

export function generateDramaApiKey(): string {
  return `kx_drama_${randomBytes(24).toString('hex')}`;
}

export function hashDramaApiKey(rawKey: string): string {
  return createHash('sha256').update(rawKey.trim()).digest('hex');
}

export function slugifyDramaText(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function apiJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function extractDramaApiKey(request: Request): string {
  const headerKey = request.headers.get('x-api-key')?.trim();
  if (headerKey) return headerKey;

  const authHeader = request.headers.get('authorization')?.trim() ?? '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

export async function authenticateDramaApi(
  request: Request,
): Promise<{ ok: true; keyId: number } | { ok: false; response: Response }> {
  const rawKey = extractDramaApiKey(request);
  if (!rawKey) {
    return {
      ok: false,
      response: apiJson(
        {
          success: false,
          error: 'missing_api_key',
          message: 'Sertakan API key pada header x-api-key atau Authorization: Bearer <API_KEY>.',
        },
        401,
      ),
    };
  }

  const keyHash = hashDramaApiKey(rawKey);
  const record = await prisma.drama_api_key.findUnique({
    where: { key_hash: keyHash },
    select: { id: true, is_active: true },
  });

  if (!record || !record.is_active) {
    return {
      ok: false,
      response: apiJson(
        {
          success: false,
          error: 'invalid_api_key',
          message: 'API key tidak valid atau sudah dinonaktifkan.',
        },
        401,
      ),
    };
  }

  await prisma.drama_api_key
    .update({
      where: { id: record.id },
      data: { last_used_at: new Date() },
    })
    .catch(() => {});

  return { ok: true, keyId: record.id };
}

export async function parseJsonBody(
  request: Request,
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; response: Response }> {
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        response: apiJson(
          {
            success: false,
            error: 'invalid_json',
            message: 'Request body harus berupa JSON object.',
          },
          400,
        ),
      };
    }
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      response: apiJson(
        {
          success: false,
          error: 'invalid_json',
          message: 'Format JSON pada request body tidak valid.',
        },
        400,
      ),
    };
  }
}
