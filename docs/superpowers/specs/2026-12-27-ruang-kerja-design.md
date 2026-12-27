# CHRONOS | Beranda personal dan empat ruang kerja

27 Desember 2026 · Usulan implementasi pada feat/ui-ux · Acuan PRD §6 dan §13, Design.md §1–7, serta API-AGEN.md

## Tujuan dan pilihan tim

Pemilik satu kedai bisa mulai dari keluhan, menemukan pekerjaan yang tersedia, dan melanjutkan pekerjaan lama tanpa mengulang data. Pengguna mengerti apa yang diperiksa, bukti apa yang mendukung kesimpulan, dan apa yang berubah jika menyetujui tindakan.

## Pendekatan yang dibandingkan

- Dashboard di awal memudahkan pengecekan angka tetapi meminta target sebelum masalah diketahui.
- Chat universal memudahkan pertanyaan bebas tetapi menyembunyikan kemampuan dan mencampur konteks.
- Tim memilih beranda personal dengan empat ruang percakapan terpisah berdasarkan **modul bisnis**. Satu identitas CHRONOS, satu data usaha, satu konfigurasi LLM. Pengguna memilih pekerjaan. Agen memilih langkah di dalamnya. Berpindah ruang memerlukan pilihan pengguna. Komprominya satu klik tambahan saat mengalihkan tugas.

## Perjalanan pengguna

1. Tombol Buka Aplikasi di landing menuju pintu masuk. Bila akun tersedia, pengguna yang belum masuk melihat Masuk, Daftar dan Coba data contoh. Pengguna terautentikasi langsung melanjutkan. Tanpa konfigurasi akun, jalur demo tetap terbuka dan berlabel. Tautan lama ke halaman detail tetap sah dan mengikuti hak akses server.
2. Pengguna baru disambut dengan simbol asli dan pertanyaan “Apa yang ingin kamu periksa di kedaimu?” Pilihan memakai WELCOME yang ada, termasuk “Belum tahu”. Sediakan jalur ke empat pekerjaan, unggah data sendiri, atau coba contoh. Pemilihan masalah tidak otomatis menjalankan analisis berbayar. Jangan tampilkan angka S1 sebagai fakta usaha baru.
3. Minta satu berkas yang relevan, jelaskan manfaatnya dan tampilkan templat. Gunakan guideUpload untuk urutan dan syarat minimum. Sediakan unggah sekaligus dan “Belum punya data” menuju contoh berlabel. Berkas dipilih sampai syarat minimum terpenuhi, lalu divalidasi bersama oleh server. Jangan mengaku sudah membaca file sebelum validasi. Pertahankan input saat gagal, tampilkan baris bermasalah, dan lanjutkan ke pekerjaan asal setelah berhasil. Data yang sudah cukup tidak diminta ulang. Jangan menyatakan bahan yang tak diketahui bernilai nol.
4. Pengguna kembali melihat beranda dengan nama usaha, periode, penanda contoh atau unggahan, temuan terbaru, empat pilihan, serta daftar percakapan terakhir per usaha. Jika belum ada temuan, prioritaskan pilihan pekerjaan. Nama akun hanya ditampilkan bila tersedia. Pengguna bisa membuka Ringkasan kapan saja tanpa chat.
5. Satu ruang punya tombol Percakapan baru, riwayat, kolom pesan, pilihan contoh, aktivitas langsung dan hasil sesuai modul. Kirim, hentikan, ulangi setelah gagal, buka sumber dan lanjutkan pekerjaan harus berfungsi. Tampilkan mode aktual termasuk peralihan ke aturan saat layanan gagal. Pindah halaman tidak boleh mengaitkan respons terlambat ke ruang lain.
6. Setelah analisis, tampilkan hasil di ruang aktif. Buka perbandingan penuh di Ruang Keputusan dan tautkan ringkasan hasil dari dashboard. Laporan berisi pertanyaan, tanggal, data dan versi, bukti, asumsi, simulasi bila ada, risiko, usulan dan status pelaksanaan. Gunakan hasil tersimpan tanpa meminta LLM membuat ulang angka. Tampilkan laporan yang sama saat sesi dibuka kembali.
7. Persetujuan, penolakan, revisi, eksekusi, pemantauan dan pemulihan tetap memakai alur Pusat Kendali. Tampilkan biaya, penerima, dan batas pemulihan. Pesan percakapan tidak memberi izin.

