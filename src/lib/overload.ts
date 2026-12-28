export class OverloadError extends Error {
  readonly code = 'DB_OVERLOADED';
  readonly retryAfterSeconds: number;

  constructor(message = 'Database sedang sibuk', retryAfterSeconds = 2) {
    super(message);
    this.name = 'OverloadError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

interface AdmissionState {
  active: number;
  max: number;
}

interface DbWaiter {
  resolve: (release: () => void) => void;
  reject: (error: unknown) => void;
  timer: ReturnType<typeof setTimeout> | null;
  settled: boolean;
}

interface DbGovernorState {
  active: number;
  queue: DbWaiter[];
  maxConcurrency: number;
  maxQueue: number;
  queueTimeoutMs: number;
  failureCount: number;
  failureThreshold: number;
  circuitOpenUntil: number;
  circuitCooldownMs: number;
}

const globalForOverload = globalThis as unknown as {
  __klipxAdmission?: AdmissionState;
  __klipxDbGovernor?: DbGovernorState;
};

function readIntEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

function isServerlessRuntime(): boolean {
  return Boolean(process.env.VERCEL) || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
}

function getAdmissionState(): AdmissionState {
  if (!globalForOverload.__klipxAdmission) {
    globalForOverload.__klipxAdmission = {
      active: 0,
      max: readIntEnv('MAX_CONCURRENT_REQUESTS', 80, 1, 2_000),
    };
  }
  return globalForOverload.__klipxAdmission;
}

function getDbGovernorState(): DbGovernorState {
  if (!globalForOverload.__klipxDbGovernor) {
    const serverless = isServerlessRuntime();
    globalForOverload.__klipxDbGovernor = {
      active: 0,
      queue: [],
      maxConcurrency: readIntEnv('DB_MAX_CONCURRENCY', serverless ? 6 : 16, 1, 200),
      maxQueue: readIntEnv('DB_MAX_QUEUE', serverless ? 40 : 100, 0, 5_000),
      queueTimeoutMs: readIntEnv('DB_QUEUE_TIMEOUT_MS', 2_500, 50, 30_000),
      failureCount: 0,
      failureThreshold: readIntEnv('DB_FAILURE_THRESHOLD', 6, 1, 100),
      circuitOpenUntil: 0,
      circuitCooldownMs: readIntEnv('DB_CIRCUIT_COOLDOWN_MS', 2_000, 100, 60_000),
    };
  }
  return globalForOverload.__klipxDbGovernor;
}

/**
 * Batasi jumlah request dinamis yang diproses bersamaan oleh satu instance
 * function. Kelebihan request langsung ditolak 503 agar memori/event loop
 * tidak tumbang dan Vercel bisa mengalihkan traffic ke instance lain.
 */
export function acquireRequestSlot(): (() => void) | null {
  const state = getAdmissionState();
  if (state.active >= state.max) return null;
  state.active += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    state.active = Math.max(0, state.active - 1);
  };
}

function createDbRelease(state: DbGovernorState): () => void {
  let released = false;
  return () => {
    if (released) return;
    released = true;

    while (state.queue.length > 0) {
      const waiter = state.queue.shift()!;
      if (waiter.settled) continue;
      waiter.settled = true;
      if (waiter.timer) clearTimeout(waiter.timer);
      // Serahkan slot yang baru dilepas langsung ke waiter terdepan.
      waiter.resolve(createDbRelease(state));
      return;
    }

    state.active = Math.max(0, state.active - 1);
  };
}

function acquireDbSlot(state: DbGovernorState): Promise<() => void> {
  const now = Date.now();
  if (state.circuitOpenUntil > now) {
    return Promise.reject(new OverloadError('Database circuit breaker sedang terbuka'));
  }

  if (state.active < state.maxConcurrency) {
    state.active += 1;
    return Promise.resolve(createDbRelease(state));
  }

  if (state.queue.length >= state.maxQueue) {
    return Promise.reject(new OverloadError('Antrean query database penuh'));
  }

  return new Promise<() => void>((resolve, reject) => {
    const waiter: DbWaiter = {
      resolve,
      reject,
      timer: null,
      settled: false,
    };

    waiter.timer = setTimeout(() => {
      if (waiter.settled) return;
      waiter.settled = true;
      const index = state.queue.indexOf(waiter);
      if (index !== -1) state.queue.splice(index, 1);
      reject(new OverloadError('Batas waktu antrean query database habis'));
    }, state.queueTimeoutMs);
    state.queue.push(waiter);
  });
}

function recordDbFailure(state: DbGovernorState): void {
  state.failureCount += 1;
  if (state.failureCount >= state.failureThreshold) {
    state.failureCount = 0;
    state.circuitOpenUntil = Date.now() + state.circuitCooldownMs;
  }
}

/**
 * Jalankan operasi database dengan batas konkurensi per instance, timeout
 * antrean, dan circuit breaker singkat saat database gagal berulang kali.
 */
export async function withDbSlot<T>(operation: () => Promise<T>): Promise<T> {
  const state = getDbGovernorState();
  const release = await acquireDbSlot(state);
  try {
    const result = await operation();
    state.failureCount = 0;
    return result;
  } catch (error) {
    if (isTransientDbError(error)) recordDbFailure(state);
    throw error;
  } finally {
    release();
  }
}

function errorCode(error: unknown): string {
  if (!error || typeof error !== 'object') return '';
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : '';
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message?: unknown }).message ?? '');
  }
  return typeof error === 'string' ? error : '';
}

/**
 * Deteksi error database yang bersifat sementara/kelebihan beban, sehingga
 * bisa dijawab 503 + Retry-After alih-alih 500 dan memicu proteksi overload.
 */
export function isTransientDbError(error: unknown): boolean {
  if (error instanceof OverloadError) return true;

  const code = errorCode(error);
  if (/^P1\d{3}$/.test(code) || code === 'P2024' || code === 'P2034') return true;

  const message = errorMessage(error);
  if (
    /ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|too many clients|remaining connection slots|timeout expired|Connection terminated|Can't reach database|Pool is closed|could not connect|connection pool|database system is starting up/i.test(
      message,
    )
  ) {
    return true;
  }

  const cause = error && typeof error === 'object' ? (error as { cause?: unknown }).cause : undefined;
  return cause && cause !== error ? isTransientDbError(cause) : false;
}

/** Hanya dipakai test agar konfigurasi/state global tidak bocor antar kasus. */
export function resetOverloadStateForTests(): void {
  delete globalForOverload.__klipxAdmission;
  delete globalForOverload.__klipxDbGovernor;
}
