# Fase 5 — Rollout dan verifikasi keamanan

Checklist ini mengatur urutan penerapan fase keamanan. Jangan menjalankan perintah schema sebelum memastikan target environment; perintah Prisma memakai konfigurasi dan environment lokal yang aktif.

## Sebelum rollout

- [ ] Jadwalkan perubahan dan tunjuk pemilik deploy serta pemulihan.
- [ ] Buat backup database dan pastikan prosedur restore staging tersedia.
- [ ] Rotasi kredensial Redis yang pernah terekspos di percakapan; perbarui secret store lokal/Vercel, lalu uji koneksi tanpa menampilkan URL/password di log.
- [ ] Pastikan `APP_ENCRYPTION_KEY` tersedia di Preview/Production, nilainya stabil, dan memiliki salinan pemulihan yang dibatasi aksesnya. Jangan mengganti key yang sudah dipakai untuk data terenkripsi.
- [ ] Pastikan koneksi database deployment mengarah ke environment yang dimaksud. Jangan mencetak `.env` atau connection string untuk memeriksanya.
- [ ] Verifikasi WAF/TLS, backup, log retention, dan alert berdasarkan checklist fase 3 dan 4; tandai yang belum diterapkan sebagai risiko terbuka.

## Urutan penerapan

1. Terapkan schema dan kode terlebih dahulu di database/deployment staging.
2. Pilih **satu** cara sesuai riwayat database:
   - Bila migration history proyek aktif dan lengkap: tinjau migration baru, lalu `npx prisma7 migrate deploy`.
   - Bila database dikelola dengan `db push`: tinjau schema diff pada target staging, lalu `npx prisma7 db push`.
3. Generate Prisma Client dengan `npx prisma7 generate` (build production juga menjalankan `prebuild`).
4. Deploy source ke Preview/staging. Jangan melanjutkan bila migration, build, atau health check gagal.
5. Jalankan smoke test di bawah dan periksa Runtime Logs/Firewall Events.
6. Untuk Production, ulangi backup dan pemeriksaan target database, terapkan schema dengan workflow yang sama, kemudian deploy source.
7. Setelah deploy, lakukan smoke test singkat dan amati error/alert selama jendela pemantauan yang ditentukan tim.

**Catatan:** migration MFA additive. Rollback aplikasi sebaiknya dilakukan dengan deploy versi source sebelumnya; jangan menghapus kolom/tabel MFA sebagai bagian dari rollback cepat. Jangan menjalankan `db push` hanya untuk mencoba rollback karena dapat mengubah schema yang sudah dipakai.

## Smoke test

- [ ] Halaman utama dan akun dapat dibuka melalui HTTPS; HTTP dialihkan ke HTTPS.
- [ ] Login akun tanpa MFA tetap berfungsi.
- [ ] Pengguna dapat mulai enrollment TOTP, memverifikasi kode, dan mengaktifkan MFA.
- [ ] Recovery code yang baru diterbitkan dapat dipakai sekali; pemakaian ulang ditolak.
- [ ] Login MFA menerima TOTP/recovery code valid dan menolak kode invalid.
- [ ] Menonaktifkan MFA dan membuat ulang recovery code meminta password serta faktor kedua.
- [ ] Admin tanpa MFA diarahkan ke `/user/security`; admin dengan MFA dapat membuka `/admin`.
- [ ] Password change memerlukan password lama dan mencabut session lama.
- [ ] Login, reset password, search, short-drama list/view/save tetap berfungsi; limiter memberikan status `429`/`Retry-After` saat batas tercapai.
- [ ] Response menyertakan `X-Request-ID`; event log JSON tidak memuat password, token, email, kode TOTP, atau recovery code.
- [ ] Tidak ada lonjakan 5xx, `request.overloaded`, kegagalan koneksi DB, atau false positive firewall.

Untuk uji kode lokal:

```bash
npm run check
node --experimental-strip-types --test tests/*.test.ts
npm run build
```

Build lokal menjalankan `prisma7 generate`, tetapi tidak menerapkan migration ke database. Jangan menjalankan tes beban berat terhadap Production.

## Rollback dan penutupan

- Jika source gagal setelah schema additive diterapkan, rollback source ke deployment sebelumnya; pertahankan kolom/tabel tambahan.
- Jika schema gagal diterapkan, hentikan rollout dan jangan deploy source MFA. Periksa migration/provider log dan pulihkan melalui prosedur provider yang telah diuji.
- Bila admin terkunci dari dashboard, gunakan sesi akun admin yang sah dan `/user/security`; jangan menonaktifkan guard lewat patch darurat tanpa review.
- Catat versi deployment, hasil smoke test, status backup/alert, dan item yang masih menunggu akses dashboard. Jangan mencatat secret atau kode recovery.
