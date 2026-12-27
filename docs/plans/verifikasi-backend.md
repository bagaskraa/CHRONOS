# Verifikasi backend CHRONOS

## Verifikasi setelah review PR #7

Acuan `c5016a3` termasuk briefing PR #6. Node 24 meluluskan 2.218 tes di 35 berkas, ESLint, TypeScript dan build produksi. Agen S1 menunggu persetujuan dan evaluasi tiruan lulus 10/10. PostgreSQL 16 menerapkan enam migrasi dan lulus empat pemeriksaan konkurensi serta eskalasi. Tes memori dan SQL memverifikasi satu kuota untuk empat percobaan, REWIND setelah eskalasi dan penerimaan webhook terlambat. Stok memakai ml, g atau pcs sesuai satuan usulan.

Di Supabase Cloud CHRONOS, SQL Editor memeriksa lima versi dan definisi fungsi lama sebelum menerapkan `20270101000000_escalate_outbox`. Hak EXECUTE tetap terbatas untuk server di antara role API. Pengujian menggunakan satu UUID acak dalam subtransaksi yang dibatalkan. Klaim pada menit 14 kosong, menit 15 hanya untuk eskalasi dengan attempts tetap 1, dan klaim kedua kosong. Enam versi dan indeks `agent_unresolved` terkonfirmasi. REST mengembalikan antrean kosong dengan Secret Key dan menolak Publishable Key (401). Tidak ada worker live atau pengiriman email. Pengujian penjadwal hosting dan penyedia eksternal tetap tertunda.

## T2–T6 lokal · 27 Desember 2026

Uji ulang sebelum PR dengan Node 24.24.0 pukul 21.12 WIB (awal Vitest) meluluskan 2.063 tes dalam 33 berkas selama 150,50 detik. ESLint, TypeScript dan build produksi lulus. PostgreSQL 16 menerapkan lima migrasi dan lulus kedua urutan persetujuan versus revisi serta perebutan satu pekerjaan oleh dua worker. S1 menunggu persetujuan dan evaluasi model tiruan lulus 10/10. Pengujian ini tidak mengirim email.

Versi aplikasi `874bca4`. Hanya lingkungan lokal. Perubahan T2–T5 belum terpasang di Supabase. Bukti T1 di bawah berlaku untuk versi sebelumnya.

| Tahap | Hasil |
|---|---|
| T2 | PostgreSQL 16 menerapkan lima migrasi pada database kosong. Dua koneksi independen berlomba mengambil keputusan atas usulan yang sama. Saat persetujuan menang, penggantian ditolak. Saat penggantian menang, persetujuan lama ditolak. Tersisa tepat satu usulan aktif pada kedua urutan. |
| T3 | Tes mencakup ambang harga 5%, batas biaya, stok terakhir, pemasok mundur dan stok web tanpa konfirmasi. Kontrol tersedia melalui API dan klien TypeScript. |
| T4 | Dua koneksi PostgreSQL mengklaim pekerjaan yang sama. Hasilnya satu klaim dan satu percobaan. Worker lokal dengan server tiruan mengirim satu POST terautentikasi. Tes mencakup respons commit hilang, retry 1/5/15 menit, webhook dan penghentian pengiriman ulang saat hasil ambigu. |
| T5 | Uji PostgreSQL lokal memaksa penulisan audit gagal untuk pembatalan dan reset. Pesanan, anggaran serta antrean tetap utuh. Webhook lama tidak memunculkan kembali data setelah reset. |
| T6 | Simulasi S1 menghasilkan usulan 2 L seharga Rp40.000 dan menunggu izin. Evaluasi dasar dengan model tiruan lulus 10/10. Dalam 20 pengukuran mesin hitung S1 tanpa pembuatan dataset, median 1,55 ms, p95 7,18 ms, maksimum 18,23 ms. Laba cabang A/B/C/D sebesar Rp17/19/18/26 juta per bulan. |

Pengujian akhir pukul 21.01 WIB lulus 2.063/2.063 tes dari 33 berkas (124,13 detik). ESLint, pemeriksaan TypeScript serta build produksi lulus. Dengan layanan eksternal dinonaktifkan di localhost, Twin, Shop, Monitor, Audit dan stream agen merespons 200. Stream mencapai event done. Worker tanpa token menerima 401 dan worker dengan token tetapi tanpa layanan terkonfigurasi menerima 503 sesuai harapan.

### Cara mengulang

