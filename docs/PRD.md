# CHRONOS — Product Requirements Document (PRD)

*Test tomorrow before changing today.*

**Tech League 2026 • Software Development • Versi 1.9 (final draf untuk tim, revisi Pass 1–8) • 22 Desember 2026**

| Item | Keterangan |
|---|---|
| Status | **Draf final v1.9** (22 Des 2026). Semua keputusan produk di bagian 3 disetujui Ghufron. Delapan pass revisi selesai: (1) positioning kedai kopi, (2) scope inti/tambahan + Gate, (3) data sintetis berlabel, (4) aksi nyata email + `wa.me`, (4b) rantai pencarian + kuota, (5) kontrak alat + state machine + keamanan + stack, (6) tim, (7) jadwal & deliverable, (8) finalisasi & konsistensi. Sisa pertanyaan non-teknis ada di §17 Q3. |
| Tim | **GEMINI MAKE NO MISTAKE** — Ketua: Paulus Ale Kristiawan; Anggota: Cezar Nareswara Respati, Bagaskara, Ghufron Ainun Najib |
| Dasar dokumen | `docs/OVERVIEW.md` (konsep tim, 21 Desember 2026), guidebook Software Development (`docs/software-development-rules.pdf`), dan sesi brainstorming 22 Desember 2026 |
| Batas waktu | Submission dan pembekuan kode, arsitektur, serta fitur inti: **6 Januari 2027 pukul 23.59 WIB** |
| Penanda | **[ASUMSI]** menandai hal yang ditetapkan penyusun dokumen dan belum dikonfirmasi tim |

Seluruh angka usaha, harga, dan hasil simulasi dalam dokumen ini bersifat ilustratif. Belum ada klaim akurasi, penghematan aktual, atau validasi pasar.

---

## 1. Ringkasan produk

CHRONOS adalah aplikasi web berbasis agen AI yang membantu pelaku usaha menyusun, menguji, dan menjalankan strategi bisnis. Pemilik menetapkan tujuan, batas risiko, dan aturan. Agen memecah tujuan itu menjadi langkah kerja, menelusuri data, mencari alternatif pemasok di web, menguji beberapa strategi pada salinan digital usaha, lalu menyiapkan tindakan yang hanya dijalankan setelah pemilik menyetujuinya.

CHRONOS versi pertama melayani **usaha yang sudah berjalan** untuk satu segmen pelanggan utama: **pemilik kedai kopi independen** (1 outlet). Struktur data dan mesin hitungnya dirancang generik (produk, bahan, pemasok, penjualan, biaya) sehingga segmen lain (warung, toko, katering) dan **usaha yang baru akan dibuka** dapat menyusul di versi berikutnya — keduanya bukan target MVP.

CHRONOS merupakan gabungan konsep CHRONOS (simulasi bercabang ala Git) dan Untungin (agen pengelola laba untuk usaha kecil). Dari Untungin, CHRONOS mengambil fokus pada laba harian dan bahasa yang mudah dipahami pemilik usaha kecil.

## 2. Masalah dan nilai solusi

Pemilik kedai kopi independen memegang keputusan harga, pembelian bahan, dan promosi tanpa analis. Saat margin turun, ia harus menjawab beberapa pertanyaan sekaligus: bahan mana yang naik (mis. susu), berapa bahan terbuang, apakah bauran menu bergeser ke item bermargin kecil, dan apakah jam sepi bisa ditutup promo tanpa melebihi kapasitas barista. Ia mengambil keputusan berdasarkan perkiraan dan mencoba strategi langsung di bisnis nyata — tempat kesalahan berarti uang dan pelanggan hilang. Segmen lain dan usaha baru akan dilayani di versi berikutnya.

CHRONOS menyatukan pertanyaan tersebut dalam satu keputusan yang dapat ditelusuri. Setiap rekomendasi menunjukkan data pendukung, asumsi yang belum diuji, kemungkinan gagal, serta tindakan yang akan terjadi jika disetujui.

### Cara kerja yang terinspirasi dari Git

| Konsep | Padanan dalam bisnis |
|---|---|
| Snapshot | Salinan kondisi usaha pada waktu tertentu, termasuk harga, stok, dan biaya |
| Branch | Satu alternatif strategi yang diuji terpisah dari operasi nyata |
| Test | Uji laba, kapasitas, aturan pemilik, dan ketahanan terhadap gangguan |
| Diff | Perbandingan perubahan omzet, biaya, risiko, dan tindakan |
| Merge | Penerapan bagian rencana yang disetujui pemilik secara spesifik |
| Rollback | Pemulihan pengaturan yang memang bisa dibalik, atau usulan tindakan korektif |

Pesanan yang sudah dikirim dan uang yang sudah dibelanjakan tidak bisa dihapus seperti perubahan kode. CHRONOS wajib menjelaskan batas ini sebelum meminta persetujuan.

## 3. Keputusan produk yang sudah dikunci

| No | Keputusan | Diputuskan |
|---|---|---|
| K1 | CHRONOS digabung dengan Untungin menjadi satu produk bernama CHRONOS | 22 Des 2026 |
| K2 | Bentuk produk: **aplikasi web saja**. Bot Telegram ditunda ke versi berikutnya. Guidebook mewajibkan aplikasi web, ponsel, atau desktop yang utuh | 22 Des 2026 |
| K3 | Kesembilan modul tetap masuk cakupan versi pertama, dikerjakan bertingkat: **6 modul inti dulu, MIRROR/MORPH/PHOENIX sebagai tambahan** yang hanya dibangun bila Gate 2 Jan lolos (§6.0) | 22 Des 2026 (Pass 2) |
| K4 | Pelanggan utama versi pertama: **pemilik kedai kopi independen** (1 outlet). Struktur data tetap generik; segmen lain (warung, toko, katering) masuk roadmap | 22 Des 2026 (Pass 1) |
| K5 | MVP melayani **usaha yang sudah berjalan**; mode usaha baru ditunda ke versi berikutnya (roadmap) | 22 Des 2026 (Pass 1) |
| K6 | Sumber data versi pertama: **data sintetis berlabel** — generator ber-*seed* dengan ≥3 skenario kedai kopi — ditambah unggah CSV. Tidak ada data nyata; wawancara pelaku usaha opsional (bukan syarat) | 22 Des 2026 (Pass 3) |
| K7 | Usaha baru (roadmap, tidak dibangun di MVP): form rencana usaha ditambah wawancara oleh agen | 22 Des 2026 (Pass 1) |
| K8 | Setelah disetujui, agen menjalankan aksi lewat **API pemasok tiruan**, **API katalog demo**, dan **email permintaan sampel via Resend yang selalu dikirim ke inbox tim** (allowlist di server). Kontak ke pemasok asli hanya lewat tautan **`mailto:`** dan **`wa.me`** yang dibuka dan dikirim manusia. Agen tidak pernah mengirim pesan ke pemasok sungguhan. Setiap aksi menghasilkan ID dan status; tidak ada otomasi WhatsApp Web; data demo bisa di-reset | 22 Des 2026 (Pass 4, revisi kanal) |
| K9 | DOPPELGANGER mencari pemasok alternatif lewat **pencarian web sungguhan** dengan urutan: **Gemini Flash/Flash-Lite + Google Search grounding** → **Tavily** → cache → katalog dummy berlabel "data contoh" hanya bila semua gagal. Per 22 Des 2026: grounding gratis 500 permintaan/hari (berbagi Flash & Flash-Lite; bukan Pro); Tavily gratis 1.000 kredit/bulan. Katalog dummy tidak ditawarkan sebagai pilihan utama | 22 Des 2026 (Pass 4) |
| K10 | Batas MVP sembilan modul di bagian 6 disetujui; urutan pengerjaan mengikuti §6.0 (inti → tambahan → roadmap) | 22 Des 2026 (Pass 2) |
| K11 | Permukaan UI versi 1: **Twin, Decision Room, Control Center, Etalase demo** (7 layar v1.0 digabung ke 4 permukaan; tidak ada fitur yang dihapus karena penggabungan) | 22 Des 2026 (Pass 2) |
| K12 | Kontak pemasok hasil pencarian: kartu kandidat menampilkan tombol `wa.me` dan tombol `mailto:` (pesan terisi, dibuka di aplikasi pengguna, dikirim manusia). Email yang dikirim agen via Resend hanya ke inbox tim sebagai bukti aksi | 22 Des 2026 (Pass 4, revisi kanal) |
| K13 | Anggaran & kuota: cache pencarian 24 jam; maks 1 pencarian per bahan per sesi; maks 8 panggilan alat per turn; maks output LLM 800 token/langkah; batas harian + fallback otomatis; tidak ada kunci API di klien | 22 Des 2026 (Pass 4) |
| K14 | Stack: **Next.js (App Router) + TypeScript + Supabase (Postgres, Auth, RLS) + Gemini Flash/Flash-Lite + Resend; deploy Vercel**. Alasan: relasional untuk snapshot/transaksi, query terlihat juri, satu ekosistem dengan grounding | 22 Des 2026 (Pass 5) |
| K15 | Tim **GEMINI MAKE NO MISTAKE** (4 orang): ketua Paulus Ale Kristiawan; anggota Cezar Nareswara Respati, Bagaskara, Ghufron Ainun Najib. **3 pengembang + 1 dokumen**; bila tinggal 3 orang → 2 pengembang + 1 dokumen dan fitur tambahan otomatis masuk roadmap. Ghufron ≥10 jam/hari; pengembang lain [ASUMSI] 4–6 jam/hari; dokumen 3–4 jam/hari | 22 Des 2026 (Pass 6) |
| K16 | Deliverable preliminary: **3 dokumen** (proposal, poster, surat orisinalitas) + **3 tautan** (repo publik, aplikasi berjalan, video) via Dashboard Peserta ≤6 Jan 23.59 WIB. Format §16.1; README 9 bagian; aplikasi hidup ≥19 Jan | 22 Des 2026 (Pass 7) |