## Empat pekerjaan

| Label utama | Modul | Pembuka dan hasil pertama |
|---|---|---|
| Investigasi bisnis | BLACKBOX | “Apa yang berubah di kedaimu?” Tampilkan dugaan berurutan, bukti dan data yang kurang. |
| Cari pemasok | DOPPELGANGER | “Bahan apa yang ingin dibandingkan?” Gunakan bahan di data kedai. Tampilkan biaya setara, sumber, mutu yang belum teruji dan status pencarian. Jika tak ada kandidat, tawarkan perbaikan data. |
| Simulasi strategi | CHRONOS | “Strategi apa yang ingin kamu coba?” Target dan batas muncul saat diperlukan. Bandingkan kondisi awal dan cabang dengan rentang serta asumsi. |
| Uji risiko | DOMINO | “Strategi mana yang perlu diuji?” Pilih hasil tersimpan dan ubah asumsi gangguan. Tanpa cabang tersedia, tawarkan membuat simulasi, lalu kembali ke uji risiko. Tampilkan dampak dan batas terlampaui. |

ECHO menyediakan preferensi yang dikonfirmasi pemilik per usaha. REWIND tetap di riwayat tindakan dengan pratinjau dan konfirmasi. Keduanya tidak punya ruang chat sendiri. Modul tambahan tidak perlu mendapat menu baru.

## Keputusan implementasi yang diusulkan

- Tambahkan /beranda dan /ruang/[modul] memakai Shell dan satu komponen ruang bersama. Pertahankan /twin sebagai Ringkasan, /data, /keputusan, /kontrol dan /etalase. Akses laporan melalui beranda, hasil dan riwayat. Pertahankan jalur simulasi lama lewat tindakan eksplisit. Form target lengkap tidak muncul saat sambutan.
- Pertahankan identitas di docs/Design.md. Logo asli, font dan variabel warna yang sama, aksen terracotta, latar putih hangat, ikon garis, tema gelap. Pakai judul pekerjaan dalam bahasa Indonesia. Desktop memakai kolom percakapan dan bukti berdampingan. Pada lebar sampai 980 px susun satu kolom, navigasi bawah, pintasan percakapan dan hasil. Kolom pesan tidak menutupi konten atau tombol saat keyboard terbuka. Gunakan fokus keyboard, status yang dibacakan dan reduced motion.
- Gunakan briefing, monitor, audit, status persetujuan dan data snapshot untuk pengingat dalam aplikasi saat dibuka, saat kembali fokus dan setelah perubahan. Prioritaskan tindakan yang perlu ditinjau, evaluasi jatuh tempo, lalu temuan dengan bukti. Satu per kejadian, hilangkan setelah selesai. Klik membuka konteks yang benar. Tidak ada panggilan LLM hanya karena beranda dibuka.
- Simpan profil onboarding, preferensi dan indeks sesi di penyimpanan server yang ada, dengan dukungan penyimpanan memori untuk demo dan SQL untuk akun. Pisahkan menurut pemilik dari server, usaha, modul dan ID sesi. Kaitkan analisis, revisi dan pesan berikutnya ke sesi asal. Sesi baru tidak mewarisi riwayat atau usulan sesi terakhir. Baca ulang hak akses saat melanjutkan. Pertahankan perilaku data lama tanpa menebak modul dari judul. Reset usaha membersihkan indeks terkait. Token persetujuan tetap terbatas pada tab sesuai kontrak saat ini. Sesi lama tanpa token hanya bisa ditinjau atau meminta usulan baru.
- Perluas klien dan kontrak server secara kompatibel. Awal sesi membawa modul eksplisit, arahan sesuai tujuan dan pilihan alat relevan termasuk alat prasyarat. Lanjutan memakai modul tersimpan. Pertahankan pemeriksaan backend, kuota, batas riwayat, mode terbatas dan pembatalan. Tidak ada pemilihan modul oleh LLM. Laporkan aktivitas berdasarkan event asli. Bila layanan hanya mampu memberi hasil parsial, beri label keterbatasannya.
- “Lanjutkan ke…” membuka pratinjau dengan bahan atau cabang, asumsi dan sumber. Setelah dipilih, buat sesi tujuan dengan referensi hasil tervalidasi dari usaha yang sama. Jangan menyalin chat, keputusan atau izin lama. Data versi lama diberi tanda dan perlu dihitung ulang sebelum tindakan.
- Detail struktur tabel, pemecahan komponen dan indeks kueri diserahkan ke pelaksana. Ukur token dari usage pada skenario setara sebelum menyatakan penghematan.

