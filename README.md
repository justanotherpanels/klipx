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
2. Tambahkan environment variable **`DATABASE_URL`** di Vercel → Project Settings → Environment Variables (pilih Production, Preview, Development), lalu **redeploy** (perubahan env tidak berlaku pada deployment lama). Aplikasi juga menerima `POSTGRES_URL`, `PRISMA_DATABASE_URL`, atau `DATABASE_URL_POOLED` dengan format `postgres://`/`postgresql://`. Tanpa env database, route dinamis akan gagal 500; cek Vercel → Deployments → Functions/Runtime Logs untuk pesan `DATABASE_URL belum diatur`.
3. Bila sebelumnya pernah mengubah Output Directory ke `dist`, kembalikan ke default — serverless function Vercel ada di `.vercel/output`, bukan `dist`.
4. Node.js 20.19+ (Vercel default 22.x sudah memenuhi syarat Prisma 7).
5. Set `APP_ENCRYPTION_KEY` pada environment lokal/deployment untuk mengenkripsi secret integrasi sebelum menyimpan konfigurasi. Buat key 32-byte dengan `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`; simpan sebagai secret dan jangan commit nilainya.

Setelah schema Prisma berubah, jalankan `npx prisma7 db push` lalu `npx prisma7 generate` sebelum deploy.

Build Vercel lokal untuk mengecek output: `$env:VERCEL='1'; npm run build` (PowerShell), lalu `.vercel/output/config.json` dan `.vercel/output/functions/_render.func` akan terbentuk. Jangan commit `.env` maupun folder `.vercel`.

## Autentikasi & hak akses

- **Registrasi** — `/auth/register` membuat akun dengan level `Member` (level tidak pernah diambil dari input pengguna). Setelah berhasil diarahkan ke `/auth/login?registered=1`.
- **Masuk** — `/auth/login` memverifikasi email + kata sandi (scrypt), lalu membuat session baru di database. Ada opsi "Ingat saya" (30 hari; default 7 hari) dan pembatasan percobaan gagal (8x per 10 menit per IP+email). Admin diarahkan ke `/admin` (atau parameter `next` yang aman); Member diarahkan ke `/`.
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
