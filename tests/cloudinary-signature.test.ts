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

  const result = buildCloudinaryUploadSignature(
    { cloudName: 'sample-cloud', apiKey: '123456', apiSecret: 'test-secret' },
    '1700000000',
    'ep-1700000000-a1b2c3d4',
  );
  assert.equal(result.cloudName, 'sample-cloud');
  assert.equal(result.apiKey, '123456');
  assert.equal(result.timestamp, '1700000000');
  assert.equal(result.folder, 'short-drama-episodes');
  assert.equal(result.public_id, 'ep-1700000000-a1b2c3d4');
  assert.equal(result.allowed_formats, 'mp4');
  assert.match(result.signature, /^[a-f0-9]{40}$/);
});
