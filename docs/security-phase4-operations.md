# Fase 4 — Backup, pemulihan, dan monitoring

Dokumen ini adalah runbook operasi. Pengaturan backup, retention, log drain, dan alert berada di provider dan **belum aktif hanya dengan menambahkan dokumen ini**.

## Backup dan restore database

1. Di dashboard provider PostgreSQL, aktifkan managed backup/snapshot dan point-in-time recovery bila tersedia.
2. Tetapkan RPO/RTO yang sesuai kebutuhan bisnis, retention, enkripsi backup at-rest, dan akun/role khusus untuk restore.
3. Pastikan backup berada di akun/project terpisah bila provider mendukungnya. Batasi siapa yang dapat membaca, menghapus, atau mengunduh backup.
4. Buat backup sebelum migration Prisma, termasuk migration MFA, dan sebelum perubahan skema besar.
5. Jadwalkan restore drill ke database staging terisolasi. Verifikasi schema, jumlah record, login/session, dan kemampuan aplikasi membaca secret terenkripsi.
6. Jangan simpan dump, backup, atau kredensial di repo, log, artifact build, atau direktori publik.

**Status:** repo tidak mengonfigurasi backup provider dan tidak menjalankan restore otomatis. Pemilik database harus mengaktifkan, memantau keberhasilan, dan menguji restore.

## Logging dan alert

Aplikasi menulis event JSON ke stdout/stderr. Middleware memberi `X-Request-ID`; event yang dipilih mencakup login sukses/gagal/rate-limit, registrasi, reset password, CSRF block, akses admin yang ditolak, MFA settings, overload, dan kegagalan aplikasi. Logger hanya menerima field allowlist dan tidak menulis password, token, alamat email, atau body request.

Di Vercel:

1. Pastikan Runtime Logs menyimpan event sesuai retention yang dibutuhkan; gunakan Log Drain/SIEM bila butuh penyimpanan lebih panjang.
2. Buat alert untuk HTTP 5xx, `request.overloaded`, `rate-limit.redis-fallback`, kegagalan koneksi DB, kenaikan `auth.login.rate-limited`/`csrf.blocked`, dan event perubahan MFA.
3. Buat alert terpisah untuk kegagalan backup, penggunaan storage/egress, serta perubahan konfigurasi firewall.
4. Batasi akses ke log drain dan dashboard. Tinjau bahwa event tidak mengandung credential atau PII sebelum mengirim ke provider eksternal.
5. Uji alert dengan event staging yang aman; jangan membuat banjir request atau uji beban di Production.

## Checklist review

- [ ] Backup otomatis dan retention dikonfirmasi di provider database.
- [ ] Backup dienkripsi dan akses dibatasi.
- [ ] Restore drill staging berhasil, dengan tanggal dan pemilik tercatat.
- [ ] Runtime logs dan retention dikonfirmasi di Vercel.
- [ ] Alert 5xx, overload, DB/Redis fallback, auth abuse, dan backup failure dikonfigurasi.
- [ ] Log drain/SIEM (jika dipakai) tidak menerima secret atau data pribadi yang tidak diperlukan.
