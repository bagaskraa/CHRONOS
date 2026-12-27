# Verifikasi backend CHRONOS

## T1 · 26 Desember 2026

Acuan awal `37677e6`, PRD §10, §14 dan §15. Pengujian dibatasi ke lingkungan lokal sesuai arahan tim. Tidak ada koneksi ke proyek cloud.

| Pemeriksaan | Hasil lokal |
|---|---|
| Node 24, Vitest dan PGlite | 466 tes server lulus dalam 6 berkas, termasuk 7 kasus baru |
| Migrasi SQL | Kedua migrasi berhasil diterapkan ke database sementara tanpa koreksi skema |
| Hak akses | Katalog PostgreSQL memeriksa RLS tabel public.agent_*, hak tabel dan kolom anon serta authenticated, dan hak eksekusi RPC kedua peran serta service_role |
| Kontrol negatif | Empat transaksi terisolasi mendeteksi izin baca unggahan, RLS mati, izin RPC publik dan hilangnya izin RPC server. Setiap transaksi dibatalkan |
| Produksi simulasi | Ketika salah satu dari DEMO_SECRET, SUPABASE_URL dan SUPABASE_SECRET_KEY hilang, AI dibatasi dengan alasan penghitung_belum_siap |

Untuk mengulang, jalankan `npm test -- src/lib/server` dan `npm run typecheck` dari root proyek. Pemeriksaan konfigurasi memakai nilai sintetis. Tes lokal login dan viewer memakai layanan tiruan. Tes REST tiruan memeriksa bentuk panggilan, sementara PGlite mengeksekusi SQL langsung.

## Cloud · 27 Desember 2026, 20.30–20.40 WIB

Pelaksana Codex, HEAD `c8d42da` dengan perubahan lokal untuk kunci Supabase baru (467 tes server lulus sebelum pengujian cloud). Tim mengizinkan proyek CHRONOS berlabel PRODUCTION sebagai lingkungan uji. Auth, REST dan PostgreSQL asli. Handler backend dijalankan lokal dalam proses Node 24 dengan model tiruan. URL publik Next.js, email dan LLM asli di luar uji ini.

| Pemeriksaan | Harapan dan hasil |
|---|---|
| Skema | Sebelum pemasangan, katalog public memuat nol relasi dan fungsi agent_*, tanpa tabel histori migrasi. SQL Editor menjalankan 20261225000000_agent lalu 20261226000000_unggahan dalam satu transaksi. Sesudahnya 7/7 tabel dengan RLS aktif, 21 RPC dapat dijalankan service_role, nol hak CRUD tabel dan EXECUTE RPC untuk anon/authenticated. |
| REST | agent_read_quota dan agent_upload berubah dari 404 menjadi 200 dengan secret. Dengan publishable tanpa sesi, agent_run dan agent_read_quota ditolak 401 (42501). Auth user tanpa sesi ditolak 401. |
| Login dan isolasi | A, B, viewer login 200. Viewer membaca S1 dan S2 A (200), tidak bisa membaca run demo (404), eksekusi ditolak 403. B, sesi demo lain dan tanpa sesi mendapat 404 saat membaca atau menjalankan run A. Demo bisa membaca run sendiri (200). |
| Persetujuan | Pemilik tanpa persetujuan ditolak 403. Dalam uji terpisah, keputusan tanpa cookie dan dari sesi demo lain ditolak 404, usulan tetap pending dan nol pesanan. Tujuan kendali tercapai, kode respons berbeda dari PRD §15 yang meminta 401/403. API-AGEN mendokumentasikan 404 untuk menyembunyikan keberadaan run. Selaraskan kontrak sebelum menyatakan kepatuhan penuh. |
| Persistensi | Proses Node baru membaca usulan S1 pending (200). Reset S1 (200) membuat run S1 tidak tersedia (404), S2 tetap terbaca (200), sisa kuota 3 → 3. |

Catatan operasional: SQL Editor tidak mencatat versi CLI secara otomatis. Sebelum db push berikutnya, cocokkan objek dan rekonsiliasi kedua versi sebagai applied melalui CLI. Jangan jalankan ulang CREATE. Dua putaran membuat enam akun sintetis berawalan chronos-t1- dengan kata sandi acak yang tidak disimpan. Putaran awal mengharapkan cookie dari Twin, putaran kedua menggunakan start untuk membuat sesi demo. Akun serta sebagian data dan penghitung tes masih ada.

## Checklist untuk pengujian ulang di staging terpisah

Gunakan lingkungan uji terpisah dan data sintetis. Ikuti [konfigurasi server](../API-AGEN.md#tugas-pengembang-2). Jangan menyimpan rahasia, token atau data pengguna dalam bukti.

- [ ] Cocokkan riwayat migrasi dengan direktori supabase/migrations, jalankan hanya yang belum diterapkan sesuai urutan dan uji pembacaan kuota melalui REST server.
- [ ] Uji pemilik A dan B dengan sesi berbeda. Pastikan B tidak menerima data A dan tidak dapat mengeksekusi usulannya. Pastikan viewer hanya dapat membaca data pemilik yang ditugaskan.
- [ ] Bandingkan login pemilik, sesi demo sah dan permintaan tanpa identitas. Periksa penolakan tindakan tanpa izin sesuai PRD §15 dan pastikan tidak ada pesanan baru.
- [ ] Buat satu usulan, restart server dan pastikan pemilik masih dapat membacanya. Reset satu skenario, pastikan kuota tidak kembali dan skenario lain tetap utuh.
- [ ] Untuk setiap kasus, catat SHA, waktu WIB, identitas tersamar, status HTTP, hasil yang diharapkan dan aktual serta penanggung jawab. T1 cloud baru lulus setelah seluruh bukti tersedia.
