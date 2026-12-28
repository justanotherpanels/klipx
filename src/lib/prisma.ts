import { createRequire } from 'node:module';
import type { PrismaClient as PrismaClientType } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

// Prisma's generated package is CommonJS. Loading it through createRequire avoids
// Vercel's ESM runtime failing to synthesize a named PrismaClient export.
const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client') as typeof import('@prisma/client');

const ENV_KEYS = [
  'DATABASE_URL',
  'POSTGRES_URL',
  'PRISMA_DATABASE_URL',
  'DATABASE_URL_POOLED',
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

function createPrismaClient(): PrismaClientType {
  const connectionString = resolveConnectionString();
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL belum diatur. Tambahkan environment variable DATABASE_URL (di Vercel: Project Settings → Environment Variables untuk Production, lalu redeploy; atau POSTGRES_URL / PRISMA_DATABASE_URL).',
    );
  }
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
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