1. Gunakan Node 24. Jalankan `npm run lint`, `npm run typecheck`, `npm test` dan `npm run build`.
2. Untuk uji dua koneksi, gunakan Docker Desktop dengan context lokal `desktop-linux` dan image `postgres:16-alpine` yang sudah tersedia. Jalankan `node scripts/test-postgres.mjs`. Skrip membuat kontainer sementara dengan jaringan dinonaktifkan dan menghapusnya setelah tes.
3. Jalankan `npm run agent -- S1` dan `npm run eval -- --tiruan`. Jangan menggunakan opsi model asli untuk pemeriksaan lokal ini.

### Batas verifikasi

Respons keputusan tanpa sesi dan lintas sesi kini diuji lokal sebagai 401 dan 403. Pembacaan lintas pemilik tetap 404. Pengujian dua koneksi lokal belum memverifikasi konfigurasi staging. Durasi LLM asli, pengiriman dan webhook Resend asli, penjadwal hosting, interaksi empat layar, video dan akses publik belum diuji. Halaman utama masih berupa judul dan slogan. Gate 1 dan Gate 2 belum dapat dinyatakan lulus.

## Sinkronisasi Supabase Cloud CHRONOS · main (PRODUCTION)

Pelaksana Codex, acuan `00d7b5b`. Setelah uji lokal PostgreSQL 16, SQL Editor memeriksa isi 21 fungsi T1 dan riwayat kosong. Dalam satu transaksi, dua versi awal dicatat tanpa menjalankan ulang SQL dan tiga migrasi berikut diterapkan berurutan.

| Versi | Hasil |
|---|---|
| `20261225000000_agent`, `20261226000000_unggahan` | Versi dan nama tercatat, kolom statements kosong |
| `20261227000000_audit_replace` | Revisi dan persetujuan usulan lulus |
| `20261229000000_order_outbox` | Order pertama menghasilkan `created`, pengulangan menghasilkan `existing` |
| `20261231000000_reset_rewind` | Undo membatalkan antrean. Reset menyimpan bukti audit dan menyembunyikan riwayat generasi lama |

Uji transaksi memakai role `service_role` dan pemilik sintetis acak. Subtransaksi dibatalkan dan keberadaan sisa data diperiksa sebelum commit. Setelah commit, lima versi tercatat, tabel outbox dan audit kosong, RLS aktif pada 9/9 tabel. Role anon dan authenticated tidak memiliki akses CRUD ke tabel maupun EXECUTE ke 33 fungsi aplikasi termasuk fungsi trigger.

Melalui REST, Secret Key memperoleh HTTP 200 untuk pembacaan audit dan outbox. Publishable Key memperoleh HTTP 200 untuk pengaturan Auth dan HTTP 401 (42501) untuk RPC audit serta tabel audit dan outbox. Worker tidak dijalankan dan tidak ada email yang dikirim. Verifikasi ini belum mencakup deployment aplikasi.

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

Riwayat kedua versi T1 sudah direkonsiliasi dalam sinkronisasi di atas. Jangan jalankan ulang CREATE. Dua putaran T1 membuat enam akun sintetis berawalan chronos-t1- dengan kata sandi acak yang tidak disimpan. Putaran awal mengharapkan cookie dari Twin, putaran kedua menggunakan start untuk membuat sesi demo. Pembersihan akun, data dan penghitung T1 belum diverifikasi.

## Checklist untuk pengujian ulang di staging terpisah

Gunakan lingkungan uji terpisah dan data sintetis. Ikuti [konfigurasi server](../API-AGEN.md#tugas-pengembang-2). Jangan menyimpan rahasia, token atau data pengguna dalam bukti.

- [ ] Cocokkan riwayat migrasi dengan direktori supabase/migrations, jalankan hanya yang belum diterapkan sesuai urutan dan uji pembacaan kuota melalui REST server.
- [ ] Uji pemilik A dan B dengan sesi berbeda. Pastikan B tidak menerima data A dan tidak dapat mengeksekusi usulannya. Pastikan viewer hanya dapat membaca data pemilik yang ditugaskan.
- [ ] Bandingkan login pemilik, sesi demo sah dan permintaan tanpa identitas. Periksa penolakan tindakan tanpa izin sesuai PRD §15 dan pastikan tidak ada pesanan baru.
- [ ] Buat satu usulan, restart server dan pastikan pemilik masih dapat membacanya. Reset satu skenario, pastikan kuota tidak kembali dan skenario lain tetap utuh.
- [ ] Untuk setiap kasus, catat SHA, waktu WIB, identitas tersamar, status HTTP, hasil yang diharapkan dan aktual serta penanggung jawab. T1 cloud baru lulus setelah seluruh bukti tersedia.
