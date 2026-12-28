import { PrismaClient, type PrismaClient as PrismaClientType } from '../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { withDbSlot } from './overload';
import { logAppError } from './security-log';

const ENV_KEYS = [
  'DATABASE_URL_POOLED',
  'POSTGRES_URL',
  'PRISMA_DATABASE_URL',
  'DATABASE_URL',
] as const;

type EnvSource = Record<string, string | undefined>;

function normalizeConnectionString(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const value = raw.trim().replace(/^["']|["']$/g, '');
  // PrismaPg hanya menerima koneksi PostgreSQL langsung (postgres:// atau postgresql://).
  if (!/^postgres(ql)?:\/\//i.test(value)) return undefined;
  return value;
}

function resolveConnectionString(): string | undefined {
  const runtimeEnv = process.env as EnvSource;
  const buildTimeEnv = import.meta.env as unknown as EnvSource;

  for (const key of ENV_KEYS) {
    const value =
      normalizeConnectionString(runtimeEnv[key]) ??
      normalizeConnectionString(buildTimeEnv[key]);
    if (value) return value;
  }
  return undefined;
}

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

function createPrismaClient(): PrismaClientType {
  const connectionString = resolveConnectionString();
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL belum diatur. Tambahkan environment variable DATABASE_URL (di Vercel: Project Settings → Environment Variables untuk Production, lalu redeploy; atau POSTGRES_URL / PRISMA_DATABASE_URL / DATABASE_URL_POOLED).',
    );
  }

  const serverless = isServerlessRuntime();
  const poolMax = readIntEnv('DB_POOL_MAX', serverless ? 3 : 10, 1, 50);
  const connectionTimeoutMillis = readIntEnv('DB_CONNECT_TIMEOUT_MS', 5_000, 500, 30_000);
  const idleTimeoutMillis = readIntEnv('DB_IDLE_TIMEOUT_MS', serverless ? 10_000 : 30_000, 1_000, 120_000);
  const queryTimeoutMs = readIntEnv('DB_QUERY_TIMEOUT_MS', 8_000, 1_000, 60_000);

  const adapter = new PrismaPg(
    {
      connectionString,
      max: poolMax,
      min: 0,
      idleTimeoutMillis,
      connectionTimeoutMillis,
      allowExitOnIdle: serverless,
      maxLifetimeSeconds: 300,
      // query_timeout adalah timeout sisi klien pg (kompatibel dengan pooler
      // seperti Prisma Postgres/PgBouncer); hindari parameter startup yang ditolak pooler.
      query_timeout: queryTimeoutMs,
      application_name: 'klipx',
    },
    {
      onPoolError(error) {
        logAppError('db.pool.error', error);
      },
      onConnectionError(error) {
        logAppError('db.connection.error', error);
      },
    },
  );

  const base = new PrismaClient({ adapter });
  // Setiap operasi Prisma melewati antrean/limit per instance + circuit breaker
  // agar lonjakan traffic tidak membanjiri PostgreSQL dengan koneksi baru.
  const client = base.$extends({
    query: {
      $allOperations({ args, query }) {
        return withDbSlot(() => query(args));
      },
    },
  });

  return client as unknown as PrismaClientType;
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClientType | undefined;
};

function getPrismaClient(): PrismaClientType {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
}

// Inisialisasi lazy: kekurangan DATABASE_URL tidak lagi membuat seluruh
// serverless function crash saat modul di-import (semua route jadi 500).
export const prisma = new Proxy({} as PrismaClientType, {
  get(_target, prop) {
    const client = getPrismaClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});
