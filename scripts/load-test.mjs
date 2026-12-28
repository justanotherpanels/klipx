#!/usr/bin/env node

import { setTimeout as sleep } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';

const scenarios = {
  pages: ['/', '/tv', '/movie', '/short'],
  api: [
    '/api/short-dramas?tab=new-post&page=1&limit=9',
    '/api/search?q=the',
  ],
  mixed: [
    '/',
    '/tv',
    '/movie',
    '/short',
    '/api/short-dramas?tab=new-post&page=1&limit=9',
    '/api/search?q=the',
  ],
};

function readArgs(argv) {
  const options = {
    url: 'http://127.0.0.1:4321',
    scenario: 'pages',
    durationSeconds: 8,
    concurrency: 4,
    delayMs: 100,
    timeoutMs: 5_000,
    allowRemote: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--allow-remote') {
      options.allowRemote = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }

    const [key, inlineValue] = arg.split('=', 2);
    const value = inlineValue ?? argv[++index];
    if (!value) throw new Error(`Nilai untuk ${key} belum diberikan.`);

    switch (key) {
      case '--url':
        options.url = value;
        break;
      case '--scenario':
        options.scenario = value;
        break;
      case '--duration':
        options.durationSeconds = Number(value);
        break;
      case '--concurrency':
        options.concurrency = Number(value);
        break;
      case '--delay-ms':
        options.delayMs = Number(value);
        break;
      case '--timeout-ms':
        options.timeoutMs = Number(value);
        break;
      default:
        throw new Error(`Argumen tidak dikenal: ${key}`);
    }
  }
  return options;
}

function printHelp() {
  console.log(`Load test ringan KlipX (Node.js bawaan, tanpa dependency tambahan)

Pemakaian:
  npm run load-test -- [opsi]

Opsi:
  --url URL              Target lokal (default: http://127.0.0.1:4321)
  --scenario NAME        pages (default), api, atau mixed
  --duration SEC         Lama pengujian, 1-60 detik (default: 8)
  --concurrency N        Request paralel, 1-20 (default: 4)
  --delay-ms N           Jeda per worker, 0-5000 ms (default: 100)
  --timeout-ms N         Timeout tiap request, 250-30000 ms (default: 5000)
  --allow-remote         Wajib untuk target non-localhost; gunakan staging saja
  -h, --help             Tampilkan bantuan

Contoh:
  npm run preview
  npm run load-test -- --url http://127.0.0.1:4321 --scenario mixed
  npm run load-test -- --url https://deployment-preview.vercel.app --allow-remote --scenario pages
`);
}

function validateOptions(options) {
  if (options.help) return;
  if (!scenarios[options.scenario]) {
    throw new Error(`Scenario "${options.scenario}" tidak valid. Pilih: ${Object.keys(scenarios).join(', ')}.`);
  }
  if (!Number.isFinite(options.durationSeconds) || options.durationSeconds < 1 || options.durationSeconds > 60) {
    throw new Error('--duration harus berada di rentang 1-60 detik.');
  }
  if (!Number.isInteger(options.concurrency) || options.concurrency < 1 || options.concurrency > 20) {
    throw new Error('--concurrency harus berupa bilangan bulat 1-20.');
  }
  if (!Number.isInteger(options.delayMs) || options.delayMs < 0 || options.delayMs > 5_000) {
    throw new Error('--delay-ms harus berada di rentang 0-5000.');
  }
  if (!Number.isInteger(options.timeoutMs) || options.timeoutMs < 250 || options.timeoutMs > 30_000) {
    throw new Error('--timeout-ms harus berada di rentang 250-30000.');
  }

  let target;
  try {
    target = new URL(options.url);
  } catch {
    throw new Error('--url harus berupa URL absolut yang valid.');
  }
  if (!['http:', 'https:'].includes(target.protocol)) {
    throw new Error('Target hanya boleh menggunakan HTTP atau HTTPS.');
  }

  const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
  if (!localHosts.has(target.hostname)) {
    if (!options.allowRemote) {
      throw new Error('Target remote ditolak. Gunakan --allow-remote hanya untuk deployment staging yang Anda miliki.');
    }
    if (target.protocol !== 'https:') {
      throw new Error('Target remote wajib HTTPS.');
    }
    if (options.concurrency > 10 || options.durationSeconds > 30) {
      throw new Error('Untuk target remote, batas aman adalah concurrency 10 dan durasi 30 detik.');
    }
  }

  options.baseUrl = target;
}

