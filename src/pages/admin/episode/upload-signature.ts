import { randomBytes } from 'node:crypto';
import type { APIRoute } from 'astro';
import { prisma } from '../../../lib/prisma';
import { decryptSecret } from '../../../lib/secrets';
import { buildCloudinaryUploadSignature } from '../../../lib/cloudinary-signature';
import { logAppError } from '../../../lib/security-log';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export const POST: APIRoute = async () => {
  try {
    const config = await prisma.cloudinary_config.findFirst({ orderBy: { id: 'asc' } });
    if (!config || !config.cloud_name.trim() || !config.api_key.trim()) {
      return json({ error: 'Cloudinary is not configured.' }, 503);
    }

    const apiSecret = decryptSecret(config.api_secret);
    if (!apiSecret) {
      return json({ error: 'Cloudinary is not configured.' }, 503);
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const publicId = `ep-${timestamp}-${randomBytes(4).toString('hex')}`;
    return json(
      buildCloudinaryUploadSignature(
        { cloudName: config.cloud_name, apiKey: config.api_key, apiSecret },
        timestamp,
        publicId,
      ),
    );
  } catch (error) {
    logAppError('admin.episode.upload-signature.error', error);
    return json({ error: 'Could not create Cloudinary upload signature.' }, 500);
  }
};