## Kontrak yang perlu diubah

- Panduan CSV saat ini membutuhkan penjualan, resep, pembelian dan biaya tetap. Limbah opsional. Sampaikan jumlah berkas wajib sejak awal tanpa membuka seluruh formulir. Simpan pilihan keluhan dan tujuan navigasi, jangan menyimpan file mentah dalam riwayat pesan.
- Pencarian pemasok di tools.ts saat ini mensyaratkan target laba. Untuk Cari pemasok, izinkan pencarian terbatas pada bahan yang dipilih tanpa membuat target fiktif. Sediakan hasil informatif tanpa usulan, termasuk saat mode aturan hanya dapat membandingkan katalog. Investigasi juga dapat selesai tanpa target. Alur Simulasi meminta target bila mesin memerlukannya. Uji risiko memakai cabang dan versi data yang disahkan server.
- Pertahankan batas empat pasangan pesan untuk konteks lanjutan. Riwayat yang dibaca pengguna boleh lebih panjang. Pengujian perlu memastikan alat yang tidak ditawarkan di suatu ruang juga ditolak saat dipanggil.

## Batas keputusan antarruang

- Usulan implementasi setelah review. Hanya Simulasi strategi dan alur strategi lama yang membuat usulan untuk disetujui. Dari Investigasi atau Cari pemasok, pengguna memilih “Uji strategi ini” untuk membawa hasil ke Simulasi. Usulan sampel tetap memerlukan cabang teruji. Memilih kandidat tidak membuat pesanan.
- Uji risiko bersifat eksplorasi. Menampilkan perbandingan termasuk peringatan pelanggaran tidak menimpa asumsi atau status usulan asal. Saat meninjau usulan asal, tampilkan asumsi yang masih berlaku dan tautan ke uji risiko terkait. “Terapkan asumsi dan hitung ulang” menjelaskan pembatalan usulan lama lebih dahulu. Setelah konfirmasi, jalankan revisi server pada sumber di Simulasi. Usulan lama tidak dapat dieksekusi lagi. Bila hasil baru layak, minta persetujuan baru. Tetap validasi kondisi aktual dan batas pemilik saat eksekusi.

## Batas dan verifikasi

Pekerjaan ini berfokus pada UX web. Pemantauan berita 24 jam, push luar aplikasi, ekspor PDF, integrasi kasir dan pemilihan model LLM baru di luar perubahan ini. Laporan dan notifikasi tersedia di aplikasi. Jangan mengirim pesan eksternal untuk pengujian.

- Uji login, demo tanpa layanan akun, unggahan tidak lengkap, data contoh, akun baca saja dan pengguna kembali. Tidak ada permintaan target wajib di awal.
- Uji empat modul, dua sesi di modul sama, alih pekerjaan, buka ulang, ganti akun atau usaha, data kadaluarsa, reset dan akses yang ditolak. Periksa payload dan hasil untuk memastikan konteks tidak bocor.
- Uji laporan, pengingat yang sudah selesai, bukti, nol eksekusi setelah ditolak, klik ganda, kehilangan token, kegagalan layanan dan koneksi terputus.
- Verifikasi visual 320, 390, 768, 1024 dan 1440 px dalam kedua tema, navigasi keyboard, serta jalankan lint, typecheck, test dan build. Perbarui docs/Design.md dan panduan API sesuai hasil implementasi.