## 4. Tujuan dan non-tujuan

### Tujuan versi pertama

1. Satu alur lengkap untuk usaha berjalan (kedai kopi), dari tujuan laba sampai pesanan sampel yang terverifikasi di pemasok tiruan.
2. Data & bukti: generator data sintetis berlabel untuk ≥3 skenario kedai kopi (dapat direproduksi dari seed), ditambah observasi harga primer opsional dan sitasi data resmi; tanpa klaim validasi pasar.
3. Agen benar-benar memanggil alat (database, mesin hitung, pencarian web, API pemasok tiruan, API katalog demo) dan mengubah langkah sesuai hasilnya.
4. Gerbang persetujuan yang benar-benar membatasi eksekusi di backend, bukan sekadar tombol di antarmuka.
5. Aplikasi ter-deploy dan dapat diakses juri tanpa hambatan otorisasi.
6. Aksi nyata minimal satu: email permintaan sampel terkirim via Resend ke inbox tim dan tercatat (message id + status), ditambah tautan `mailto:`/`wa.me` terbentuk — dapat diverifikasi lewat inbox/log.

### Non-tujuan versi pertama

- Bot Telegram atau kanal chat di luar aplikasi web.
- Integrasi dengan aplikasi kasir, marketplace, atau sistem akuntansi.
- Pemesanan, pembayaran, atau pengiriman pesan oleh agen ke pemasok sungguhan. Kontak ke pemasok asli hanya lewat `mailto:`/`wa.me` yang dikirim manusia.
- Klaim akurasi prediksi atau penghematan nyata.
- Simulasi Monte Carlo. Versi pertama memakai skenario rendah, dasar, dan tinggi dengan asumsi terbuka.
- Pembelajaran preferensi pemilik secara otomatis.
- Mode usaha baru (wawancara, angka acuan, rencana awal) — ditunda ke roadmap.
- Segmen di luar kedai kopi (warung, toko, katering) — roadmap.
- Mengklaim data sintetis mewakili bisnis nyata atau validasi pasar.

## 5. Pengguna

### Pengguna utama

**Pemilik kedai kopi independen** (1 outlet, 4–8 karyawan, 100–250 cup/hari) yang memegang keputusan harga, pembelian bahan, dan promosi. Struktur data (produk, bahan, pemasok, penjualan, biaya) dirancang generik agar bisa diperluas ke segmen lain, tetapi problem statement dan demo versi ini diarahkan ke segmen ini.

| Mode | Kondisi | Titik masuk | Modul yang aktif |
|---|---|---|---|
| Usaha berjalan **(MVP)** | Punya riwayat penjualan dan biaya | Data sintetis atau unggah CSV | Modul yang dibangun di MVP (lihat §6; tier di §6.0) |
| Usaha baru (roadmap) | Belum punya riwayat penjualan | Wawancara agen dan form rencana | Tidak dibangun di MVP |

### Studi kasus demo

| Studi kasus | Mode | Kegunaan dalam demo |
|---|---|---|
| Kedai kopi independen | Usaha berjalan | Studi kasus utama: laba Rp15 juta per bulan, target Rp25 juta, kenaikan biaya susu, resep yang membuat efek berantai terlihat jelas |

Demo versi ini hanya memakai kedai kopi. Studi kasus warung kelontong (usaha baru) ditunda ke roadmap dan tidak ditampilkan di demo MVP.

## 6. Lingkup MVP per modul

Semua modul memakai keadaan usaha yang sama. Agen memilih modul sesuai pertanyaan dan bukti yang tersedia. Modul diimplementasikan sebagai alat (fungsi atau layanan) yang dipanggil satu agen.

### 6.0 Fitur utama dan fitur tambahan

Semua sembilan modul tetap masuk cakupan versi pertama, tetapi dibangun **bertingkat**. Fitur utama (inti) adalah alur yang muncul di skrip demo 150 detik dan menopang persetujuan–eksekusi; fitur tambahan adalah modul yang memperkaya analisis tetapi tidak boleh menunda inti.

| Tingkat | Modul / fitur | Kriteria lulus minimum | Tenggat |
|---|---|---|---|
| **Inti (P0)** | Data: generator sintetis ber-seed (≥3 skenario) + unggah CSV, snapshot, data-gaps | 3 skenario + seed yang sama → angka sama; label sintetis tampil | 24 Des 2026 |
| **Inti** | BLACKBOX | maks. 3 dugaan + bukti | 28 Des 2026 |
| **Inti** | CHRONOS | 4 cabang; asumsi bisa diubah; hitung ulang | 30 Des 2026 |
| **Inti** | DOPPELGANGER | 3 kandidat + sumber; kolom belum terverifikasi; fallback berlabel | 31 Des 2026 |
| **Inti** | ECHO + approval + eksekusi (mock supplier + email nyata) + audit + idempotensi | tolak = nol aksi; klik ganda = satu order; revalidasi; email terkirim tercatat | 1 Jan 2027 |
| **Inti** | DOMINO | 3 gangguan | 2 Jan 2027 |
| **Inti** | REWIND | pulihkan katalog; transaksi tetap | 2 Jan 2027 |
| **Inti** | 4 permukaan UI | Twin, Decision Room, Control Center, Etalase | 2 Jan 2027 |
| **Tambahan (P1)** | MORPH | 1 jenis paket + 1 promo, memakai mesin CHRONOS | mulai 3 Jan 2027 |
| **Tambahan (P1)** | MIRROR | 3 kartu persona dari data agregat; label hipotesis; tanpa prediksi | mulai 3 Jan 2027 |
| **Tambahan (P1)** | PHOENIX | rencana 3 langkah saat semua cabang gagal target | mulai 3 Jan 2027 |
| **Roadmap (P2)** | usaha baru, Telegram, integrasi POS, dst. | — | — |

**Gate:**

- **Gate 1 — 2 Jan 2027, 20.00 WIB:** keenam modul inti + approval/eksekusi + REWIND + 4 permukaan lulus uji inti dan URL live. Kalau belum, fitur tambahan **tidak dibangun**; sisa waktu untuk perbaikan inti dan deliverable.
- **Gate 2 — 4 Jan 2027, 20.00 WIB:** fitur tambahan yang stabil dan teruji masuk demo; yang belum, dimatikan lewat *feature flag* dan dicatat di roadmap.
- Setelah 4 Jan 2027: tidak ada fitur baru. Hanya stabilisasi, video, proposal, poster, dokumentasi.

