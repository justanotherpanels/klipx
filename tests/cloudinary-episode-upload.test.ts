import assert from 'node:assert/strict';
import test from 'node:test';

const loadUploader = async () => {
  try {
    return await import('../src/lib/cloudinary-episode-upload.ts');
  } catch (error) {
    if (
      error !== null &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'ERR_MODULE_NOT_FOUND'
    ) {
      return undefined;
    }
    throw error;
  }
};

const signature = {
  cloudName: 'sample-cloud',
  apiKey: '123456',
  timestamp: '1700000000',
  folder: 'short-drama-episodes',
  public_id: 'ep-1700000000-a1b2c3d4',
  allowed_formats: 'mp4',
  signature: '14513905b699da36d696e4d86aff61a80a9391da',
};

test('uploads MP4 to Cloudinary with signed fields and returns secure_url', async () => {
  const uploader = await loadUploader();
  assert.equal(typeof uploader?.uploadEpisodeMp4, 'function');
  if (!uploader) return;

  const file = new File(['video'], 'episode.mp4', { type: 'video/mp4' });
  const secureUrl = await uploader.uploadEpisodeMp4(file, signature, async (input, init) => {
    assert.equal(String(input), 'https://api.cloudinary.com/v1_1/sample-cloud/video/upload');
    assert.equal(init?.method, 'POST');
    assert.ok(init?.body instanceof FormData);
    const uploadedFile = init.body.get('file');
    assert.ok(uploadedFile instanceof File);
    assert.equal(uploadedFile.name, 'episode.mp4');
    assert.equal(init.body.get('api_key'), '123456');
    assert.equal(init.body.get('timestamp'), '1700000000');
    assert.equal(init.body.get('folder'), 'short-drama-episodes');
    assert.equal(init.body.get('public_id'), 'ep-1700000000-a1b2c3d4');
    assert.equal(init.body.get('allowed_formats'), 'mp4');
    assert.equal(init.body.get('signature'), signature.signature);
    assert.equal(init.body.has('api_secret'), false);
    return Response.json({ secure_url: 'https://res.cloudinary.com/sample-cloud/video/upload/v1/episode.mp4' });
  });

  assert.equal(secureUrl, 'https://res.cloudinary.com/sample-cloud/video/upload/v1/episode.mp4');
});

test('rejects a non-MP4 file before making an upload request', async () => {
  const uploader = await loadUploader();
  assert.equal(typeof uploader?.uploadEpisodeMp4, 'function');
  if (!uploader) return;

  let fetchCalls = 0;
  const file = new File(['video'], 'episode.mov', { type: 'video/quicktime' });
  await assert.rejects(
    uploader.uploadEpisodeMp4(file, signature, async () => {
      fetchCalls += 1;
      return Response.json({});
    }),
    /MP4/,
  );
  assert.equal(fetchCalls, 0);
});

test('surfaces Cloudinary upload errors', async () => {
  const uploader = await loadUploader();
  assert.equal(typeof uploader?.uploadEpisodeMp4, 'function');
  if (!uploader) return;

  const file = new File(['video'], 'episode.mp4', { type: 'video/mp4' });
  await assert.rejects(
    uploader.uploadEpisodeMp4(file, signature, async () =>
      Response.json({ error: { message: 'Unsupported video codec' } }, { status: 400 }),
    ),
    /Unsupported video codec/,
  );
});

test('rejects Cloudinary success responses without a valid secure URL', async () => {
  const uploader = await loadUploader();
  assert.equal(typeof uploader?.uploadEpisodeMp4, 'function');
  if (!uploader) return;

  const file = new File(['video'], 'episode.mp4', { type: 'video/mp4' });
  await assert.rejects(
    uploader.uploadEpisodeMp4(file, signature, async () => Response.json({ secure_url: 'not a URL' })),
    /secure URL/i,
  );
});

test('rejects malformed signing endpoint responses', async () => {
  const uploader = await loadUploader();
  assert.equal(typeof uploader?.isCloudinaryUploadSignature, 'function');
  if (!uploader) return;

  assert.equal(uploader.isCloudinaryUploadSignature(signature), true);
  assert.equal(uploader.isCloudinaryUploadSignature({ ...signature, apiKey: '' }), false);
  assert.equal(uploader.isCloudinaryUploadSignature({ ...signature, timestamp: 1700000000 }), false);
});

test('ensures the returned Cloudinary URL has an .mp4 extension', async () => {
  const uploader = await loadUploader();
  assert.equal(typeof uploader?.uploadEpisodeMp4, 'function');
  if (!uploader) return;

  const file = new File(['video'], 'episode.mp4', { type: 'video/mp4' });
  const secureUrl = await uploader.uploadEpisodeMp4(file, signature, async () =>
    Response.json({ secure_url: 'https://res.cloudinary.com/sample-cloud/video/upload/v1/episode' }),
  );

  assert.equal(
    secureUrl,
    'https://res.cloudinary.com/sample-cloud/video/upload/v1/episode.mp4',
  );
});

test('reports upload progress through XMLHttpRequest', async () => {
  const uploader = await loadUploader();
  assert.equal(typeof uploader?.uploadEpisodeMp4, 'function');
  if (!uploader) return;

  const originalXhr = globalThis.XMLHttpRequest;

  class FakeXMLHttpRequest extends EventTarget {
    static latest: FakeXMLHttpRequest | undefined;
    upload = new EventTarget();
    status = 0;
    responseText = '';
    method = '';
    url = '';
    body: unknown;

    constructor() {
      super();
      FakeXMLHttpRequest.latest = this;
    }

    open(method: string, url: string) {
      this.method = method;
      this.url = url;
    }

    send(body: unknown) {
      this.body = body;
      setTimeout(() => {
        const progress = new Event('progress');
        Object.defineProperties(progress, {
          lengthComputable: { value: true },
          loaded: { value: 50 },
          total: { value: 100 },
        });
        this.upload.dispatchEvent(progress);
        this.upload.dispatchEvent(new Event('load'));
        this.status = 200;
        this.responseText = JSON.stringify({
          secure_url: 'https://res.cloudinary.com/sample-cloud/video/upload/v1/episode.mp4',
        });
        this.dispatchEvent(new Event('load'));
      }, 0);
    }
  }

  globalThis.XMLHttpRequest = FakeXMLHttpRequest as unknown as typeof XMLHttpRequest;
  try {
    const progress: number[] = [];
    const file = new File(['video'], 'episode.mp4', { type: 'video/mp4' });
    const secureUrl = await uploader.uploadEpisodeMp4(file, signature, {
      onProgress: (percent) => progress.push(percent),
    });

    assert.equal(secureUrl, 'https://res.cloudinary.com/sample-cloud/video/upload/v1/episode.mp4');
    assert.deepEqual(progress, [50, 100]);
    assert.equal(FakeXMLHttpRequest.latest?.method, 'POST');
    assert.equal(
      FakeXMLHttpRequest.latest?.url,
      'https://api.cloudinary.com/v1_1/sample-cloud/video/upload',
    );
  } finally {
    globalThis.XMLHttpRequest = originalXhr;
  }
});
