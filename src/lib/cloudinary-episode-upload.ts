import type { CloudinaryUploadSignature } from './cloudinary-signature';

export interface CloudinaryUploadOptions {
  fetcher?: typeof fetch;
  onProgress?: (percent: number) => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isCloudinaryUploadSignature(value: unknown): value is CloudinaryUploadSignature {
  return (
    isRecord(value) &&
    typeof value.cloudName === 'string' &&
    value.cloudName.length > 0 &&
    typeof value.apiKey === 'string' &&
    value.apiKey.length > 0 &&
    typeof value.timestamp === 'string' &&
    /^\d+$/.test(value.timestamp) &&
    value.folder === 'short-drama-episodes' &&
    typeof value.public_id === 'string' &&
    value.public_id.length > 0 &&
    value.allowed_formats === 'mp4' &&
    typeof value.signature === 'string' &&
    /^[a-f0-9]{40}$/.test(value.signature)
  );
}

function toPlayableMp4Url(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    if (!url.pathname.toLowerCase().endsWith('.mp4')) {
      url.pathname = `${url.pathname}.mp4`;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function cloudinaryErrorMessage(payload: unknown): string | undefined {
  if (!isRecord(payload) || !isRecord(payload.error)) return undefined;
  return typeof payload.error.message === 'string' ? payload.error.message : undefined;
}

function uploadWithXhr(
  url: string,
  body: FormData,
  onProgress?: (percent: number) => void,
): Promise<{ status: number; ok: boolean; payload: unknown }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);

    xhr.upload.addEventListener('progress', (event) => {
      if (!onProgress || !event.lengthComputable || event.total <= 0) return;
      onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    });
    xhr.upload.addEventListener('load', () => {
      onProgress?.(100);
    });

    xhr.addEventListener('load', () => {
      let payload: unknown = null;
      try {
        payload = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        payload = null;
      }
      resolve({
        status: xhr.status,
        ok: xhr.status >= 200 && xhr.status < 300,
        payload,
      });
    });

    xhr.addEventListener('error', () => reject(new Error('Could not upload video to Cloudinary.')));
    xhr.addEventListener('abort', () => reject(new Error('Video upload was cancelled.')));
    xhr.send(body);
  });
}

export async function uploadEpisodeMp4(
  file: File,
  signature: CloudinaryUploadSignature,
  fetcherOrOptions?: typeof fetch | CloudinaryUploadOptions,
): Promise<string> {
  if (file.type !== 'video/mp4' && !file.name.toLowerCase().endsWith('.mp4')) {
    throw new Error('Select an MP4 file to upload.');
  }

  const options: CloudinaryUploadOptions =
    typeof fetcherOrOptions === 'function' ? { fetcher: fetcherOrOptions } : fetcherOrOptions ?? {};

  const form = new FormData();
  form.append('file', file);
  form.append('api_key', signature.apiKey);
  form.append('timestamp', signature.timestamp);
  form.append('folder', signature.folder);
  form.append('public_id', signature.public_id);
  form.append('allowed_formats', signature.allowed_formats);
  form.append('signature', signature.signature);

  const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(signature.cloudName)}/video/upload`;

  let status: number;
  let ok: boolean;
  let payload: unknown;

  if (options.fetcher) {
    const response = await options.fetcher(url, { method: 'POST', body: form });
    status = response.status;
    ok = response.ok;
    payload = await response.json();
  } else {
    const result = await uploadWithXhr(url, form, options.onProgress);
    status = result.status;
    ok = result.ok;
    payload = result.payload;
  }

  if (!ok) {
    throw new Error(cloudinaryErrorMessage(payload) ?? `Cloudinary upload failed (${status}).`);
  }

  const playableUrl = toPlayableMp4Url(isRecord(payload) ? payload.secure_url : undefined);
  if (!playableUrl) {
    throw new Error('Cloudinary did not return a valid MP4 secure URL.');
  }

  return playableUrl;
}