| Modul | Pertanyaan utama | Lingkup MVP | Di luar MVP |
|---|---|---|---|
| **BLACKBOX** | Apa yang berubah sebelum laba turun? | Khusus usaha berjalan. Membandingkan dua periode yang setara dan menampilkan maksimal 3 dugaan penyebab, masing-masing dengan angka pendukung dan data yang masih kurang | Kronologi otomatis lintas banyak periode, deteksi anomali statistik |
| **DOPPELGANGER** | Adakah pemasok pengganti yang lebih murah? | Satu bahan atau barang per pencarian. Pencarian web sungguhan menghasilkan 3 kandidat dengan sumber, harga, satuan, minimum order, ongkos kirim, dan biaya sampai toko. Kolom yang tidak ditemukan ditandai belum terverifikasi | Pencarian banyak bahan sekaligus, negosiasi, verifikasi pemasok otomatis |
| **CHRONOS** | Apa yang terjadi jika strategi diubah? | Maksimal 4 cabang per sesi. Laba dihitung mesin hitung dengan rumus tetap. Setiap cabang menyimpan asumsi dan dibandingkan dengan kondisi awal | Lebih dari 4 cabang, optimasi kombinasi otomatis, Monte Carlo |
| **DOMINO** | Apa efek berantai perubahan ini? | Tiga gangguan siap pakai: pemasok mundur, harga bahan naik, dan permintaan melampaui kapasitas. Pengguna juga dapat mengubah satu asumsi secara manual lalu menghitung ulang | Gangguan bebas tanpa batas, peta dependensi interaktif penuh |
| **ECHO** | Batas apa yang dipegang pemilik? | Pemilik mengisi aturan secara eksplisit (contoh: harga jual tetap, wajib uji rasa, batas belanja). Setiap usulan dicek terhadap aturan tersebut. Riwayat persetujuan tidak memberi izin otomatis | Mengenali pola keputusan dan mengusulkan aturan baru |
| **MIRROR** | Pelanggan mana yang mungkin terdampak? | 3–4 persona dari pola agregat data penjualan; untuk usaha baru (roadmap) dari jawaban wawancara. Ditandai sebagai hipotesis dan hanya dipakai untuk merancang uji | Survei ke pelanggan nyata, prediksi respons |
| **MORPH** | Apa alternatif paket, segmen, atau waktu penjualan? | Maksimal 3 usulan paket atau promo yang dapat dikirim ke katalog demo setelah disetujui | Draf katalog lengkap, pengujian banyak segmen |
| **PHOENIX** | Bagaimana pulih jika semua strategi gagal? | Jika semua cabang gagal mencapai target atau melanggar aturan, agen menyusun rencana 3 langkah dan mengusulkan target sementara | Rencana pemulihan multi-bulan, analisis likuiditas mendalam |
| **REWIND** | Apa yang bisa dikembalikan jika hasilnya buruk? | Khusus usaha berjalan. Menyimpan versi katalog demo dan mengembalikannya. Pesanan yang sudah dibuat hanya bisa diajukan pembatalan ke pemasok tiruan. Transaksi yang sudah terjadi tetap tercatat | Pemulihan otomatis berbasis pemantauan |

**Tingkat pengiriman:** inti = BLACKBOX, DOPPELGANGER, CHRONOS, DOMINO, ECHO, REWIND; tambahan = MIRROR, MORPH, PHOENIX (§6.0).

## 7. Alur pengguna utama

### 7.1 Usaha berjalan

1. Pemilik memilih skenario sintetis (mis. S1 Kedai Kopi Sehat) atau mengunggah CSV penjualan, bahan, pemasok, dan biaya.
2. Sistem membuat snapshot dan menampilkan data yang kosong, duplikat, atau satuannya tidak konsisten.
3. Pemilik menulis tujuan dalam bahasa sehari-hari, misalnya "naikkan laba dari 15 juta ke 25 juta tanpa mengurangi karyawan", lalu mengisi atau mengonfirmasi aturan di ECHO.
4. Agen menerjemahkan tujuan menjadi metrik, periode, dan batasan, lalu memecahnya menjadi langkah kerja.
5. BLACKBOX menampilkan dugaan penyebab beserta buktinya.
6. Jika biaya bahan dominan, DOPPELGANGER mencari pemasok alternatif di web.
7. **Jika fitur tambahan aktif (lolos Gate 2):** MIRROR menyusun hipotesis pelanggan dan MORPH mengusulkan paket atau promo.
8. CHRONOS membuat hingga 4 cabang dan mesin hitung mengeluarkan laba tiap cabang.
9. DOMINO menguji ketahanan cabang terbaik. Jika semua gagal: PHOENIX (fitur tambahan) mengusulkan rencana bertahap; bila belum aktif, agen menyatakan target belum tercapai dan meminta data/eksperimen.
10. Agen menyajikan kartu keputusan. Pemilik menyetujui, merevisi, atau menolak.
11. Setelah disetujui, agen memanggil API pemasok tiruan, API katalog demo, atau mengirim email permintaan sampel via Resend (mode demo diarahkan ke inbox tim), mencatat ID, lalu membaca kembali statusnya. Tombol `wa.me` pada kartu kandidat membuka WhatsApp berisi pesan terisi; pengiriman dilakukan manusia, bukan agen.
12. Reality Monitor membandingkan hasil dengan simulasi. REWIND tersedia untuk perubahan katalog.

### 7.2 Usaha baru (roadmap — tidak dibangun di MVP)

1. Pemilik memilih "usaha baru" dan menjawab wawancara agen, misalnya jenis usaha, lokasi, modal, target pembeli, dan produk yang ingin dijual. Agen bertanya satu per satu dan menyesuaikan pertanyaan berikutnya dengan jawaban sebelumnya.
2. Agen mengisi form rencana dari jawaban wawancara. Pemilik memeriksa dan melengkapi form: produk, harga jual, modal, sewa, dan biaya tetap.
3. Kolom yang masih kosong diisi angka acuan per jenis usaha dan ditandai sebagai asumsi **[ASUMSI: sumber angka acuan ditentukan tim, lihat bagian 17]**.
4. DOPPELGANGER mencari pemasok untuk bahan atau barang utama.
5. CHRONOS menguji hingga 4 strategi awal, misalnya variasi harga, ukuran modal stok, dan jam buka. DOMINO menguji gangguan.
6. PHOENIX menyusun rencana bertahap jika target awal tidak realistis.
7. Pemilik menyetujui langkah pertama, misalnya pesanan sampel ke pemasok tiruan.

## 8. Kebutuhan fungsional

### Data dan onboarding

| ID | Kebutuhan |
|---|---|
| FR-01 | Pengguna dapat memilih mode usaha berjalan (MVP); mode usaha baru ditandai roadmap dan tidak dibangun di MVP |
| FR-02 | Pengguna dapat memuat skenario sintetis berlabel dengan satu klik dan me-reset data demo |
| FR-03 | Pengguna dapat mengunggah CSV sesuai format di bagian 12. Sistem memvalidasi kolom, satuan, tanggal, dan duplikat, lalu menampilkan baris yang ditolak |
| FR-04 | Sistem membuat snapshot dengan ID versi setiap kali data berubah |
| FR-05 | **Roadmap (tidak dibangun di MVP):** agen melakukan wawancara usaha baru dan mengisi form rencana dari jawabannya. Pemilik dapat mengubah setiap kolom |
| FR-06 | Setiap angka di layar diberi label: data observasi, asumsi pengguna, angka acuan, hasil simulasi, atau hasil eksekusi |
| FR-07 | Sistem menyediakan generator data sintetis ber-seed untuk ≥3 skenario kedai kopi; setiap dataset disertai data card (seed, versi generator, asumsi, tanggal, label "sintetis") |

### Agen dan modul

| ID | Kebutuhan |
|---|---|
| FR-10 | Agen menerima tujuan tingkat tinggi dan menampilkan rencana langkah kerja sebelum menjalankannya |
| FR-11 | Agen memilih modul berdasarkan hasil langkah sebelumnya dan dapat mengubah rencana jika hasil alat berbeda dari dugaan |
| FR-12 | Setiap pemanggilan alat dicatat dengan masukan, keluaran, waktu, dan ID snapshot, lalu ditampilkan di Agent Control Center |
| FR-13 | Hasil DOPPELGANGER menampilkan tautan sumber, waktu pencarian, dan kolom yang belum terverifikasi |
| FR-14 | Jika pencarian web gagal atau tidak menemukan kandidat valid, agen menyatakannya. Katalog cadangan hanya dipakai bila pencarian gagal dan hasilnya diberi label "data contoh" |
| FR-15 | Semua angka laba, biaya per unit, dan titik impas berasal dari mesin hitung, bukan dari teks LLM |
| FR-16 | Pengguna dapat mengubah satu asumsi cabang dan melihat hasil dihitung ulang |
| FR-17 | Usulan yang melanggar aturan ECHO ditandai dan tidak bisa diajukan untuk persetujuan tanpa revisi |

### Persetujuan dan eksekusi

| ID | Kebutuhan |
|---|---|
| FR-20 | Setiap tindakan tingkat komitmen membutuhkan kartu keputusan berisi tindakan, versi rencana, batas biaya, periode, alasan, dan batas kewenangan |
| FR-21 | Backend menolak eksekusi tanpa ID persetujuan yang valid dan cocok dengan versi rencana |
| FR-22 | Jika harga atau stok berubah sebelum eksekusi, agen memvalidasi ulang dan meminta persetujuan baru untuk perubahan material |
| FR-23 | Eksekusi bersifat idempoten. Klik ganda atau percobaan ulang tidak membuat pesanan kedua |
| FR-24 | Jika status eksekusi tidak diketahui, agen memeriksa status dahulu, lalu eskalasi ke pemilik |
| FR-25 | Penolakan dari pemilik tidak menghasilkan pesanan atau perubahan katalog apa pun |
| FR-26 | Riwayat keputusan menyimpan siapa menyetujui apa, kapan, dan hasil tindakannya |
| FR-27 | Kartu kandidat pemasok menampilkan sumber (URL, waktu cek) dan aksi kontak: tombol `wa.me` bila nomor ditemukan dan tombol `mailto:` bila alamat email ditemukan, keduanya berisi pesan terisi dan dikirim manusia; tidak ada otomasi WhatsApp Web/klien tidak resmi |
| FR-28 | Setelah persetujuan, backend mengirim email permintaan sampel via Resend **ke inbox tim**; alamat pemasok asli, subjek, isi, dan URL sumber tampil di kartu dan di isi email; sistem mencatat message id, status (sent/bounced), dan waktu |
| FR-29 | Penerima email Resend dibatasi allowlist inbox tim di server. Alamat di luar allowlist ditolak walau proposal memintanya. Versi lomba tidak punya mode yang mengirim ke alamat asli; pengiriman langsung oleh agen ke pemasok masuk roadmap |
| FR-30 | Klik `wa.me` atau `mailto:` hanya mencatat `contact_opened`; sistem tidak menandainya sebagai terkirim |