function percentile(values, percentileValue) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(percentileValue * sorted.length) - 1)];
}

function formatMs(value) {
  return `${value.toFixed(1)} ms`;
}

async function request(url, timeoutMs) {
  const startedAt = performance.now();
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      accept: 'text/html,application/json',
      'user-agent': 'KlipX-LoadTest/1.0 (staging/local)',
    },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: 'manual',
  });
  const body = await response.arrayBuffer();
  return {
    status: response.status,
    durationMs: performance.now() - startedAt,
    bytes: body.byteLength,
    cacheControl: response.headers.get('vercel-cdn-cache-control')
      ?? response.headers.get('cdn-cache-control')
      ?? response.headers.get('cache-control')
      ?? '-',
    vercelCache: response.headers.get('x-vercel-cache') ?? '-',
    retryAfter: response.headers.get('retry-after') ?? '-',
  };
}

function localFallbackUrls(baseUrl) {
  const hosts = {
    '127.0.0.1': ['localhost', '[::1]'],
    localhost: ['127.0.0.1', '[::1]'],
    '[::1]': ['127.0.0.1', 'localhost'],
  };
  return (hosts[baseUrl.hostname] ?? [])
    .map((hostname) => {
      const candidate = new URL(baseUrl);
      candidate.hostname = hostname;
      return candidate;
    });
}

async function warmUp(paths, options) {
  const firstPath = paths[0];
  const candidates = [options.baseUrl, ...localFallbackUrls(options.baseUrl)];
  let firstResult;
  let connectedUrl;
  let lastError;

  for (const candidate of candidates) {
    try {
      firstResult = await request(new URL(firstPath, candidate), options.timeoutMs);
      connectedUrl = candidate;
      break;
    } catch (error) {
      lastError = error;
    }
  }

  if (!connectedUrl) {
    const detail = lastError instanceof Error ? lastError.message : String(lastError);
    throw new Error(
      `Tidak dapat terhubung ke ${options.baseUrl.origin}. Pastikan server aktif. ` +
      `Untuk preview, jalankan "npm run preview -- --host 127.0.0.1"; ` +
      `detail koneksi: ${detail}`,
    );
  }
  if (firstResult.status >= 500) {
    throw new Error(`Warm-up ${firstPath} mendapatkan HTTP ${firstResult.status}; pengujian dihentikan.`);
  }

  if (connectedUrl.origin !== options.baseUrl.origin) {
    console.log(`Loopback fallback aktif: ${options.baseUrl.origin} → ${connectedUrl.origin}`);
    options.baseUrl = connectedUrl;
  }

  for (const path of paths.slice(1)) {
    try {
      const result = await request(new URL(path, options.baseUrl), options.timeoutMs);
      if (result.status >= 500) {
        throw new Error(`Warm-up ${path} mendapatkan HTTP ${result.status}; pengujian dihentikan.`);
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Warm-up ')) throw error;
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`Warm-up ${path} gagal terhubung: ${detail}`);
    }
  }
}

function createStats(path) {
  return {
    path,
    requests: 0,
    statusCounts: new Map(),
    durations: [],
    bytes: 0,
    errors: 0,
    cacheControl: '-',
    vercelCache: '-',
    retryAfter: '-',
  };
}

