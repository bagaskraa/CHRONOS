# Verifikasi backend CHRONOS

## T1 · 26 Desember 2026

Acuan awal `37677e6`, PRD §10, §14 dan §15. Pengujian dibatasi ke lingkungan lokal sesuai arahan tim. Tidak ada koneksi ke proyek cloud.

| Pemeriksaan | Hasil lokal |
|---|---|
| Node 24, Vitest dan PGlite | 466 tes server lulus dalam 6 berkas, termasuk 7 kasus baru |
| Migrasi SQL | Kedua migrasi berhasil diterapkan ke database sementara tanpa koreksi skema |
| Hak akses | Katalog PostgreSQL memeriksa RLS tabel public.agent_*, hak tabel dan kolom anon serta authenticated, dan hak eksekusi RPC kedua peran serta service_role |
| Kontrol negatif | Empat transaksi terisolasi mendeteksi izin baca unggahan, RLS mati, izin RPC publik dan hilangnya izin RPC server. Setiap transaksi dibatalkan |
| Produksi simulasi | Ketika salah satu dari DEMO_SECRET, SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY hilang, AI dibatasi dengan alasan penghitung_belum_siap |

Untuk mengulang, jalankan `npm test -- src/lib/server` dan `npm run typecheck` dari root proyek. Pemeriksaan konfigurasi memakai nilai sintetis. Tes lokal login dan viewer memakai layanan tiruan. Tes REST tiruan memeriksa bentuk panggilan, sementara PGlite mengeksekusi SQL langsung.

## Staging · Belum dijalankan

Gunakan lingkungan uji terpisah dan data sintetis. Ikuti [konfigurasi server](../API-AGEN.md#tugas-pengembang-2). Jangan menyimpan rahasia, token atau data pengguna dalam bukti.

- [ ] Cocokkan riwayat migrasi dengan direktori supabase/migrations, jalankan hanya yang belum diterapkan sesuai urutan dan uji pembacaan kuota melalui REST server.
- [ ] Uji pemilik A dan B dengan sesi berbeda. Pastikan B tidak menerima data A dan tidak dapat mengeksekusi usulannya. Pastikan viewer hanya dapat membaca data pemilik yang ditugaskan.
- [ ] Bandingkan login pemilik, sesi demo sah dan permintaan tanpa identitas. Periksa penolakan tindakan tanpa izin sesuai PRD §15 dan pastikan tidak ada pesanan baru.
- [ ] Buat satu usulan, restart server dan pastikan pemilik masih dapat membacanya. Reset satu skenario, pastikan kuota tidak kembali dan skenario lain tetap utuh.
- [ ] Untuk setiap kasus, catat SHA, waktu WIB, identitas tersamar, status HTTP, hasil yang diharapkan dan aktual serta penanggung jawab. T1 cloud baru lulus setelah seluruh bukti tersedia.