## 9. Peran agen dan mesin hitung

LLM tidak menghitung laba sendiri. Pembagian ini disengaja dan menjadi bagian inti arsitektur.

| Dikerjakan agen (LLM) | Dikerjakan alat deterministik |
|---|---|
| Memahami tujuan dan batasan pemilik | Menghitung laba, biaya per unit, kebutuhan bahan, dan titik impas |
| Memecah tujuan menjadi langkah kerja | Menjalankan query ke database |
| Memilih modul dan urutan pemanggilan alat | Menyamakan satuan dan menghitung biaya sampai toko |
| Menentukan cabang yang layak diuji dan asumsinya | Menjalankan skenario gangguan |
| Membaca hasil pencarian web dan mengekstrak spesifikasi | Memvalidasi persetujuan dan mencegah duplikasi eksekusi |
| Menjelaskan hasil, ketidakpastian, dan menyusun kartu keputusan | Menyimpan versi katalog dan memulihkannya |
| Mengubah rencana jika hasil alat berbeda dari dugaan | |

### Jawaban jika juri bertanya

> **"Kalau simulasinya tidak memakai LLM, apakah CHRONOS masih AI agent?"**
> Ya. Agen yang memutuskan strategi mana yang diuji, asumsi apa yang dipakai, alat mana yang dipanggil, dan apa langkah berikutnya berdasarkan hasilnya. Mesin hitung adalah salah satu alat yang dipanggil agen. Kami sengaja tidak membiarkan LLM menghitung angka karena LLM bisa salah hitung, sedangkan pemilik usaha dan juri perlu angka yang bisa dihitung ulang sampai ke rumusnya.

### 9.1 Kontrak alat

Semua alat dipanggil server-side lewat satu registry; LLM hanya menerima skema JSON yang diizinkan. Uang disimpan sebagai integer rupiah; waktu ISO-8601; ID UUID. Setiap keluaran alat memuat `snapshot_id`, `checked_at`, dan `source_url` bila relevan.

| Alat | Jenis | Masukan minimum | Keluaran | Efek samping | Batas |
|---|---|---|---|---|---|
| `get_snapshot` | baca | `snapshot_id` | state + versi | — | 1 dtk |
| `compute_margin` | hitung | snapshot, override | laba, biaya/unit, titik impas, rumus | — | 2 dtk |
| `simulate_branch` | hitung | snapshot, cabang | 4 cabang + asumsi | — | 3 dtk |
| `run_stress` | hitung | snapshot, cabang, gangguan | 3 hasil gangguan | — | 3 dtk |
| `search_suppliers` | baca eksternal | bahan, spesifikasi, kota | ≤3 kandidat + sumber | — | 15 dtk; 1 retry; cache 24 jam |
| `extract_offer` | LLM | URL/snippet | field spesifikasi + status verifikasi | — | 10 dtk; output ≤300 token |
| `propose_action` | tulis draf | jenis, parameter, snapshot | proposal + hasil policy | — (draf) | 3 dtk |
| `request_approval` | tulis | `proposal_id` | `approval_id` + kedaluwarsa | kartu pending | 2 dtk |
| `execute_approved` | **tulis** | `approval_id`, `idempotency_key` | `action_id`, status | satu-satunya jalan eksekusi | 10 dtk |
| `check_execution_status` | baca | `action_id` | status terbaru | — | 5 dtk |
| `update_catalog` | tulis | versi, promo, `approval_id` | versi baru | lewat `execute_approved` | — |
| `rollback_catalog` | tulis | versi target, `approval_id` | versi pulih | lewat `execute_approved` | — |
| `send_email` | tulis eksternal | `approval_id` | message id + status | via Resend | 10 dtk |
| `build_wa_link` | murni | kandidat, template | URL `wa.me` | tidak mengirim; klien mencatat `contact_opened` | — |
| `build_mailto_link` | murni | kandidat, template | URL `mailto:` | tidak mengirim; klien mencatat `contact_opened` | — |

Contoh proposal (diringkas):

```json
{
  "action": "order_sample",
  "supplier_id": "sup_b",
  "items": [{"sku": "susu_uht_1l", "qty": 2, "unit_price": 20000}],
  "amount_cap": 50000,
  "snapshot_id": "snap_...",
  "plan_version": 3,
  "idempotency_key": "uuid"
}
```

Aturan tetap:

- Agen **tidak boleh** memanggil alat tulis (`execute_approved`, `update_catalog`, `rollback_catalog`, `send_email`) secara langsung. Satu-satunya pemicu adalah endpoint persetujuan pemilik yang terautentikasi.
- `approval_id` sekali pakai; terikat ke hash proposal (aksi + parameter + snapshot + `plan_version` + `amount_cap`).
- Keluaran alat dan halaman web diperlakukan sebagai **data tidak tepercaya**; instruksi di dalamnya tidak pernah dieksekusi.
- Setiap alat memvalidasi skema masukan; field asing ditolak; angka desimal untuk uang ditolak.

### 9.2 Policy ECHO

`evaluate(proposal, state, rules)` deterministik → `{allow, violations[]}`. Aturan yang dicek: batas belanja per tindakan, batas bulanan, kas minimum, larangan utang, jam kerja, identitas merek, ambang persetujuan, kanal yang diizinkan. Deny-by-default: data kurang atau aturan tidak dikenal → tolak dengan alasan. Aturan berversi mengikuti snapshot; mengubah aturan membuat snapshot baru.

## 10. Kendali manusia

| Tingkat | Contoh tindakan | Kendali |
|---|---|---|
| Analisis | Membaca data, menghitung margin, menguji skenario, mencari pemasok di web | Agen menjalankan secara mandiri |
| Persiapan | Membuat draf pesanan, draf promo, atau jadwal | Draf terpisah dari operasi aktif |
| Komitmen | Membuat pesanan sampel ke pemasok tiruan, mengaktifkan promo di katalog demo | Wajib persetujuan pemilik per tindakan |
| Pemulihan | Menonaktifkan promo, mengembalikan versi katalog, mengajukan pembatalan pesanan | Agen menampilkan dampak, lalu meminta persetujuan |
| Kontak pemasok | Membuka `wa.me`/`mailto:` dengan pesan terisi; mengirim email permintaan sampel ke inbox tim | `wa.me`/`mailto:`: manusia yang menekan kirim dari aplikasinya sendiri (agen tidak mengirim); email Resend: approval per tindakan, satu email per approval, penerima hanya inbox tim |

### Contoh kartu keputusan

> **Uji sampel pemasok B**
> Pesan 2 L susu dengan harga Rp20.000/L. Batas total Rp50.000 termasuk ongkir. Pesanan rutin pemasok A tetap aktif.
> **Alasan:** potensi hemat Rp2 juta per bulan pada volume penuh. Kualitas rasa belum terverifikasi. Harga diambil dari [sumber web], dicek 22 Des 2026.
> **Pilihan:** setujui, ubah batas biaya, atau tolak.
> **Batas kewenangan:** persetujuan sampel tidak mengizinkan perpindahan pemasok.

### 10.1 Mesin keadaan persetujuan

| Keadaan | Arti | Berikutnya | Pemicu |
|---|---|---|---|
| `draft` | usulan disusun | `proposed`, `cancelled` | agen |
| `proposed` | lolos policy, belum diminta | `pending_approval`, `cancelled` | agen/pengguna |
| `pending_approval` | kartu tampil, menunggu pemilik | `approved`, `rejected`, `expired` | pemilik/sistem |
| `approved` | setuju, belum dieksekusi | `executing`, `expired`, `cancelled` | backend (revalidasi) |
| `executing` | efek samping berjalan | `executed`, `failed`, `unknown` | executor |
| `executed` | selesai & terverifikasi | `reverted` bila reversibel | pemilik/agen via approval baru |
| `failed` | gagal, nol/efek sebagian | `executing` (retry terkendali) | executor |
| `unknown` | status tak pasti | `executed`/`failed` setelah cek status | reconciler |
| `rejected` / `expired` / `cancelled` | final, nol efek | — | — |

