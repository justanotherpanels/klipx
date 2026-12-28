/**
 * Membuat akun Admin baru, atau mempromosikan akun yang sudah ada menjadi Admin.
 *
 * Pemakaian:
 *   npm run create-admin -- <email> <password> ["Nama Lengkap"]
 *
 * Atau lewat environment variable (tanpa argumen):
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... ADMIN_NAME="..." npm run create-admin
 */
import { randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { promisify } from 'node:util';
import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const scrypt = promisify(scryptCallback);

try {
  process.loadEnvFile('.env');
} catch {
  // .env opsional bila variabel sudah tersedia di environment.
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('✖ DATABASE_URL belum diatur. Isi di file .env terlebih dahulu.');
  process.exit(1);
}

const [argEmail, argPassword, ...argNameParts] = process.argv.slice(2);
const email = String(argEmail ?? process.env.ADMIN_EMAIL ?? '')
  .trim()
  .toLowerCase();
const password = String(argPassword ?? process.env.ADMIN_PASSWORD ?? '');
const fullName = (argNameParts.join(' ') || process.env.ADMIN_NAME || '').trim().replace(/\s+/g, ' ');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

if (!email || !EMAIL_PATTERN.test(email)) {
  console.error('✖ Email tidak valid.');
  console.error('  Pemakaian: npm run create-admin -- <email> <password> ["Nama Lengkap"]');
  process.exit(1);
}
if (password.length < 8) {
  console.error('✖ Kata sandi minimal 8 karakter.');
  process.exit(1);
}
if (password.length > 128) {
  console.error('✖ Kata sandi maksimal 128 karakter.');
  process.exit(1);
}
if (fullName && (fullName.length < 2 || fullName.length > 80)) {
  console.error('✖ Nama lengkap harus 2–80 karakter.');
  process.exit(1);
}

/** Harus sama persis dengan hashPassword() di src/lib/auth.ts. */
async function hashPassword(value) {
  const salt = randomBytes(16);
  const derived = await scrypt(value.normalize('NFKC'), salt, 64);
  return `scrypt$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

try {
  const existing = await prisma.user.findUnique({ where: { email } });
  const passwordHash = await hashPassword(password);

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        level: 'Admin',
        password: passwordHash,
        ...(fullName ? { full_name: fullName } : {}),
      },
    });
    // Cabut session lama agar login ulang memakai kredensial baru.
    await prisma.session.deleteMany({ where: { user_uuid: existing.uuid } });
    console.log(`✔ Akun ${email} sekarang berlevel Admin (kata sandi diperbarui, session lama dicabut).`);
  } else {
    const created = await prisma.user.create({
      data: {
        full_name: fullName || email.split('@')[0],
        email,
        password: passwordHash,
        level: 'Admin',
      },
      select: { full_name: true, email: true, level: true },
    });
    console.log(`✔ Akun Admin dibuat: ${created.full_name} <${created.email}> (${created.level}).`);
  }
  console.log('  Silakan masuk di /auth/login.');
} catch (err) {
  console.error('✖ Gagal menyimpan akun Admin:', err?.message ?? err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
