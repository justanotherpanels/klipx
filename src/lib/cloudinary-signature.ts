import { createHash } from 'node:crypto';

export interface CloudinaryUploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: string;
  folder: string;
  public_id: string;
  allowed_formats: string;
  signature: string;
}

export function signCloudinaryParams(
  params: Readonly<Record<string, string>>,
  apiSecret: string,
): string {
  const signedParams = Object.entries(params)
    .filter(([, value]) => value !== '')
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');

  return createHash('sha1').update(`${signedParams}${apiSecret}`).digest('hex');
}

export function buildCloudinaryUploadSignature(
  credentials: { cloudName: string; apiKey: string; apiSecret: string },
  timestamp: string,
  publicId: string,
): CloudinaryUploadSignature {
  const params = {
    folder: 'short-drama-episodes',
    public_id: publicId,
    allowed_formats: 'mp4',
    timestamp,
  };

  return {
    cloudName: credentials.cloudName,
    apiKey: credentials.apiKey,
    ...params,
    signature: signCloudinaryParams(params, credentials.apiSecret),
  };
}