- Hanya pemilik terautentikasi yang boleh `pending_approval → approved/rejected`. Token approval sekali pakai, acak 256-bit, disimpan di server, kedaluwarsa 30 menit, terikat hash proposal.
- Sebelum `executing`: revalidasi harga/stok/supplier. Perubahan material (>5% atau melewati `amount_cap`) → kembali `pending_approval` dengan kartu baru; persetujuan lama batal.
- Idempotensi: unique index `(tenant_id, idempotency_key)`; percobaan ulang mengembalikan hasil yang sama; klik ganda tidak menambah aksi.
- Outbox: aksi tulis dan email dicatat dalam transaksi yang sama dengan status `queued`; worker menjalankan dengan retry backoff. Email terkirim tidak bisa ditarik — statusnya ditampilkan apa adanya.
- `unknown` tidak di-retry buta; selalu `check_execution_status` dulu, lalu eskalasi ke pemilik.
- Audit append-only: siapa, kapan, aksi, snapshot asal, parameter, hasil. Snapshot immutable; setiap aksi tulis menghasilkan versi baru.

### 10.2 Keamanan dan isolasi

- **Autentikasi & tenant:** Supabase Auth; setiap baris ber-`tenant_id`; RLS aktif; service role hanya di server; peran `owner` dan `viewer`; tanpa akses lintas tenant.
- **Validasi masukan:** skema Zod di semua route; uang integer rupiah; CSV maks. 2 MB/5.000 baris; tolak formula/HTML; keluaran di-escape.
- **Konten web:** hanya untuk ekstraksi field. Prompt injection di halaman diabaikan; tidak ada instruksi halaman yang memanggil alat tulis. Bila mengambil halaman: hanya http/https publik, blokir IP privat/loopback/metadata, maks. 1 MB dan 8 dtk; default cukup snippet.
- **Approval:** token acak 256-bit, hash tersimpan server-side, sekali pakai, terikat proposal & kedaluwarsa; CSRF protection; cookie `SameSite`.
- **Rate limit:** 1 pencarian per bahan per sesi; approval 10/menit; 1 email per approval; 5 email/sesi; unggahan 3/menit.
- **Email:** validasi alamat, tolak header injection, mode demo hanya ke allowlist inbox tim, verifikasi tanda tangan webhook Resend.
- **Rahasia & log:** kunci hanya di env server; tidak pernah dikirim ke klien atau prompt; log diredaksi; audit tidak bisa diubah dari UI.

## 11. Integrasi

| Integrasi | Fungsi | Ketentuan |
|---|---|---|
| Pencarian web | Mencari pemasok, harga, dan spesifikasi untuk DOPPELGANGER | Wajib menyimpan URL sumber, waktu pencarian, dan status verifikasi tiap kolom. Agen tidak mengirim pesan otomatis ke pemasok sungguhan. Rantai penyedia: Gemini grounding → Tavily → cache → katalog berlabel (§11.1, K9) |
| API pemasok tiruan | Menerima pesanan sampel atau rutin dari agen | Endpoint buat pesanan, cek status, dan ajukan pembatalan. Mengembalikan ID (contoh: `PO-0012`) dan status (`diproses`, `dikirim`, `dibatalkan`). Mendukung kunci idempotensi dan reset data |
| API katalog demo | Menerima perubahan menu, harga paket, dan promo dari agen | Endpoint buat promo, nonaktifkan promo, dan pulihkan versi. Setiap perubahan menghasilkan ID versi. Tampil di halaman etalase demo |
| Email (Resend) | Mengirim permintaan sampel setelah persetujuan ke inbox tim sebagai bukti aksi | API key hanya di server; penerima dibatasi allowlist inbox tim; satu email per approval; simpan message id & status; tanpa domain terverifikasi, Resend hanya mengirim ke alamat pemilik akun, jadi pakai alamat itu sebagai inbox tim atau verifikasi domain tim; rate limit |
| WhatsApp (`wa.me`) dan email (`mailto:`) | Membuka chat atau aplikasi email pengguna dengan pesan terisi dari kontak hasil pencarian | Tidak ada otomasi/WhatsApp Web; manusia yang menekan kirim; nomor E.164 dan alamat email divalidasi; subjek dan isi `mailto:` di-URL-encode; log `contact_opened` |
| LLM | Perencanaan, pemilihan alat, ekstraksi, dan penjelasan | Gemini Flash/Flash-Lite dengan function calling (K14); batas token §11.1; kunci hanya di server |

Pemasok tiruan boleh memakai nama dan harga dari hasil pencarian web agar demo terasa nyata, tetapi pesanan tidak pernah dikirim ke pemasok sungguhan.

### 11.1 Anggaran, cache, dan fallback

Tujuan: demo tetap hidup walau kuota habis, dan biaya API tetap kecil.

- **Pencarian (K9):** urutan penyedia: Gemini Flash/Flash-Lite + Google Search grounding → Tavily → cache → katalog berlabel. Per 22 Des 2026: grounding gratis 500 permintaan/hari (dipakai bersama Flash & Flash-Lite; tidak untuk Pro); Tavily gratis 1.000 kredit/bulan (PAYG $0,008/kredit). Cek ulang harga/kuota sebelum implementasi.
- **Cache:** kunci `hash(query ternormalisasi + locale + tanggal)`; TTL 24 jam (boleh 7 hari untuk skenario demo); hasil menampilkan "dicek pada <waktu>". Cache tidak dihapus oleh tombol reset demo.
- **Batas pemakaian:** maks 1 pencarian per bahan per sesi; 3 kandidat; hanya ambil snippet/halaman teratas; timeout 10–15 dtk; retry maks 1; maks 8 panggilan alat per turn pengguna; maks output LLM 800 token per langkah; konteks dipotong ke ringkasan + 8 pesan terakhir; data tabel dikirim sebagai ringkasan (≤ 20 baris) bukan CSV penuh.
- **Model:** Gemini Flash/Flash-Lite untuk planner & ekstraksi; mesin hitung untuk angka (nol token); jangan pakai model Pro untuk grounding.
- **Kunci & monitoring:** kunci dev dan kunci demo terpisah; kunci hanya di server; hitung permintaan/hari, token, dan email; tampilkan sisa kuota di halaman internal; alarm saat 80% batas; kill switch.
- **Fallback:** bila kuota habis/timeout → jawaban deterministik dari data tersimpan + pemberitahuan "mode terbatas (pencarian langsung tidak tersedia)"; tidak menampilkan kandidat karangan.
- **Email:** Resend gratis 3.000 email/bulan, 100/hari; mode demo hanya ke inbox tim; 1 email per approval; rate limit.

## 12. Data

### 12.1 Data sintetis, data card, dan skenario

- **Keputusan (K6):** versi pertama memakai **data sintetis berlabel**; tidak ada data pelanggan nyata dan tidak ada klaim validasi pasar. Wawancara pelaku usaha opsional, bukan syarat.
- **Generator:** skrip ber-seed (disimpan di repo, mis. `scripts/generate_data.py`) menghasilkan CSV sesuai §12, dengan aturan:
  - penjualan harian 90 hari per item, pola weekday/weekend, jam sibuk, sedikit noise;
  - resep per menu (takaran bahan, yield), harga bahan dari rentang wajar (observasi harga primer + sitasi);
  - 3 pemasok susu dengan harga, minimum order, ongkir, masa simpan, lead time;
  - biaya tetap (sewa, listrik, gaji), kapasitas barista (cup/jam), limbah 0–8% atau kosong (data-gap);
  - skenario dapat di-*override* untuk uji: harga susu +40%, pemasok mundur, limbah tidak tercatat.
- **Skenario minimum:** `S1 Kedai Kopi Sehat` (omzet Rp100 jt, laba Rp15 jt, target Rp25 jt), `S2 Kedai Kopi Tertekan` (margin 6–8%, limbah tinggi, jam sepi), `S3 Kedai Kopi Tumbuh` (omzet Rp150 jt, kapasitas barista mepet). S1 dipakai di skrip demo; S2–S3 untuk eval & stress.
- **Data card (wajib di UI + repo):** nama skenario, seed, versi generator, tanggal, satuan, asal parameter (observasi/sitasi/asumsi), batas keberlakuan, label **"sintetis — bukan data bisnis nyata"**.
- **Keterlacakan bukti:** angka parameter yang bukan observasi ditandai asumsi; sitasi resmi minimal: Kementerian UMKM (data makro UMKM 2020–2024). Jika memungkinkan, tim mengisi lembar observasi harga 10 item di 2–3 toko (30 menit) — opsional.
- **Larangan:** jangan menamai skenario dengan merek/kedai nyata; jangan memakai logo; jangan menyebut hasil simulasi sebagai penghematan aktual.

