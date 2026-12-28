# Fase 3 — Kontrol keamanan Vercel

Runbook ini menyiapkan perubahan dashboard. Ia **tidak mengaktifkan** WAF, bot protection, TLS, atau DDoS protection dengan sendirinya. Terapkan pada project Vercel yang benar, lalu catat hasilnya di checklist.

## 1. HTTPS dan sertifikat

- Di **Project → Settings → Domains**, pastikan domain production dan seluruh custom domain berstatus valid dengan sertifikat TLS aktif.
- Aktifkan pengalihan HTTP → HTTPS untuk semua domain. Pastikan domain lama juga diarahkan ke canonical HTTPS, bukan tetap menyajikan halaman melalui HTTP.
- HSTS saat ini disetel aplikasi pada request HTTPS. `includeSubDomains` hanya aman bila **semua** subdomain memakai HTTPS; jangan menambahkan domain ke HSTS preload sebelum memeriksa seluruh subdomain dan kebijakan rollback.
- Setelah deploy, cek respons halaman dan API untuk `Strict-Transport-Security`, dan pastikan pengujian dilakukan pada domain HTTPS.

## 2. Vercel Firewall / WAF

Di **Project → Firewall**, aktifkan firewall dan buat aturan bertahap:

| Prioritas | Path | Tindakan awal |
|---|---|---|
| 1 | `/auth/login`, `/auth/register`, `/auth/reset` | Rate limit per IP; challenge hanya pada trafik mencurigakan agar form normal tidak terganggu. |
| 2 | `/api/search` | Rate limit per IP; hindari interactive challenge pada request JSON. |
| 3 | `/api/short-dramas` | Rate limit per IP; pertahankan cache publik untuk request valid. |
| 4 | `/api/short-dramas/*/view` | Rate limit POST per IP; jangan cache mutation. |
| 5 | `/api/short-dramas/*/save` | Rate limit POST; endpoint tetap membutuhkan session aplikasi. |
| 6 | Admin endpoints | Batasi login/admin sesuai kebutuhan operasional; jangan membuat rule yang dapat mengunci semua admin tanpa jalur pemulihan. |

Nilai aplikasi saat ini (batas backend) adalah login 8 per 10 menit per IP+email dan 40 per IP, reset 3 per email dan 10 per IP per 10 menit, search 60/menit, daftar drama 120/menit, view 30/menit, save 60/menit. Aturan WAF per-IP harus dituning terhadap pola trafik nyata dan jangan lebih rendah dari kebutuhan normal; WAF dan limiter backend memiliki key yang berbeda.

Aktifkan pencatatan event firewall. Jalankan dalam mode observasi/log terlebih dahulu bila tersedia, tinjau false positive, baru gunakan block/challenge. Jangan menantang setiap request API karena dapat merusak respons JSON dan pemutar.

## 3. DDoS dan bot protection

- Pastikan proteksi DDoS platform Vercel aktif untuk plan/project yang dipakai; source aplikasi tidak dapat mengonfirmasi status ini.
- Aktifkan bot protection/managed challenge pada rute auth dan trafik otomatis yang mencurigakan. Pertahankan allowlist yang sempit untuk bot yang memang dibutuhkan.
- Gunakan Attack Challenge Mode hanya saat insiden atau setelah mengecek dampak ke API, media player, dan crawler yang sah.
- Atur alert firewall dan spending/billing limit sesuai fitur plan.

## 4. Verifikasi pascadeploy

1. Uji domain HTTPS dan pastikan HTTP diarahkan ke HTTPS.
2. Pastikan login, reset password, pencarian, list drama, save, dan view tetap berfungsi.
3. Buat request rate-limit di staging; pastikan WAF memblokir/challenge sesuai rule dan backend masih mengembalikan `429` dengan `Retry-After` ketika kuota aplikasi tercapai.
4. Tinjau Firewall Events dan Function Logs untuk false positive, HTTP 5xx, dan lonjakan request.
5. Simpan screenshot/export rule dan tanggal review internal; jangan simpan credential di repo.

## Status

- Konfigurasi source mengirim beberapa security headers, HSTS bersyarat, dan memiliki limiter backend.
- **WAF, DDoS, bot protection, sertifikat, redirect HTTPS, dan alert Vercel perlu dikonfirmasi di dashboard.** Belum ada bukti dari repo bahwa setting dashboard tersebut telah diterapkan.
