# KlipX

Antarmuka streaming **mobile-first** bergaya aplikasi ponsel: Short pilihan, TV live, film & series, dan musik dalam satu halaman, lengkap dengan panel **KlipX Studio** (admin) dan autentikasi. Dibangun dengan [Astro](https://astro.build) (SSR, adapter Node standalone), Tailwind CSS v4, TypeScript, dan Prisma + PostgreSQL.

## Menjalankan proyek

Butuh Node.js 20+ (diuji di Node 24) dan database PostgreSQL/Prisma Postgres.

```bash
npm install
# isi DATABASE_URL di .env
npx prisma7 db push    # sinkronkan schema ke database (pakai prisma7, bukan prisma)
npx prisma7 generate   # generate Prisma Client
npm run dev            # http://localhost:4321
```

Perintah lain:

```bash
npm run build        # build produksi (server standalone di dist/server)
npm run preview      # pratinjau hasil build
npm run check        # cek tipe & diagnostik Astro/TypeScript
npm run create-admin -- <email> <password> ["Nama Lengkap"]   # buat/promosikan akun Admin
```

`create-admin` juga bisa memakai environment variable: `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`. Bila email sudah terdaftar, akun tersebut dipromosikan menjadi `Admin`, kata sandinya diperbarui, dan semua session lamanya dicabut.

## Deploy ke Vercel

Proyek ini SSR (`output: 'server'`). Adapter dipilih otomatis di `astro.config.mjs`:

- **Vercel** (environment variable `VERCEL=1` diset otomatis oleh Vercel saat build) → `@astrojs/vercel`, menghasilkan `.vercel/output` berisi serverless function.
- **Lokal** → `@astrojs/node` standalone, sehingga `npm run preview` tetap bekerja.

Langkah deploy:

1. Push/upload proyek lalu deploy ke Vercel (Framework Preset: Astro; Build Command `npm run build`; Install Command `npm install`; Output Directory biarkan default).
2. Tambahkan environment variable **`DATABASE_URL`** di Vercel → Project Settings → Environment Variables (pilih Production, Preview, Development), lalu **redeploy** (perubahan env tidak berlaku pada deployment lama). Aplikasi juga menerima `POSTGRES_URL`, `PRISMA_DATABASE_URL`, atau `DATABASE_URL_POOLED` dengan format `postgres://`/`postgresql://`. Urutan prioritas runtime: `DATABASE_URL_POOLED`, `POSTGRES_URL`, `PRISMA_DATABASE_URL`, lalu `DATABASE_URL`. Untuk serverless sebaiknya isi **`DATABASE_URL_POOLED`** dengan connection string pooled (PgBouncer/Neon/Prisma pooled), sedangkan migrasi `prisma7 db push` tetap memakai URL direct. Tanpa env database, route dinamis akan gagal 500; cek Vercel → Deployments → Functions/Runtime Logs untuk pesan `DATABASE_URL belum diatur`.
3. Bila sebelumnya pernah mengubah Output Directory ke `dist`, kembalikan ke default — serverless function Vercel ada di `.vercel/output`, bukan `dist`.
4. Node.js 20.19+ (Vercel default 22.x sudah memenuhi syarat Prisma 7).
5. Set `APP_ENCRYPTION_KEY` pada environment lokal/deployment untuk mengenkripsi secret integrasi sebelum menyimpan konfigurasi. Buat key 32-byte dengan `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`; simpan sebagai secret dan jangan commit nilainya.

### Perlindungan lonjakan traffic di Vercel

Kode sudah menyiapkan beberapa lapis perlindungan agar traffic bersamaan tidak menghabiskan koneksi PostgreSQL atau membebani function:

- **CDN cache untuk API publik locale-neutral** — `GET /api/short-dramas` dan `GET /api/search` mengirim `Vercel-CDN-Cache-Control: public, max-age=30, stale-while-revalidate=60` (serta `CDN-Cache-Control`/`Cache-Control`). Request identik dilayani edge cache tanpa memanggil function; response error selalu `no-store`.
- **Cache katalog + SWR di memori** — data katalog dan detail halaman play memakai deduplikasi request + stale-while-revalidate. Jika refresh gagal, retry di-backoff 5 detik agar tidak terjadi badai query saat database bermasalah.
- **Pool & antrean query database** — Prisma memakai pool kecil (`DB_POOL_MAX`, default 3 di Vercel, 10 lokal), timeout koneksi, timeout query (`DB_QUERY_TIMEOUT_MS`, default 8000 ms), antrean konkurensi per instance (`DB_MAX_CONCURRENCY`, default 6 di Vercel), batas antrean (`DB_MAX_QUEUE`, default 40), timeout antrean (`DB_QUEUE_TIMEOUT_MS`, default 2500 ms), dan circuit breaker singkat (`DB_FAILURE_THRESHOLD`, `DB_CIRCUIT_COOLDOWN_MS`) yang menjawab `503` + `Retry-After` saat database kelebihan beban.
- **Batas request bersamaan per instance** — middleware menolak cepat dengan `503` + `Retry-After` bila melewati `MAX_CONCURRENT_REQUESTS` (default 80).
- **Rate limit lintas instance** — login/reset memakai pre-filter memori lalu limiter Redis atomik (`INCR` + `EXPIRE`) jika `REDIS_URL` tersedia; counter dibagikan lintas function Vercel. Bila Redis tidak dikonfigurasi, limiter memakai PostgreSQL; bila Redis sedang gagal, sistem mencoba fallback PostgreSQL.
- **Rate limit hemat database** — endpoint list/search/view/save memakai pre-filter memori lokal lalu limiter Redis bersama; PostgreSQL menjadi fallback bila Redis tidak dikonfigurasi atau sedang gagal.
- **Function lebih singkat** — adapter Vercel memakai `maxDuration: 10` detik agar request macet tidak menahan slot lama.

Environment tambahan yang bisa diatur di Vercel (opsional): `DB_POOL_MAX`, `DB_CONNECT_TIMEOUT_MS`, `DB_IDLE_TIMEOUT_MS`, `DB_QUERY_TIMEOUT_MS`, `DB_MAX_CONCURRENCY`, `DB_MAX_QUEUE`, `DB_QUEUE_TIMEOUT_MS`, `DB_FAILURE_THRESHOLD`, `DB_CIRCUIT_COOLDOWN_MS`, `MAX_CONCURRENT_REQUESTS`.

Set `REDIS_URL` di environment lokal dan Vercel untuk mengaktifkan limiter Redis. Untuk endpoint TLS, utamakan skema `rediss://`; bila provider memberi URL `redis://` tetapi mensyaratkan `--tls`, set juga `REDIS_TLS=true`. CA opsional dapat diberikan lewat `REDIS_TLS_CA_PATH` (path file lokal) atau `REDIS_TLS_CA` (isi PEM untuk environment deployment). Koneksi dibuat secara lazy, key limiter di-hash, dan data counter kedaluwarsa otomatis mengikuti window. Jangan commit URL, password, atau file CA privat.

### Fase keamanan 2: MFA TOTP

Pengguna dapat mengatur authenticator TOTP di `/user/security`. Recovery code hanya ditampilkan sekali dan disimpan dalam bentuk hash. Akun Admin akan diarahkan ke setup MFA sebelum dapat membuka `/admin/*`.

Sebelum deploy versi ini, buat backup database dan terapkan perubahan schema. Gunakan cara yang sama dengan yang selama ini dipakai database:

```bash
# Jika database dikelola dengan migration history:
npx prisma7 migrate deploy
# Jika database selama ini memakai db push:
npx prisma7 db push
# Generate client sesudah schema berhasil diterapkan:
npx prisma7 generate
```

SQL migration additive ada di `prisma/migrations/20261228120000_add_totp_mfa`. Jangan deploy source MFA sebelum kolom dan tabel baru tersedia. `APP_ENCRYPTION_KEY` harus sudah disetel dan disimpan permanen; menggantinya tanpa migrasi secret membuat secret MFA/Cloudinary yang sudah terenkripsi tidak dapat dibuka.

### Fase keamanan 3: Vercel

WAF, bot protection, DDoS, sertifikat, serta pengalihan HTTPS berada di dashboard Vercel dan tidak dapat diaktifkan oleh source aplikasi. Ikuti [`docs/security-phase3-vercel.md`](docs/security-phase3-vercel.md), lalu verifikasi status dashboard setelah deploy.

### Fase keamanan 4: backup dan monitoring

Event keamanan dikirim sebagai JSON ke stdout/stderr dengan request ID dan field allowlist. Backup/restore, log retention, log drain, serta alert harus diaktifkan di provider; ikuti [`docs/security-phase4-operations.md`](docs/security-phase4-operations.md).

### Fase keamanan 5: rollout

Terapkan migration dan source bertahap melalui staging, verifikasi smoke test, lalu rollout Production sesuai [`docs/security-phase5-rollout.md`](docs/security-phase5-rollout.md). Jangan menjalankan schema command sebelum memastikan database target.

Di dashboard Vercel, sebaiknya:

1. Pilih region function yang dekat dengan region database (Project Settings → Functions → Region) agar latency query rendah.
2. Aktifkan **Vercel Firewall / WAF** (rate limit per IP/path untuk `/auth/*` dan `/api/*`, Bot Protection, Attack Challenge Mode saat insiden), dan pasang **Spending Cap** agar biaya tetap terkendali.
3. Pastikan database memakai connection pooler (PgBouncer/Neon pooler) dan pantau `Runtime Logs` untuk pesan `database busy`/`temporarily_unavailable`.

### Uji beban sebelum produksi

Gunakan tool ringan berbasis Node.js bawaan ini untuk mengukur latensi lokal atau deployment Preview tanpa dependency tambahan:

```bash
npm run build
npm run preview
# pada terminal lain:
npm run load-test -- --url http://127.0.0.1:4321 --scenario mixed
```

Scenario `pages` hanya menguji `/`, `/tv`, `/movie`, `/short`; `api` menguji list drama dan search; `mixed` menguji semuanya. Opsi bisa diatur lewat `--duration`, `--concurrency`, `--delay-ms`, dan `--timeout-ms`. Tool menampilkan throughput, p50/p95/p99, status HTTP, ukuran respons, serta header cache.

Untuk Vercel Preview milik sendiri, tambahkan `--allow-remote` dan gunakan URL HTTPS Preview. Target remote dibatasi maksimal 10 koneksi paralel dan 30 detik. **Jangan jalankan load test ke Production atau layanan/database yang tidak Anda miliki izinnya**; untuk uji skala tinggi gunakan staging terpisah dengan data dan batas biaya yang dipantau. Uji lokal tidak dapat memvalidasi perilaku edge CDN maupun autoscaling Vercel.

Checklist hasil:

1. Scenario `mixed` selesai tanpa network error atau HTTP 5xx.
2. Scenario `api` boleh menghasilkan HTTP 429 ketika kuota limiter terlampaui; pastikan respons membawa `Retry-After`, bukan error database.
3. Di Vercel Preview, ulangi URL API yang sama dan cek `x-vercel-cache`/response headers serta Function Logs untuk memastikan request cache tidak memicu 5xx.
4. Sebelum promosi ke Production, cocokkan latensi dan jumlah koneksi database dengan kapasitas paket Vercel/database yang dipakai.

Untuk perubahan schema lain yang belum memiliki migration, jalankan `npx prisma7 db push` lalu `npx prisma7 generate` sebelum deploy.

Build Vercel lokal untuk mengecek output: `$env:VERCEL='1'; npm run build` (PowerShell), lalu `.vercel/output/config.json` dan `.vercel/output/functions/_render.func` akan terbentuk. Jangan commit `.env` maupun folder `.vercel`.

## Autentikasi & hak akses

- **Registrasi** — `/auth/register` membuat akun dengan level `Member` (level tidak pernah diambil dari input pengguna). Setelah berhasil diarahkan ke `/auth/login?registered=1`.
- **Masuk** — `/auth/login` memverifikasi email + kata sandi (scrypt), lalu membuat session baru di database. Akun yang mengaktifkan MFA memerlukan kode TOTP atau recovery code sekali pakai; Admin wajib mengaktifkan MFA. Ada opsi "Ingat saya" (30 hari; default 7 hari) dan pembatasan percobaan gagal (8x per 10 menit per IP+email). Admin diarahkan ke `/admin` (atau parameter `next` yang aman); Member diarahkan ke `/`.
- **Keluar** — `POST /auth/logout` menghapus session di database dan cookie `klipx_session`.
- **Session** — token acak 32 byte hanya disimpan di cookie `HttpOnly`, `SameSite=Lax`, `Secure` saat HTTPS; database hanya menyimpan hash SHA-256 token di tabel `session`.
- **Proteksi admin** — `src/middleware.ts` menjaga semua rute `/admin` dan `/admin/*`:
  - belum login → redirect `303` ke `/auth/login?next=<path>`;
  - sudah login tetapi level `Member` → halaman `403 Akses Ditolak`;
  - level `Admin` → diizinkan.
- **Proteksi CSRF** — request non-GET harus berasal dari host yang sama (`Origin` dicocokkan dengan header `Host`/`X-Forwarded-Host`, ditambah cek `Sec-Fetch-Site`). Admin yang sudah login dan membuka `/auth/login` atau `/auth/register` diarahkan ke `/admin`.
- **Pembuatan Admin** — hanya lewat CLI `npm run create-admin` (tidak lewat registrasi publik).
- **Simpan video** — hanya user yang sudah login (Member maupun Admin) yang bisa menyimpan/menghapus simpanan drama ke tabel `short_drama_save` lewat `POST /api/short-dramas/[uuid]/save` (tanpa session → `401`). Data simpanan bersifat per-user dengan unique constraint `(user_uuid, uuid_short_drama)`.
- **Total view** — `POST /api/short-dramas/[uuid]/view` menambah `total_view` drama sebanyak 1, dipanggil otomatis sekali setiap halaman `/short/play` memutar episode aktif.

## Yang bisa dicoba

- **Navigasi tab** — Home, TV, Short, Movie, Music lewat bottom nav; URL hash (`#home`, `#tv`, `#short`, `#movie`, `#music`) ikut berubah sehingga tombol back/forward browser bekerja.
- **Home** — hero slider dengan dots, carousel Siaran TV Langsung, Short Pilihan, dan Movie & Series Populer.
- **TV** — daftar channel live dengan filter kategori (Semua, Nasional, Berita, Olahraga, Hiburan, Musik) dan state kosong.
- **Short** — feed vertikal scroll-snap: suka, simpan, ikuti kreator, bisukan suara, bagikan, dan buka lembar komentar.
- **Movie** — katalog poster dengan filter kategori.
- **Music** — pilih lagu untuk memutar mini player, jeda/lanjut, lagu berikutnya (berputar otomatis), progress bar.
- **Pemutar** — modal pemutar untuk film/series (play/pause, progress tersimulasi, simpan ke Daftar Tonton, bagikan) dan mode live TV (tombol tutup, badge LIVE).
- **Pencarian** — cari berdasarkan judul, kreator, atau genre; routing hasil ke pemutar film, live TV, feed Short, atau memutar lagu.
- **Notifikasi & Profil** — tandai notifikasi dibaca, klik notifikasi membuka konten terkait, lembar profil dengan statistik.
- **KlipX Studio (`/admin`)** — kelola kategori drama, drama pendek, dan episode (CRUD via form POST). Endpoint publik `GET /api/short-dramas` menyajikan data drama dari database.
- **Pemutar Short (`/short/play?drama=<uuid>`)** — feed vertikal per episode dengan tombol **Simpan** (khusus user login; tamu diarahkan ke dialog Masuk/Daftar), statistik **total view** & **total tersimpan** yang ikut ter-update, serta sheet **Daftar Episode** untuk lompat ke episode mana pun.
- **Aksesibilitas & UX** — atribut `aria-*`, fokus terkelola saat overlay buka/tutup, `Escape` menutup overlay, scroll terkunci, `prefers-reduced-motion` dihormati, toast untuk umpan balik aksi.

## Struktur proyek

```
prisma/schema.prisma      model user, session, short_drama_category, short_drama, short_drama_save, short_drama_episode
scripts/create-admin.mjs  CLI pembuat/promotor akun Admin
public/
  images/                 aset gambar lokal (hero, poster, TV, Short, musik)
  favicon.svg
  manifest.webmanifest
src/
  middleware.ts           hidrasi session, proteksi CSRF, guard /admin (Admin-only)
  env.d.ts                tipe App.Locals.user
  components/             potongan UI Astro (Header, BottomNav, *View, PlayerModal, sheet, dll.)
  data/catalog.ts         data katalog statis + helper format & pencarian
  layouts/
    Layout.astro          kerangka HTML halaman utama, meta/OG, font
    AuthLayout.astro      kerangka halaman login/register
    AdminLayout.astro     kerangka panel KlipX Studio (sidebar, chip user, tombol keluar)
  lib/
    auth.ts               hash/verifikasi password, session, cookie, sanitizeNext, throttle login
    prisma.ts             Prisma Client singleton (adapter pg)
    icons.ts              peta ikon SVG inline
  pages/
    index.astro           komposisi halaman + bootstrap skrip
    auth/
      login.astro         halaman masuk
      register.astro      halaman daftar (selalu level Member)
      logout.ts           POST keluar (session dihapus, cookie dibersihkan)
    admin/                dashboard, category-drama, drama, episode (khusus Admin)
    api/
      short-dramas.ts     API publik daftar drama pendek
      short-dramas/[uuid]/
        save.ts           POST simpan/hapus simpanan drama (wajib login)
        view.ts           POST tambah total_view drama
    short/play.astro      pemutar short: statistik view/tersimpan, tombol simpan, daftar episode
  scripts/app.ts          logika klien (router tab, pemutar, musik, Short, komentar, cari, notifikasi)
  styles/global.css       tema, token warna, komponen & state modifier
```

## Catatan

- Desain mengikuti viewport ponsel: lebar aplikasi dibatasi `440px` dan ditengahkan di layar desktop.
- Warna brand `#E50914`, permukaan gelap `#09090B / #121215 / #1E1E22`, font Inter (lokal via `@fontsource-variable/inter`).
- Data katalog di halaman publik (film, channel, lagu, short, notifikasi, komentar) masih dummy dan pemutaran video/audio hanya simulasi visual; data drama pendek & episode yang tampil di `/api/short-dramas` dan panel admin berasal dari database.
- Menu yang belum diimplementasikan (Ubah profil, Daftar Tonton, Unduhan, Pengaturan Akun, Bantuan & Masukan) menampilkan toast.