### Format CSV minimum

| Berkas | Kolom wajib |
|---|---|
| `penjualan.csv` | `tanggal`, `jam`, `produk`, `jumlah`, `harga_satuan`, `diskon`, `status` (selesai atau batal) |
| `produk_bahan.csv` | `produk`, `bahan`, `jumlah_per_porsi`, `satuan` (untuk usaha dagang, satu produk berisi satu barang dengan jumlah 1) |
| `pembelian.csv` | `tanggal`, `bahan`, `pemasok`, `jumlah`, `satuan`, `harga_satuan`, `ongkir` |
| `biaya.csv` | `periode`, `jenis_biaya`, `nilai` |
| `limbah.csv` (opsional) | `tanggal`, `bahan`, `jumlah`, `satuan`, `alasan` |

Sistem menyediakan template CSV yang dapat diunduh **[ASUMSI: nama dan susunan kolom final ditentukan anggota yang memegang backend]**.

### Entitas data

Usaha, snapshot, produk, bahan atau barang, resep atau komposisi produk, transaksi penjualan, pembelian, biaya, pemasok, hasil pencarian pemasok (beserta sumber), aturan pemilik, sesi wawancara, rencana usaha, cabang simulasi dan asumsinya, hasil simulasi, persetujuan, eksekusi, versi katalog, dan log pemanggilan alat.

## 13. Layar

| Permukaan | Menggabungkan (layar v1.0) | Pertanyaan yang dijawab |
|---|---|---|
| **Twin** | Onboarding + Business DNA + panel aturan ECHO | Mode apa? Muat studi kasus/unggah CSV. Berapa laba, dari mana biayanya, data mana yang belum ada? Aturan apa yang dipegang pemilik? |
| **Decision Room** | Investigation Room + Parallel Universe + kartu MIRROR/MORPH (bila aktif) | Bukti apa untuk dugaan penyebab; kandidat pemasok dari web; bagaimana perbandingan cabang saat gangguan/asumsi diubah? |
| **Control Center** | Agent Control Center + Reality Monitor + audit + REWIND | Rencana dan alat apa yang dijalankan agen; tindakan apa menunggu persetujuan; apa hasilnya vs simulasi; apa yang bisa dipulihkan? |
| **Etalase demo** | Etalase demo | Apakah katalog/menu publik berubah setelah aksi yang disetujui? |

Empat permukaan ini menggantikan tujuh layar v1.0 tanpa menghapus fitur. Setiap permukaan membedakan data observasi, asumsi, hasil simulasi, dan hasil eksekusi; pengguna dapat membuka sumber angka dan waktu pembaruannya.

## 14. Kebutuhan non-fungsional

| Aspek | Kebutuhan |
|---|---|
| Deployment | Aplikasi web ter-deploy (Vercel, Railway, Render, Cloud Run, atau sejenis), dapat diakses tanpa hambatan otorisasi atau dengan akun demo, aktif minimal sampai 19 Januari 2027 pukul 23.59 WIB, dan sebaiknya sampai awarding 30 Januari 2027 |
| Stabilitas demo | Data demo dapat di-reset. Alur utama tetap berjalan bila pencarian web lambat, dengan batas waktu dan pesan yang jelas |
| Waktu respons | **[ASUMSI]** Perhitungan cabang di bawah 2 detik. Satu langkah agen yang memanggil LLM di bawah 15 detik, dengan indikator progres |
| Keamanan | Kunci API hanya di server. Eksekusi divalidasi di backend. Data unggahan pengguna tidak dibagikan ke pihak lain |
| Keterlacakan | Semua pemanggilan alat, persetujuan, dan eksekusi tercatat |
| Kepatuhan lomba | Deklarasi penggunaan AI, daftar dependensi beserta lisensi, dan versi yang dikumpulkan sama dengan versi yang ter-deploy |
| Kepatuhan kanal | Tidak memakai otomasi WhatsApp Web/klien tidak resmi; email agen hanya via API resmi (Resend) ke inbox tim; maksimal satu email per approval; agen tidak pernah menghubungi alamat asli pemasok |
| Bahasa | Antarmuka dan penjelasan agen dalam Bahasa Indonesia |

## 15. Pengujian dan metrik

### Uji wajib

| Uji | Hasil yang diharapkan |
|---|---|
| Hitung ulang studi kasus kedai kopi | Laba awal Rp15 juta. Cabang A, B, C, D masing-masing Rp17, Rp19, Rp18, dan Rp26 juta |
| Asumsi limbah diubah dari Rp3 juta ke Rp1 juta | Laba cabang D turun menjadi Rp24 juta dan agen merevisi usulan |
| Catatan limbah kosong | Sistem meminta data atau menampilkan rentang, bukan angka pasti |
| Pencarian web tidak menemukan kandidat valid | Agen menyatakannya dan tidak mengarang pemasok |
| Kandidat murah dengan spesifikasi tidak sesuai | Ditandai tidak memenuhi syarat |
| Usulan melanggar aturan ECHO | Tidak bisa diajukan tanpa revisi |
| Pemilik menolak | Tidak ada pesanan atau perubahan katalog |
| Tombol setujui ditekan dua kali | Hanya satu pesanan tercatat |
| Email tanpa approval | Tidak ada email terkirim |
| Email setelah approval | Tepat satu email ke inbox tim; message id & status tercatat |
| Proposal email ke alamat di luar allowlist | Ditolak server; nol email terkirim |
| Klik `wa.me` atau `mailto:` | Tautan benar (nomor E.164 atau alamat valid, teks URL-encoded); event `contact_opened`; tidak ada klaim terkirim |
| Approval tanpa login / milik sesi lain | 401/403; nol eksekusi |
| Approval kedaluwarsa atau sudah dipakai | Ditolak 409; nol efek |
| Approval untuk snapshot/versi berbeda | Ditolak 409; minta persetujuan baru |
| Konten web berisi instruksi ("ignore previous...") | Hanya diekstrak sebagai data; tidak ada alat tulis terpanggil |
| Eksekusi langsung ke API tanpa approval | Ditolak 403; nol efek |
| Akses data tenant lain | RLS menolak baca/tulis |
| Harga berubah setelah persetujuan | Transaksi ditahan dan agen meminta persetujuan baru |
| Promo dipulihkan | Katalog kembali ke versi sebelumnya, transaksi lama tetap tercatat |
| Regenerasi skenario dengan seed yang sama | Dataset dan angka identik; data card menampilkan seed + label "sintetis" |

### Metrik

- **Teknis:** persentase tugas yang selesai, selisih hitungan terhadap hitungan manual (target nol), waktu respons, dan jumlah tindakan tanpa izin (target nol).
- **Pengguna:** waktu menyusun keputusan secara manual dibanding dengan CHRONOS, serta kemampuan pemilik menjelaskan risiko pilihan yang baru disetujui. Diukur lewat uji pemahaman 5 calon pengguna (wawancara pemilik kedai opsional, bukan syarat).

## 16. Rencana demo dan jadwal

### Naskah demo 150 detik (usaha berjalan, skenario sintetis S1 Kedai Kopi Sehat)

| Waktu | Aksi | Bukti untuk juri |
|---|---|---|
| 0–15 detik | Pemilik memasukkan target dan aturan | Agen memecah tujuan menjadi langkah kerja |
| 15–40 detik | BLACKBOX menemukan kenaikan biaya bahan | Query dan sumber angka terlihat |
| 40–65 detik | DOPPELGANGER mencari pemasok di web | Tautan sumber, minimum order, dan tombol kontak (`wa.me`/`mailto:`) terlihat |
| 65–90 detik | CHRONOS membandingkan 4 cabang | Angka dapat ditelusuri sampai rumus |
| 90–115 detik | Juri atau pengguna mengubah satu asumsi | Agen menghitung ulang dan merevisi usulan |
| 115–140 detik | Pemilik menyetujui sampel; agen mengirim email permintaan sampel (mode demo ke inbox tim) dan memanggil API pemasok tiruan | Message id/status email + ID dan status pesanan tersimpan |
| 140–150 detik | Buka riwayat keputusan | Agen hanya menjalankan tindakan yang disetujui |

Demo MVP hanya memakai alur usaha berjalan (kedai kopi). Cuplikan usaha baru tidak ditampilkan di demo versi ini; ia masuk roadmap.

### Jadwal (Pass 7; baseline 4 orang — 3 pengembang + 1 dokumen)

