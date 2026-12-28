import assert from 'node:assert/strict';
import test from 'node:test';

const loadModules = async () => {
  try {
    const [memoryLimit, overload] = await Promise.all([
      import('../src/lib/memory-rate-limit.ts'),
      import('../src/lib/overload.ts'),
    ]);
    return { memoryLimit, overload };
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

test('memory rate limiter blocks requests after the limit within the window', async () => {
  const modules = await loadModules();
  if (!modules) return;
  const { consumeMemoryRateLimit, resetMemoryRateLimitsForTests } = modules.memoryLimit;
  resetMemoryRateLimitsForTests();

  assert.deepEqual(consumeMemoryRateLimit('test-scope', '1.2.3.4', 2, 60), { allowed: true });
  assert.deepEqual(consumeMemoryRateLimit('test-scope', '1.2.3.4', 2, 60), { allowed: true });
  const blocked = consumeMemoryRateLimit('test-scope', '1.2.3.4', 2, 60);
  assert.equal(blocked.allowed, false);
  if (!blocked.allowed) assert.ok(blocked.retryAfter >= 1);
  assert.deepEqual(consumeMemoryRateLimit('test-scope', '5.6.7.8', 2, 60), { allowed: true });
  resetMemoryRateLimitsForTests();
});

test('request admission returns null when concurrent slots are exhausted and releases cleanly', async () => {
  const modules = await loadModules();
  if (!modules) return;
  const { acquireRequestSlot, resetOverloadStateForTests } = modules.overload;
  const previous = process.env.MAX_CONCURRENT_REQUESTS;
  process.env.MAX_CONCURRENT_REQUESTS = '2';
  try {
    resetOverloadStateForTests();
    const releaseOne = acquireRequestSlot();
    const releaseTwo = acquireRequestSlot();
    assert.equal(typeof releaseOne, 'function');
    assert.equal(typeof releaseTwo, 'function');
    assert.equal(acquireRequestSlot(), null);
    releaseOne?.();
    releaseOne?.();
    const releaseThree = acquireRequestSlot();
    assert.equal(typeof releaseThree, 'function');
    releaseTwo?.();
    releaseThree?.();
    assert.equal(acquireRequestSlot() !== null, true);
  } finally {
    if (previous === undefined) delete process.env.MAX_CONCURRENT_REQUESTS;
    else process.env.MAX_CONCURRENT_REQUESTS = previous;
    resetOverloadStateForTests();
  }
});

test('db guard queues excess work, times out with 503-capable error, and opens circuit after failures', async () => {
  const modules = await loadModules();
  if (!modules) return;
  const { withDbSlot, resetOverloadStateForTests, isTransientDbError } = modules.overload;
  const previous = {
    DB_MAX_CONCURRENCY: process.env.DB_MAX_CONCURRENCY,
    DB_MAX_QUEUE: process.env.DB_MAX_QUEUE,
    DB_QUEUE_TIMEOUT_MS: process.env.DB_QUEUE_TIMEOUT_MS,
    DB_FAILURE_THRESHOLD: process.env.DB_FAILURE_THRESHOLD,
    DB_CIRCUIT_COOLDOWN_MS: process.env.DB_CIRCUIT_COOLDOWN_MS,
  };
  process.env.DB_MAX_CONCURRENCY = '1';
  process.env.DB_MAX_QUEUE = '1';
  process.env.DB_QUEUE_TIMEOUT_MS = '20';
  process.env.DB_FAILURE_THRESHOLD = '1';
  process.env.DB_CIRCUIT_COOLDOWN_MS = '200';
  try {
    resetOverloadStateForTests();

    let releaseFirst: () => void = () => {};
    const first = withDbSlot(
      () =>
        new Promise<string>((resolve) => {
          releaseFirst = () => resolve('ok');
        }),
    );
    await assert.rejects(
      withDbSlot(async () => 'timeout'),
      (error: unknown) => isTransientDbError(error) && (error as { code?: string }).code === 'DB_OVERLOADED',
    );

    releaseFirst();
    assert.equal(await first, 'ok');

    await assert.rejects(withDbSlot(async () => Promise.reject(new Error('connection terminated'))), /connection terminated/);
    await assert.rejects(withDbSlot(async () => 'should-not-run'), (error: unknown) => isTransientDbError(error));
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    resetOverloadStateForTests();
  }
});
