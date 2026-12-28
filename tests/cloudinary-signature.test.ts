import assert from 'node:assert/strict';
import test from 'node:test';

const loadSigner = async () => {
  try {
    const module = await import('../src/lib/cloudinary-signature.ts');
    return module.signCloudinaryParams;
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

const loadUploadSignatureBuilder = async () => {
  const module = await import('../src/lib/cloudinary-signature.ts');
  return module.buildCloudinaryUploadSignature;
};

test('signs reordered Cloudinary params with the same SHA-1 signature', async () => {
  const signCloudinaryParams = await loadSigner();
  assert.equal(typeof signCloudinaryParams, 'function');
  if (typeof signCloudinaryParams !== 'function') return;

  const expected = '14513905b699da36d696e4d86aff61a80a9391da';
  assert.equal(
    signCloudinaryParams(
      { allowed_formats: 'mp4', folder: 'short-drama-episodes', timestamp: '1700000000' },
      'test-secret',
    ),
    expected,
  );
  assert.equal(
    signCloudinaryParams(
      { timestamp: '1700000000', folder: 'short-drama-episodes', allowed_formats: 'mp4' },
      'test-secret',
    ),
    expected,
  );
});

test('omits empty Cloudinary params from the signature', async () => {
  const signCloudinaryParams = await loadSigner();
  assert.equal(typeof signCloudinaryParams, 'function');
  if (typeof signCloudinaryParams !== 'function') return;

  assert.equal(
    signCloudinaryParams(
      {
        allowed_formats: 'mp4',
        folder: 'short-drama-episodes',
        timestamp: '1700000000',
        empty: '',
      },
      'test-secret',
    ),
    '14513905b699da36d696e4d86aff61a80a9391da',
  );
});

test('changes the signature when the API secret changes', async () => {
  const signCloudinaryParams = await loadSigner();
  assert.equal(typeof signCloudinaryParams, 'function');
  if (typeof signCloudinaryParams !== 'function') return;

  const params = { allowed_formats: 'mp4', folder: 'short-drama-episodes', timestamp: '1700000000' };
  assert.notEqual(
    signCloudinaryParams(params, 'different-secret'),
    '14513905b699da36d696e4d86aff61a80a9391da',
  );
});

test('builds fixed MP4 upload credentials without returning the API secret', async () => {
  const buildCloudinaryUploadSignature = await loadUploadSignatureBuilder();
  assert.equal(typeof buildCloudinaryUploadSignature, 'function');
  if (typeof buildCloudinaryUploadSignature !== 'function') return;

  assert.deepEqual(
    buildCloudinaryUploadSignature(
      { cloudName: 'sample-cloud', apiKey: '123456', apiSecret: 'test-secret' },
      '1700000000',
    ),
    {
      cloudName: 'sample-cloud',
      apiKey: '123456',
      timestamp: '1700000000',
      folder: 'short-drama-episodes',
      allowed_formats: 'mp4',
      signature: '14513905b699da36d696e4d86aff61a80a9391da',
    },
  );
});