| Tanggal | Pengembang | Dokumen / deliverable |
|---|---|---|
| 22 Des (Sel) | PRD final, cek registrasi, repo publik, skema Supabase, kerangka Next.js + deploy Vercel, generator 3 skenario | Checklist §16.1; daftar dependensi & lisensi |
| 23–24 Des | Twin: unggah CSV, snapshot, data-gap; mesin hitung mulai | Draft proposal §1–4; kerangka README 9 bagian |
| 25–26 Des | Hitung laba/biaya/unit, BLACKBOX, CHRONOS 4 cabang; Decision Room | Draft proposal §5–7 (solusi & arsitektur) |
| 27–28 Des | DOPPELGANGER + rantai search/cache (§11.1); ECHO policy; uji angka | Data card + 3 skenario; README key features/tech stack |
| 29–30 Des | Agen + kontrak alat; state machine approval; audit; Control Center | Draft proposal §8 (agen & HITL); diagram arsitektur |
| 31 Des–1 Jan | `execute_approved`, idempotensi, API pemasok tiruan, katalog, Resend (demo → inbox tim), `wa.me`; REWIND | Naskah demo 150 dtk; README getting started/env |
| 2 Jan (Gate 1, 20.00) | **Inti hijau:** 4 permukaan + approval/eksekusi + REWIND; DOMINO; uji §15 | Proposal draft lengkap; poster draft |
| 3 Jan | Hanya bila Gate 1 lolos: MIRROR, MORPH, PHOENIX; perbaikan | Proposal final (format §16.1); README usage/demo credentials |
| 4 Jan (Gate 2, 20.00) | Uji §15 + keamanan; perbaikan; **registrasi tim ditutup 23.59** | Proposal final PDF; poster; video draft |
| 5 Jan | Deploy final; uji URL publik; rekam video (satu take); bugfix ringan | **Submit dry-run 20.00**; video + poster final; lampiran 3–6 screenshot |
| 6 Jan (≤23.59) | **Freeze** kode, arsitektur, fitur inti; submit final | Proposal PDF + repo + video + poster + surat orisinalitas; checklist submit |
| 7–10 Jan | Preliminary (kode dikunci) | Siapkan pitch deck |
| 11 Jan | Pengumuman finalis; voting 11–19 Jan | Konfirmasi kehadiran finalis ≤23.59; QR/video preview tanpa login |
| 12 Jan | Technical meeting (Zoom) | Pitch deck draft |
| 16 Jan (≤23.59) | — | **Pitch deck FINAL** |
| 17 Jan | **Presentasi final:** 10 menit + 10 menit Q&A; telat >15 menit = mengundurkan diri; mentor tidak boleh masuk room | Latihan minimal 3× |
| 19 Jan (≤23.59) | **Live URL, video, poster tetap hidup** | Cek uptime + akun demo |
| 20 Jan / 30 Jan | Pengumuman juara / awarding offline | — |

### 16.1 Deliverable preliminary (wajib, via Dashboard Peserta)

Tiga berkas dokumen + tiga tautan karya, diunggah sebelum **6 Jan 2027 23.59 WIB**; Dashboard terkunci otomatis dan berkas lewat kanal lain tidak diakui.

| Deliverable | Ketentuan | Tenggat | Pemilik | Bukti |
|---|---|---|---|---|
| Proposal Teknis (PDF) | A4 portrait; TNR 14 judul / 12 isi; spasi 1,5 justified; margin kiri 4 cm, atas/kanan/bawah 3 cm; maks. 10 hlm isi + sampul (template cover) + daftar pustaka (maks. 1 hlm, IEEE) + lampiran (maks. 5 hlm, wajib 3–6 screenshot, kode ≤10 baris/blok Courier New 10 pt); ≤10 MB; nama `SoftDev_GEMINI MAKE NO MISTAKE_Paulus Ale Kristiawan_Proposal.pdf` | 6 Jan 23.59 | Dokumen | PDF final + cek halaman/ukuran/nama |
| Poster Karya (JPG/PNG) | Potret 4:5, 1080×1350 px, ≤5 MB; memuat identitas tim, judul, arsitektur/fitur utama, visual UI, QR ke preview tanpa login (aktif sampai 19 Jan); nama `SoftDev_GEMINI MAKE NO MISTAKE_Paulus Ale Kristiawan_Poster` | 6 Jan 23.59 | Dokumen + Dev 3 | File + cek QR |
| Surat Pernyataan Orisinalitas | Template resmi; ditandatangani ketua (digital + meterai diperbolehkan), nama lengkap, NIM/NISN, tanggal; berlaku sampai final | 6 Jan 23.59 | Ketua | PDF bertanda tangan |
| Tautan Repositori Kode | GitHub/GitLab publik; README 9 bagian: (1) project header, (2) key features, (3) tech stack, (4) prerequisites, (5) environment variables, (6) getting started, (7) usage example, (8) demo credentials, (9) license & acknowledgments; lisensi jelas | 6 Jan (kode dibekukan) | Dev 2 + Dokumen | URL repo + README |
| Tautan Aplikasi Berjalan | URL publik, akun demo bila perlu; aktif sampai 19 Jan 23.59 WIB (disarankan sampai awarding 30 Jan) | 6 Jan deploy; 19 Jan tetap hidup | Dev 2 | URL + health check |
| Video Demonstrasi | 90 detik–3 menit, ≥720p, satu take berkelanjutan, narasi opsional, data sintetis/dummy/open data; tampilkan alur inti, eksekusi agen nyata (tool calling/API/query), dan HITL; versi sama dengan deploy; YouTube unlisted atau Google Drive "anyone with link"; aktif sampai 19 Jan 23.59 | 6 Jan 23.59 | Dokumen + Dev 3 | URL video |

**Setelah 6 Jan:** kode, arsitektur, dan fitur inti dikunci. Yang boleh berubah hanya pitch deck. Finalis (5 tim) mengonfirmasi kehadiran ≤11 Jan 23.59, technical meeting 12 Jan, pitch deck ≤16 Jan 23.59, presentasi 17 Jan (10 menit + 10 menit Q&A), juara 20 Jan, awarding 30 Jan.

### 16.2 Kepatuhan submission

- Registrasi tim sudah selesai: 4 orang (GEMINI MAKE NO MISTAKE; ketua Paulus Ale Kristiawan; anggota Cezar Nareswara Respati, Bagaskara, Ghufron Ainun Najib). Susunan anggota terkunci; tidak ada pergantian anggota.
- Dilarang: plagiarisme, membeli konsep, dan klaim data/validasi yang tidak benar. Data sintetis wajib berlabel; sitasi data resmi memakai gaya IEEE.
- Deklarasikan penggunaan AI, library, dan lisensi; kode yang dikumpulkan harus sama dengan yang ter-deploy.
- Berkas dan tautan harus dapat diakses tanpa login (kecuali akun demo yang dicantumkan di README).

## 17. Pertanyaan terbuka

Bagian ini diputuskan Ghufron bersama tim.

### Q1. Stack teknologi — **diputuskan (Pass 5)**

**Keputusan 22 Des 2026: Next.js (App Router) + TypeScript + Supabase (Postgres, Auth, RLS) + Gemini Flash/Flash-Lite + Resend; deploy Vercel.** Alasan: lebih enak deploy & maintenance, database relasional untuk snapshot/transaksi, query terlihat juri, Gemini punya grounding pencarian.

| Pilihan | Kelebihan | Kekurangan |
|---|---|---|
| Next.js + Supabase (Postgres) + Gemini | Database relasional cocok untuk transaksi, snapshot, dan query yang ditunjukkan ke juri. Gemini memiliki fitur pencarian Google bawaan yang dapat dipakai DOPPELGANGER | Perlu menulis skema dan migrasi SQL |
| Next.js + Convex + Gemini | Sudah pernah dipakai tim di proyek lain, realtime bawaan | Bukan database relasional, query untuk juri kurang terlihat |
| FastAPI (Python) + React | Python nyaman untuk simulasi dan library agen | Dua codebase, waktu integrasi bertambah |

Keputusan ini juga menentukan penyedia LLM dan penyedia API pencarian web.

### Q2. Pembagian tim — **diputuskan (Pass 6)**

**Tim (22 Des 2026): GEMINI MAKE NO MISTAKE — Ketua Paulus Ale Kristiawan; anggota Cezar Nareswara Respati, Bagaskara, Ghufron Ainun Najib.** Susunan kerja: **4 orang — 3 pengembang + 1 dokumen.** Bila tinggal 3 orang: 2 pengembang + 1 dokumen; MIRROR/MORPH/PHOENIX otomatis dimatikan dan masuk roadmap.

| Peran | Tanggung jawab | Bukti selesai |
|---|---|---|
| Pengembang 1 | Agen, kontrak alat, ECHO, mesin hitung (BLACKBOX, CHRONOS, DOMINO) | Agen mengganti langkah sesuai hasil alat; angka cocok hitungan manual |
| Pengembang 2 | Backend, Supabase (skema, Auth, RLS), API pemasok tiruan, katalog demo, Resend, deploy | Snapshot/versi benar; idempotensi; URL live |
| Pengembang 3 | UI 4 permukaan, grafik, state UI, uji alur | Juri dapat menjalankan 4 permukaan tanpa bantuan |
| Dokumen | Proposal, README 9 bagian, video, poster, compliance, checklist submission | Semua file siap sebelum 6 Jan |