async function main() {
  const options = readArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }
  validateOptions(options);

  const paths = scenarios[options.scenario];
  const stats = new Map(paths.map((path) => [path, createStats(path)]));
  const targetLabel = `${options.baseUrl.origin}${options.baseUrl.pathname}`;

  console.log(`Target: ${targetLabel}`);
  console.log(`Scenario: ${options.scenario} | workers: ${options.concurrency} | duration: ${options.durationSeconds}s | delay: ${options.delayMs}ms`);
  if (options.allowRemote) {
    console.log('Peringatan: hanya jalankan pada Preview/Staging milik Anda, jangan pada Production.');
  }
  console.log('Memanaskan endpoint dan cache...');
  await warmUp(paths, options);

  let nextPathIndex = 0;
  const testStartedAt = performance.now();
  const deadline = testStartedAt + options.durationSeconds * 1_000;
  async function worker() {
    while (performance.now() < deadline) {
      const path = paths[nextPathIndex % paths.length];
      nextPathIndex += 1;
      const item = stats.get(path);
      try {
        const result = await request(new URL(path, options.baseUrl), options.timeoutMs);
        item.requests += 1;
        item.bytes += result.bytes;
        item.durations.push(result.durationMs);
        item.statusCounts.set(result.status, (item.statusCounts.get(result.status) ?? 0) + 1);
        if (item.cacheControl === '-') item.cacheControl = result.cacheControl;
        if (item.vercelCache === '-') item.vercelCache = result.vercelCache;
        if (result.retryAfter !== '-') item.retryAfter = result.retryAfter;
      } catch (error) {
        item.requests += 1;
        item.errors += 1;
        item.statusCounts.set('ERR', (item.statusCounts.get('ERR') ?? 0) + 1);
        item.lastError = error instanceof Error ? error.message : String(error);
      }
      if (options.delayMs > 0) await sleep(options.delayMs);
    }
  }

  await Promise.all(Array.from({ length: options.concurrency }, () => worker()));
  const elapsedSeconds = (performance.now() - testStartedAt) / 1_000;
  const allRows = [...stats.values()];
  const totalRequests = allRows.reduce((sum, item) => sum + item.requests, 0);
  const durations = allRows.flatMap((item) => item.durations);
  const totalErrors = allRows.reduce((sum, item) => sum + item.errors, 0);
  const total5xx = allRows.reduce(
    (sum, item) =>
      sum
      + [...item.statusCounts.entries()]
        .filter(([status]) => typeof status === 'number' && status >= 500 && status < 600)
        .reduce((count, [, amount]) => count + amount, 0),
    0,
  );
  const total429 = allRows.reduce((sum, item) => sum + (item.statusCounts.get(429) ?? 0), 0);
  const totalBytes = allRows.reduce((sum, item) => sum + item.bytes, 0);

  console.log('\nHasil per endpoint');
  console.log('PATH | REQUEST | STATUS | AVG | P50 | P95 | P99 | RETRY-AFTER | CACHE');
  for (const item of allRows) {
    const statuses = [...item.statusCounts.entries()].map(([status, count]) => `${status}:${count}`).join(' ');
    const avg = item.durations.length
      ? item.durations.reduce((sum, value) => sum + value, 0) / item.durations.length
      : 0;
    console.log([
      item.path,
      item.requests,
      statuses || '-',
      formatMs(avg),
      formatMs(percentile(item.durations, 0.50)),
      formatMs(percentile(item.durations, 0.95)),
      formatMs(percentile(item.durations, 0.99)),
      item.retryAfter,
      item.cacheControl,
    ].join(' | '));
    if (item.lastError) console.log(`  error terakhir: ${item.lastError}`);
    if (item.vercelCache !== '-') console.log(`  x-vercel-cache: ${item.vercelCache}`);
  }

  console.log(`\nTotal: ${totalRequests} request dalam ${elapsedSeconds.toFixed(1)}s (${(totalRequests / elapsedSeconds).toFixed(1)} req/s)`);
  console.log(`Latency: p50 ${formatMs(percentile(durations, 0.50))}, p95 ${formatMs(percentile(durations, 0.95))}, p99 ${formatMs(percentile(durations, 0.99))}`);
  console.log(`Body diterima: ${(totalBytes / 1_024).toFixed(1)} KiB | network errors: ${totalErrors} | HTTP 5xx: ${total5xx} | HTTP 429: ${total429}`);
  console.log('Catatan: 429 menunjukkan limiter aktif; hasil lokal tidak mewakili cache CDN atau autoscaling Vercel.');

  if (totalErrors > 0 || total5xx > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Load test gagal: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