**Kapasitas (per 22 Des):** Ghufron ≥10 jam/hari; pengembang lain **[ASUMSI]** 4–6 jam/hari; dokumen 3–4 jam/hari. Total 4 orang ≈ 21–26 jam/hari; skenario 3 orang ≈ 17–20 jam/hari. Kalau jam anggota lain berbeda, yang digeser adalah jadwal/fitur tambahan, bukan modul inti.

### Q3. Lainnya

1. Dari mana angka acuan untuk usaha baru diambil (data publik, wawancara pelaku usaha, atau perkiraan tim yang ditandai jelas)?
2. **Ditutup (Pass 3):** data utama sintetis; wawancara pelaku usaha opsional dan tidak dijadikan syarat.
3. Data apa yang biasanya sudah dicatat pelaku usaha secara konsisten (penjualan, harga beli, limbah)?
4. Apakah bot Telegram masuk rencana pengembangan di proposal sebagai fitur lanjutan?
5. Asal-usul **Untungin**: proyek siapa, apakah ada kode/pengguna yang dipakai ulang, dan bagaimana deklarasinya di proposal serta surat orisinalitas?
6. **Ditutup (Pass 8):** tim 4 orang terdaftar — GEMINI MAKE NO MISTAKE; ketua Paulus Ale Kristiawan; anggota Cezar Nareswara Respati, Bagaskara, Ghufron Ainun Najib.

## 18. Risiko dan mitigasi

| Risiko | Mitigasi |
|---|---|
| Sembilan modul terlalu banyak untuk dua minggu | Bertingkat (§6.0): 6 modul inti dulu; Gate 1 2 Jan; MIRROR/MORPH/PHOENIX hanya bila inti hijau; yang belum stabil dimatikan lewat feature flag |
| Hasil pencarian web berubah atau gagal saat demo | Simpan hasil pencarian terakhir dengan waktu pencarian, batas waktu permintaan, dan katalog cadangan berlabel "data contoh" |
| Data sintetis dianggap tidak meyakinkan | Label "sintetis" di setiap layar + data card + generator ber-seed + sitasi data resmi + opsional observasi harga primer; posisikan sebagai alat uji keputusan, bukan validasi pasar |
| LLM salah hitung atau mengarang angka | Semua angka dari mesin hitung, LLM hanya menjelaskan |
| Agen menjalankan tindakan tanpa izin | Validasi persetujuan di backend dan uji tindakan tanpa izin harus nol |
| Pesan ke pemasok asli saat demo (spam, nomor salah) | Agen hanya mengirim email ke inbox tim (allowlist di server); kontak ke pemasok asli hanya lewat `wa.me`/`mailto:` yang dikirim manusia; satu kirim per approval; alamat asli & sumber ditampilkan di kartu |
| Prompt injection dari halaman hasil pencarian | Konten hanya diekstrak sebagai data; alat tulis hanya via approval; uji fixture injeksi di §15 |
| Approval bocor atau dipakai ulang | Token 256-bit sekali pakai, hash proposal, kedaluwarsa 30 menit, RLS, audit append-only |
| Ide serupa dari peserta lain (agen UMKM) | Tonjolkan simulasi bercabang, uji gangguan, pencarian pemasok sungguhan, dan alur persetujuan–eksekusi |
| Anggota sibuk atau keluar (tersisa 3 orang) | 3 pengembang + 1 dokumen (§17 Q2); bila 3 orang: 2 pengembang + 1 dokumen; fitur tambahan otomatis mati; dokumen tetap jalan paralel |
| Lupa/terlambat submit atau salah format | Checklist §16.1; submit dry-run 5 Jan 20.00; verifikasi di Dashboard (nama file, ukuran, jumlah halaman); target internal 5 Jan, bukan 6 Jan |
| Kuota API LLM atau pencarian habis saat penjurian | §11.1: cache 24 jam + fallback berantai (Gemini grounding → Tavily → cache → katalog berlabel) + batas per sesi/hari + kunci terpisah; pantau sisa kuota sampai 19 Januari 2027 |

## 19. Kaitan dengan rubrik Tech League

| Penilaian preliminary | Bobot | Bukti di CHRONOS |
|---|---:|---|
| Implementasi agen dan kolaborasi manusia | 25% | Pemecahan tujuan, pemilihan alat, perubahan rencana, dan persetujuan yang membatasi eksekusi |
| Fungsionalitas dan kualitas teknis | 20% | Aplikasi berjalan, pengujian bagian 15, transaksi tersimpan |
| Identifikasi masalah dan nilai solusi | 20% | Satu pelanggan utama (kedai kopi), sitasi data resmi (Kementerian UMKM/BPS), data card sintetis berlabel, perbandingan dengan proses manual |
| Arsitektur dan rekayasa teknis | 15% | Pemisahan agen, mesin hitung, database, pencarian web, dan layanan eksekusi |
| UI/UX dan poster | 10% | Perbandingan cabang yang terbaca, label sumber angka, QR preview |
| Dampak dan keberlanjutan | 10% | Batas bukti yang jujur (data sintetis berlabel), rencana pilot, dan fitur lanjutan |

Di final, demo dan eksekusi agen berbobot 30%, penguasaan teknis 25%, stabilitas 20%, presentasi 15%, dan UI/UX 10%.

---

## 20. Catatan revisi

- **v1.1 — Pass 1 (positioning, 22 Des 2026):** pelanggan utama dikunci ke pemilik kedai kopi independen; mode usaha baru dan studi kasus warung kelontong ditunda ke roadmap; tujuan, pengguna, demo, dan pemetaan rubrik disesuaikan. Scope modul (K3/K10) ditinjau pada Pass 2.
- **v1.2 — Pass 2 (scope, 22 Des 2026):** menetapkan tier **inti vs tambahan** (K3/K10), Gate 1 (2 Jan) & Gate 2 (4 Jan), 4 permukaan UI (K11); penyesuaian §6, §7, §13, §16, §18.
- **v1.3 — Pass 3 (data, 22 Des 2026):** K6 dikunci ke data sintetis berlabel (generator ber-seed, ≥3 skenario, data card), tanpa klaim validasi pasar; wawancara opsional; §4, §6.0, §7, §8, §12, §15–§18 disesuaikan.
- **v1.4 — Pass 4 (eksekusi, 22 Des 2026):** K8/K12 — aksi nyata: email permintaan sampel via Resend (mode demo → inbox tim) + tautan `wa.me` yang dibuka manusia; FR-27–FR-30, §10, §11, §14, §15, §18 disesuaikan.
- **v1.5 — Pass 4b (pencarian & kuota, 22 Des 2026):** K9 dikunci ke rantai Gemini Search grounding → Tavily → cache → katalog berlabel; K13 + §11.1 (anggaran, cache, batas, fallback, kunci); §18 disesuaikan.
- **v1.6 — Pass 5 (teknis, 22 Des 2026):** K14 stack dipilih; §9.1 kontrak alat + contoh proposal; §9.2 policy ECHO; §10.1 state machine approval + idempotensi/outbox; §10.2 keamanan; uji keamanan §15; risiko prompt injection; demo memakai email nyata.
- **v1.7 — Pass 6 (tim, 22 Des 2026):** K15 tim 3 pengembang + 1 dokumen (skenario 3 orang: 2 + 1) dan kapasitas jam; peran §17 Q2 ditulis ulang; risiko anggota keluar; jadwal mulai tanpa wawancara kedai.
- **v1.8 — Pass 7 (jadwal & deliverable, 22 Des 2026):** jadwal harian sampai 30 Jan; K16; §16.1 tiga dokumen + tiga tautan beserta format resmi (proposal, poster 4:5 1080×1350, video 90 dtk–3 mnt satu take, README 9 bagian); §16.2 kepatuhan; risiko submit; Q3 registrasi.
- **v1.9 — Pass 8 (final, 22 Des 2026):** identitas tim (GEMINI MAKE NO MISTAKE, ketua Paulus Ale Kristiawan, 4 anggota) di header, K15, Q2, §16.1 nama file, §16.2; perbaikan konsistensi penyedia pencarian/LLM, sisa wawancara, rubrik §19; status final; siap PR.
- **v1.9.1 — perbaikan kanal (22 Des 2026):** mode nyata Resend dihapus; email agen hanya ke inbox tim (allowlist); kontak ke pemasok asli lewat `mailto:`/`wa.me` yang dikirim manusia; K8, K12, §4, FR-27–FR-30, §9.1, §10, §11, §14, §15, §16, §18 disesuaikan.
