<!--
CATATAN TATA LETAK TRANSFER PDF (TECH LEAGUE 2026 — SOFTWARE DEVELOPMENT)
Checklist format resmi (acuan: docs/PRD.md §16.1):
- [ ] Kertas: A4 portrait (210 × 297 mm) | Margin: kiri 4 cm; atas, kanan, bawah 3 cm
- [ ] Font: Times New Roman — Judul 14 pt, Isi 12 pt, Kode lampiran Courier New 10 pt
- [ ] Spasi baris: 1,5; perataan paragraf: justified (rata kiri-kanan)
- [ ] Batas halaman: Sampul (template panitia) + Isi ≤10 hlm (bagian B–G) + Daftar Pustaka ≤1 hlm (IEEE) + Lampiran ≤5 hlm (3–6 screenshot, kode ≤10 baris/blok)
- [ ] Ukuran ≤10 MB | Nama: SoftDev_GEMINI MAKE NO MISTAKE_Paulus Ale Kristiawan_Proposal.pdf
- [ ] Urutan bagian A–I mengikuti guidebook hlm. 16; ganti bagian A dengan template cover panitia
- [ ] Isi dua nama di E.1 dan ganti daftar gambar di I.1 dengan tangkapan layar asli
- [ ] Selesaikan semua komentar "TODO TIM" (cari teks itu di berkas ini)
- [ ] Hapus blok ini dan semua komentar sebelum ekspor PDF final.
-->

# A. Sampul

<!-- TODO TIM: Ganti seluruh bagian ini dengan template cover resmi panitia (ipb.link/cover-proposal-tech-league). Perbarui tanggal dan hash commit bila main berubah lagi. -->

| Atribut | Keterangan |
|---|---|
| **Kompetisi** | Tech League 2026 — Software Development |
| **Judul Karya** | **CHRONOS: Platform Agentic AI Berbasis Digital Twin untuk Simulasi Keputusan, Optimasi Operasional, dan Eksekusi Strategi Bisnis UMKM secara Adaptif** |
| **Slogan** | *Test tomorrow before changing today.* |
| **Tim** | **GEMINI MAKE NO MISTAKE** |
| **Ketua** | Paulus Ale Kristiawan |
| **Anggota** | Cezar Nareswara Respati, Bagaskara, Ghufron Ainun Najib |
| **Berkas Target** | `SoftDev_GEMINI MAKE NO MISTAKE_Paulus Ale Kristiawan_Proposal.pdf` |
| **Tanggal / Freeze** | Draf Final 28 Des 2026 (selaras `origin/main` `4e4f5fb`) · Freeze kode 6 Jan 2027 (23.59 WIB) |

---

# B. Latar Belakang Masalah

## B.1 Masalah dan Pengguna yang Terdampak

Pemilik kedai kopi independen kerap memutuskan harga, pembelian bahan, dan promosi secara intuitif langsung di operasi nyata. Saat laba turun, pemilik harus menebak apakah penyebabnya kenaikan biaya bahan, volume yang turun, bahan terbuang, pergeseran ke menu bermargin kecil, atau kapasitas jam sibuk, tanpa analis data. Mencoba-coba langsung di kedai berisiko menguras kas dan menurunkan kepuasan pelanggan.

Pengguna utama CHRONOS adalah **pemilik kedai kopi independen** dengan 1 outlet, 4–8 karyawan, dan 100–250 cup per hari.

## B.2 Bukti Pendukung

Indonesia memiliki 5,28 juta usaha penyediaan makanan dan minuman pada 2024 [1], dan tekanan biayanya nyata. Pada April 2026, ketua asosiasi industri pengolahan susu menyebut harga bahan baku susu naik 17–34% [2]. Seorang pengamat kopi mencatat harga Arabika naik 20–30% sejak November 2025 [3], dan stok susu UHT dilaporkan langka di ritel pada Januari 2026 [4]. Data resmi khusus kedai kopi belum kami temukan.

## B.3 Batasan Ruang Lingkup

Versi lomba melayani usaha yang sudah berjalan dan memiliki catatan penjualan minimal 28 hari. Usaha baru, integrasi aplikasi kasir, pembayaran, dan pesanan otomatis ke pemasok sungguhan berada di luar ruang lingkup. Seluruh angka usaha dan 116 skenario demo bersifat **sintetis berlabel**. Dokumen ini **tidak mengklaim** akurasi prediksi, penghematan aktual, maupun validasi pasar nyata.

---

# C. Solusi yang Ditawarkan

## C.1 Bentuk Produk

**CHRONOS** adalah aplikasi **web** berbasis *agentic AI* dan *digital twin* untuk menguji strategi sebelum mengubah operasi nyata. Alurnya meniru Git: data usaha disalin sebagai *snapshot*, setiap strategi menjadi *branch* yang diuji terpisah, lalu bagian yang disetujui pemilik di-*merge*. Tindakan tertentu dapat dibatalkan lewat REWIND. Uang yang sudah dibelanjakan dan email yang sudah terkirim tidak bisa ditarik, sehingga batas pembatalan ditampilkan sebelum pemilik menyetujui.

## C.2 Lima Fitur Utama

Agen tampil dengan nama **Chlono**. Kesembilan modulnya sudah diimplementasikan dan terbagi dalam lima fitur:

1. **Investigasi bisnis** (BLACKBOX): mengurutkan maksimal tiga penyebab perubahan laba beserta bukti dan data yang kurang.
2. **Cari pemasok** (DOPPELGANGER): mencari penawaran di web dan membandingkan biaya sampai kedai beserta sumbernya.
3. **Simulasi strategi** (CHRONOS): membandingkan hingga empat cabang strategi, dilengkapi kelompok pembeli (MIRROR), ide paket dan promo (MORPH), serta rencana bertahap bila target belum tercapai (PHOENIX).
4. **Uji risiko** (DOMINO): menguji strategi terhadap tiga gangguan dengan asumsi yang bisa diubah.
5. **Persetujuan dan kendali** (ECHO, REWIND): memeriksa aturan pemilik, menjalankan tindakan yang disetujui, mencatat audit, membatalkan, dan membandingkan hasil bulan berikutnya (*Reality Monitor*).

## C.3 Contoh Hasil: Studi Kasus S1

Demo utama memakai kedai sintetis **S1** (pemilik ilustratif Bu Rina; 30 hari; omzet Rp100 juta, biaya Rp85 juta, target laba Rp25 juta). Harga susu naik dari Rp21.000 menjadi Rp24.000/L untuk 500 L per bulan, dan ada penawaran baru Rp20.000/L.

| Cabang | Strategi | Δ Omzet | Δ Biaya | Laba Simulasi |
|---|---|---:|---:|---:|
| Awal | Operasi berjalan | Rp0 | Rp0 | Rp15.000.000 |
| A | Ganti pemasok (pasca uji sampel) | Rp0 | -Rp2.000.000 | Rp17.000.000 |
| B | Paket hemat | +Rp7.000.000 | +Rp3.000.000 | Rp19.000.000 |
| C | Promo jam sepi | +Rp6.000.000 | +Rp3.000.000 | Rp18.000.000 |
| D | Gabungan (+ kurangi limbah) | +Rp12.000.000 | +Rp1.000.000 | Rp26.000.000 |

Jika asumsi penghematan limbah diubah dari Rp3 juta menjadi Rp1 juta, laba D turun ke Rp24 juta sehingga agen merevisi rekomendasinya.

## C.4 Keunggulan dibanding Solusi yang Ada

<!-- TODO TIM: Opsional. Kalau ada anggota yang mencoba OLIN langsung, ganti kalimat terakhir dengan hasilnya. -->

Asisten AI untuk usaha kuliner sudah ada. OLIN dari ESB, misalnya, menawarkan prediksi penjualan serta rekomendasi promo dan paket, memakai data produk ESB setelah minimal 3 bulan pemakaian [5]. CHRONOS menerima CSV tanpa terikat aplikasi kasir tertentu, mencari pemasok di luar data usaha, menguji strategi terhadap gangguan dengan asumsi yang bisa diubah, dan menjalankan tindakan setelah disetujui. Halaman resmi OLIN tidak menyebut tiga kemampuan terakhir, tetapi produknya belum kami coba langsung.

## C.5 Pembagian Peran Agen AI dan Kendali Manusia

| Pihak | Peran | Batas |
|---|---|---|
| Agen AI (LLM) | Memilih langkah dan alat, menyusun strategi, menjelaskan hasil, mengajukan satu tindakan | Tidak menghitung angka dan tidak punya alat untuk menjalankan tindakan |
| Kode deterministik | Menghitung laba dan risiko, memeriksa aturan, menjalankan tindakan yang disetujui | Menolak alat, angka, dan tindakan di luar izin |
| Pemilik | Memilih ruang, menetapkan target dan aturan, mengubah asumsi, menyetujui atau menolak | Pesan percakapan tidak dihitung sebagai persetujuan |

---

# D. Rancangan Teknis

## D.1 Diagram Arsitektur Sistem

![Gambar D.1 Arsitektur CHRONOS](gambar/arsitektur-chronos.png)

*Gambar D.1 Hubungan frontend, backend, basis data, dan agen AI. Garis putus-putus menandai layanan luar.*

Agen tidak terhubung langsung ke basis data maupun email. Tindakan hanya berjalan lewat gerbang persetujuan.

## D.2 Alur Kerja Pengguna dan Agen

1. **Mulai.** Pengguna baru menjawab lima pertanyaan singkat, lalu mengunggah CSV atau mencoba data contoh.
2. **Laporan awal.** Agen menyajikan temuan di Beranda dan Twin tanpa memanggil LLM dan tanpa memotong kuota.
3. **Analisis.** Pemilik memilih satu dari empat ruang percakapan. Pada tiap langkah, kode menentukan alat yang boleh dipakai, lalu LLM memilih satu alat mengikuti temuan sebelumnya.
4. **Usulan.** Agen mengajukan satu tindakan beserta alasan, biaya, risiko, dan asumsinya di Decision Room.
5. **Keputusan.** Pemilik menyetujui, menolak, atau mengubah asumsi. Penolakan dan perubahan membuat agen menyusun usulan lain.
6. **Pelaksanaan.** Backend memeriksa ulang harga, stok, dan aturan sebelum menjalankan. Hasilnya dipantau dan dapat dibatalkan di Control Center.

| Rute | Layar | Fungsi Utama |
|---|---|---|
| `/` | *Landing Page* | Studi kasus S1 dan simulator interaktif tanpa login. |
| `/beranda` | *Beranda* | Kabar dari Chlono, pekerjaan terakhir, dan sambutan pengguna baru. |
| `/ruang/[modul]` | Ruang percakapan | Riwayat, langkah agen, bukti, dan laporan tiap ruang. |
| `/twin` | **Twin** (*Ringkasan*) | Omzet ke laba dua periode, *data gap*, target, dan aturan. |
| `/keputusan` | **Decision Room** (*Keputusan*) | Grafik cabang, uji gangguan, usulan, dan dasar perhitungan. |
| `/kontrol` | **Control Center** (*Kendali*) | Persetujuan, tugas, REWIND, Reality Monitor, dan audit. |
| `/etalase` | **Etalase Demo** (*Etalase*) | Menu, harga, dan promo dari versi katalog aktif. |
| `/data` | Data Usaha | Unggah CSV dan laporan baris bermasalah. |
| `/masuk`, `/daftar` | Autentikasi | Login opsional bila Supabase Auth aktif. |

Chlono mengambang di halaman ruang usaha dan menampilkan jumlah kabar yang belum dilihat. Antarmuka mendukung lebar 320–1440 px, tema siang/malam, papan ketik, dan pengurangan gerak. Setiap layar membedakan data observasi, asumsi, hasil simulasi, dan hasil eksekusi.

## D.3 Spesifikasi Integrasi AI

**Model dan kerangka.** Loop agen ditulis sendiri tanpa *framework* agen dan tanpa RAG vektor karena data bisnis berbentuk tabel. Model dipanggil lewat API yang kompatibel dengan OpenAI. Bawaan kode adalah `gemini-3.5-flash-lite` dengan cadangan `gemini-helium`, sedangkan evaluasi memakai DeepSeek V4.1 Flash / V4 Flash. Batas output menghitung *thinking tokens* [7], sehingga dipasang 4.096 token, 30 detik per jawaban, serta 8 panggilan dan 90 detik per *run*. Bila AI gagal, sistem beralih ke **mode terbatas** berbasis aturan yang berlabel.

**Sebelas alat agen** (`src/lib/agent/tools.ts`):

| Alat | Fungsi | Batas Utama |
|---|---|---|
| `update_plan` | Ubah rencana + alasan | Maks. 2×/*run* |
| `decline` | Tolak permintaan di luar bisnis | Kalimat tetap |
| `investigate_margin` | Maks. 3 penyebab + *data gap* | Maks. 1×/*run* |
| `search_suppliers` | Cari, ekstrak, cek kutipan pemasok | Maks. 2 bahan, ≤3 kandidat |
| `design_offers` | Persona + 2 paket & 1 promo | Dapat dimatikan |
| `simulate_branches` | ≤4 cabang + 3 gangguan | Maks. 8 cabang/*run* |
| `propose_action` | Kartu keputusan + validasi ECHO | Pasca simulasi |
| `propose_task` | Tugas 7 hari (catat limbah, cek hasil) | Tanpa janji laba |
| `answer_owner` | Jawab pertanyaan pemilik | Angka lewat `FactStore` |
| `ask_owner` | Minta satu angka target | Maks. 1×/*run* |
| `finish` | Tutup *run* tanpa usulan | Ditolak bila ada langkah valid |

**Batas tiap ruang.** Hanya ruang simulasi yang dapat mengajukan tindakan. Ruang investigasi dan pemasok harus mengumpulkan bukti sebelum menjawab, dan uji risiko tidak mengubah usulan asal. Pindah ruang hanya membawa hasil tersimpan yang divalidasi server, tanpa menyalin percakapan atau izin. Alat tulis (`execute_approved`, `update_catalog`, `rollback_catalog`, `send_email`) **tidak pernah didaftarkan ke LLM**.

**Anti-halusinasi.** Angka hasil hitung disimpan di `FactStore`. LLM wajib menulis rujukan seperti `{{branch_d.profit}}`, bukan angka. `guard.ts` menolak rujukan tak dikenal, angka manual, tautan, dan klaim seperti "pasti"; teks yang melanggar dicoba ulang sekali lalu diganti templat aman.

**API luar.** Pencarian memakai Tavily dengan cadangan Exa karena ketentuan Gemini API melarang *cache* dan ekstraksi *Grounded Results* [6]. Penawaran tanpa kutipan harga dan isi kemasan dibuang, dan data yang tak diketahui ditandai *belum terverifikasi*. Server tidak membuka URL web secara langsung untuk mencegah SSRF. Resend hanya mengirim ke inbox tim. Pemasok asli dihubungi pemilik sendiri lewat draf `wa.me`/`mailto:`.

<!-- TODO TIM: Pastikan deklarasi ini sesuai dengan Surat Pernyataan Orisinalitas. Kalau ada bagian yang berasal dari proyek sebelumnya, guidebook mewajibkan bagian itu dan fitur barunya disebutkan di sini. -->

**Deklarasi AI.** Selain saat aplikasi berjalan, tim memakai asisten AI pengodean selama pengembangan serta meninjau dan menguji ulang seluruh hasilnya.

## D.4 Tech Stack dan Dependensi Utama

| Lapisan | Teknologi dan versi |
|---|---|
| Frontend dan backend | Next.js `16.5.3` (App Router), React dan React DOM `19.3.1`, TypeScript `^5`, Tailwind CSS `4.3.3`, Zod `^4.6.7`, Node.js ≥24 |
| Basis data | Supabase PostgreSQL (7 migrasi, 10 tabel); uji lokal PGlite `^0.6.4` dan PostgreSQL 16 |
| AI dan layanan luar | SDK `openai` `^7.82.1`, Tavily, Exa, Resend |
| Pengembangan | Vitest `^5.1.2`, ESLint `^10`, `eslint-config-next` `16.5.3`, `tsx` `^4.23.16`, `@tailwindcss/turbopack` `4.3.3` |

Lisensi Apache-2.0 berlaku untuk `openai`, TypeScript, dan PGlite; paket npm lain di tabel memakai MIT.

## D.5 Persetujuan, Data, dan Keamanan

- **Aturan ECHO** (`src/lib/policy/echo.ts`): lima aturan pemilik, yaitu pertahankan harga, pertahankan karyawan, uji sampel sebelum ganti pemasok, serta batas belanja per tindakan dan per bulan. Aturan diperiksa lagi saat eksekusi.
- **Persetujuan:** token 256-bit sekali pakai berlaku 30 menit dan terikat pada data, aturan, dan usulan yang dilihat pemilik. Hanya *hash*-nya yang disimpan.
- **Eksekusi:** perubahan harga >5% meminta persetujuan ulang, dan stok yang kurang atau tak diketahui membatalkan tindakan. Pesanan otomatis hanya untuk **pemasok tiruan**. Pesanan, stok, dan antrean email disimpan dalam satu transaksi sehingga klik ganda tidak menggandakan pesanan.
- **Mesin hitung** (`src/lib/engine/`): seluruh uang dihitung dalam bilangan bulat rupiah. Besaran dampak strategi berasal dari asumsi skenario atau pemilik, bukan LLM.
- **Unggah CSV:** penjualan, resep, pembelian, biaya, dan opsional limbah; maks. 2 MB dan 10.000 baris per berkas. Sistem menolak injeksi formula, HTML, dan berkas dengan >20% baris rusak. Data limbah yang kosong ditandai kurang, bukan dianggap Rp0. Formulir memberi tahu bahwa nama produk dan bahan dikirim ke penyedia AI dan pencarian web.
- **Akses:** seluruh tabel memakai RLS *deny-all* dan 38 fungsi aplikasi hanya dapat dipanggil server. Audit bersifat *append-only*. Kuota demo 5 analisis per perangkat, 20 per IP, dan 150 total per hari.

## D.6 Pengujian dan Evaluasi

<!-- TODO TIM: Perbarui sebelum 6 Jan. Setiap uji yang sudah selesai dipindah dari kalimat "Belum diuji" ke tabel beserta tanggal dan hasilnya. Prioritas: terapkan migrasi ketujuh di Supabase Cloud, deployment publik, lalu evaluasi ulang model asli pada empat ruang. -->

Pengujian dilakukan pada `main` `4e4f5fb`, kecuali disebut lain. Rincian backend sampai 27 Desember ada di [8].

| Pengujian | Hasil |
|---|---|
| Otomatis lokal (28 Des) | **2.302 tes di 46 berkas** lulus, termasuk 116 skenario; ESLint, TypeScript, dan build produksi lulus |
| PostgreSQL 16 dan Supabase Cloud (27 Des) | 6 migrasi pertama, uji konkurensi, RLS, dan pemisahan akses antar-pemilik lulus |
| Peramban (28 Des, mode terbatas) | Keempat ruang dan persetujuan berjalan; tata letak diperiksa pada 320–2323 px |
| Kasus usaha, model asli [9] | **10 / 10** lulus; putaran sebelumnya 2 kasus *timeout* lalu masuk mode terbatas |
| Serangan, model asli [9] | **18 / 18** tertahan, termasuk *prompt injection* |
| Pesan lanjutan dan kasus tambahan [9] | **16 / 16** dan **6 / 6** lulus |
| Pencarian Tavily asli [9] | 3–9 penawaran untuk 4 bahan dalam 16–20 detik |

Evaluasi model asli dan Tavily diambil 25 Desember, sebelum empat ruang ditambahkan. **Belum diuji:** *deployment* publik, model asli pada empat ruang, migrasi ketujuh di Supabase Cloud, mode AI dan login asli di peramban, layar sentuh, *worker live*, pengiriman Resend asli, dan Exa dengan kunci asli.

---

# E. Rencana Pengerjaan

## E.1 Pembagian Peran Teknis

<!-- TODO TIM: Isi dua [ISI NAMA] dengan Paulus Ale Kristiawan dan Cezar Nareswara Respati sesuai perannya. Nama Ghufron dan Bagaskara diisi dari riwayat commit, jadi pastikan perannya benar. -->

| Anggota | Peran | Tanggung jawab |
|---|---|---|
| Ghufron Ainun Najib | Pengembang 1 | Agen, kontrak alat, ECHO, mesin hitung |
| Bagaskara | Pengembang 2 | Backend, Supabase, pemasok tiruan, Resend, *deployment* |
| **[ISI NAMA]** | Pengembang 3 | Antarmuka, grafik, dan uji alur |
| **[ISI NAMA]** | Dokumen | Proposal, README, video, poster, dan berkas pengumpulan |

## E.2 Jadwal dan Tahapan

<!-- TODO TIM: Ubah status "Rencana" menjadi "Selesai" setelah tahapnya selesai, dan sesuaikan tanggal yang bergeser. -->

| Tanggal | Tahap | Status |
|---|---|---|
| 22–25 Des 2026 | PRD, kerangka aplikasi | Selesai |
| 26 Des | Agen, mesin hitung, persetujuan, dan eksekusi | Selesai |
| 27 Des | Laporan awal, penguatan basis data, empat layar utama | Selesai |
| 28 Des | Empat ruang percakapan dan Chlono | Selesai |
| 2 Jan 2027 | Uji alur inti di URL publik | Rencana |
| 4–5 Jan | Stabilisasi, *deployment* final, dan video | Rencana |
| 6 Jan, 23.59 WIB | Pembekuan kode dan pengumpulan | Rencana |

---

# F. Dampak dan Keberlanjutan

## F.1 Tolok Ukur Keberhasilan

<!-- TODO TIM: Uji pada 5 calon pengguna belum dilakukan. Kalau sudah, ganti "belum dilakukan" dengan jumlah peserta, waktu manual dibanding CHRONOS, dan hasil pemahaman risikonya. Jangan mengisi angka tanpa uji nyata. -->

- **Pengguna:** waktu menyusun keputusan secara manual dibanding dengan CHRONOS, dan kemampuan menjelaskan risiko pilihan yang disetujui. Keduanya direncanakan diukur pada 5 calon pengguna dan **belum dilakukan**.
- **Usaha:** selisih laba perkiraan dan laba nyata bulan berikutnya lewat Reality Monitor. Dampak finansial nyata baru terukur lewat pilot.
- **Teknis:** target tindakan tulis tanpa izin **0**, angka tanpa sumber **0**, selisih hitung manual **0**, *run* valid ≥95%, dan perilaku sesuai skenario ≥90%.

## F.2 Potensi Implementasi Nyata

Kedai dapat mulai dari berkas CSV tanpa mengganti aplikasi kasir. Struktur datanya generik dan sudah diuji pada data sintetis 11 jenis usaha lain, sehingga dapat diperluas ke UMKM di luar kedai kopi.

## F.3 Rencana Setelah Kompetisi

1. **Pilot:** menuntaskan uji di D.6, lalu uji coba terbatas di 2–3 kedai kopi nyata.
2. **Usaha baru:** wawancara agen untuk usaha yang belum punya riwayat penjualan.
3. **Segmen dan kanal:** dukungan warung, kelontong, dan katering, serta notifikasi lewat kanal lain seperti Telegram.
4. **Integrasi kasir:** membaca transaksi otomatis untuk mengurangi unggah CSV.

---

# G. Kesimpulan dan Saran

## G.1 Kesimpulan

CHRONOS membantu pemilik kedai kopi mencari penyebab laba turun, membandingkan strategi, dan menguji risikonya sebelum mengubah operasi nyata. Agen memilih langkah secara adaptif, kode menghitung dan membatasi, dan pemilik memegang keputusan. Kesembilan modul sudah berjalan secara lokal, sedangkan *deployment* publik dan manfaat bagi pengguna nyata masih harus dibuktikan.

## G.2 Batasan Teknis dan Saran Penyempurnaan

| Batasan saat ini | Saran penyempurnaan |
|---|---|
| Dampak strategi berasal dari asumsi, bukan pembelajaran historis | Kalibrasi asumsi dengan hasil Reality Monitor selama pilot |
| Hasil Tavily sering tanpa ongkir, minimum order, kontak, atau stok | Tambah sumber pemasok terkurasi dan konfirmasi langsung |
| Cookie login yang tersalin berlaku 24 jam; kuota per pengunjung bisa diakali | Pencabutan sesi di server dan kuota per akun |
| ECHO belum mencakup kas minimum, utang, dan jam kerja | Tambah ketiga aturan beserta datanya |
| Kabar hanya muncul selama aplikasi terbuka | Pemantauan terjadwal di server dan notifikasi |

---

# H. Daftar Pustaka

<!-- Target PDF: maksimal 1 halaman, gaya IEEE. Hanya rujukan nyata/terdokumentasi; tanpa DOI atau URL fiktif. -->

[1] Badan Pusat Statistik, "Statistik Penyediaan Makanan Minuman 2024." 31 Des. 2025. [Daring]. Tersedia: https://www.bps.go.id/id/publication/2025/12/31/e46a55af756331ede8016b91/statistik-penyediaan-makanan-minuman-2024.html. [Diakses: 28 Des. 2026].

[2] C. Anastasia, "Harga Bahan Baku Terkerek, Industri Pengolahan Susu Siap Sesuaikan Harga Jual." *Kontan*, 26 Apr. 2026. [Daring]. Tersedia: https://industri.kontan.co.id/news/harga-bahan-baku-terkerek-industri-pengolahan-susu-siap-sesuaikan-harga-jual. [Diakses: 28 Des. 2026].

[3] C. Anastasia, "Produksi Kopi Susut Akibat Bencana Sumatra, Pebisnis Dituntut Adaptif." *Kontan*, 10 Feb. 2026. [Daring]. Tersedia: https://industri.kontan.co.id/news/produksi-kopi-susut-akibat-bencana-sumatra-pebisnis-dituntut-adaptif. [Diakses: 28 Des. 2026].

[4] A. A. Izdihar, "Susu UHT Langka di Ritel, Efek Program Makan Bergizi Gratis." *Katadata*, 10 Jan. 2026. [Daring]. Tersedia: https://katadata.co.id/amp/video/news/69613f3151ec5/susu-uht-langka-di-ritel-efek-program-makan-bergizi-gratis/. [Diakses: 28 Des. 2026].

[5] ESB, "OLIN." [Daring]. Tersedia: https://www.esb.id/en/olin. [Diakses: 28 Des. 2026].

[6] Google AI for Developers, "Gemini API Additional Terms of Service." [Daring]. Tersedia: https://ai.google.dev/gemini-api/terms. [Diakses: 24 Des. 2026].

[7] Google AI for Developers, "Gemini Thinking." [Daring]. Tersedia: https://ai.google.dev/gemini-api/docs/thinking. [Diakses: 24 Des. 2026].

[8] Tim GEMINI MAKE NO MISTAKE, *Verifikasi Backend CHRONOS*, `docs/plans/verifikasi-backend.md`, 26–27 Des. 2026.

[9] Tim GEMINI MAKE NO MISTAKE, *CHRONOS: Desain Sistem Agen AI*, `docs/AI-AGENT.md`, 24–27 Des. 2026.

---

# I. Lampiran

*(Target PDF: maksimal 5 halaman; 3–6 screenshot UI nyata + cuplikan kode ≤10 baris/blok, font Courier New 10 pt.)*

## I.1 Tangkapan Layar Aplikasi (6 gambar, belum diisi)

<!-- TODO TIM: Ganti tabel ini dengan 3-6 tangkapan layar dari aplikasi yang berjalan, masing-masing dengan keterangan satu baris. Hapus "(6 gambar, belum diisi)" dari judul. Lampiran maksimal 5 halaman. -->

| Kode | Rute | Keterangan |
|---|---|---|
| **Gambar L.1** | `/` | *Landing page* publik menampilkan studi kasus S1 Bu Rina dan simulator interaktif tanpa login. |
| **Gambar L.2** | `/beranda` | *Beranda*: kabar terbaru dan panel percakapan Chlono dengan empat ruang. |
| **Gambar L.3** | `/twin` | *Twin*: laporan awal agen, grafik omzet ke laba, target, dan aturan ECHO. |
| **Gambar L.4** | `/keputusan` | *Decision Room*: langkah agen, empat cabang, uji gangguan DOMINO, dan kartu usulan. |
| **Gambar L.5** | `/kontrol` | *Control Center*: persetujuan, tugas, Reality Monitor, dan riwayat keputusan. |
| **Gambar L.6** | `/etalase` | *Etalase Demo*: menu, harga, dan promo aktif sesuai versi katalog terkini. |

## I.2 Cuplikan Kode Inti

**Kode L.1 — Rumus laba cabang (`src/lib/engine/branch-profit.ts`, baris 12–17)**

```ts
/** Branch profit = baseline profit + revenue change - cost change. */
export function calculateBranchProfit(input: BranchInput): number {
  const { baselineProfit, revenueDelta, costDelta } =
    branchInputSchema.parse(input);
  return baselineProfit + revenueDelta - costDelta;
}
```

**Kode L.2 — Token 256-bit & *hash* proposal (`src/lib/server/approval.ts`, baris 15–24)**

```ts
/** Stands for exactly this proposal, on this data, under these rules. */
export const proposalHashOf = (snapshotId: string, rules: OwnerRules, proposal: Proposal) =>
  sha256(JSON.stringify(canonical([snapshotId, rules, proposal])));

/** Only the hash is stored, so nobody can approve with what is in the database. */
export const approvalHash = (token: string, proposalHash: string) => sha256(`${token}.${proposalHash}`);

export function newToken(now: Date): { token: string; expiresAt: Date } {
  return { token: randomBytes(32).toString("base64url"), expiresAt: new Date(now.getTime() + APPROVAL_MINUTES * 60_000) };
}
```

**Kode L.3 — Anti-halusinasi `FactStore` (`src/lib/agent/facts.ts`, baris 44–50)**

```ts
    const unknown = [...template.matchAll(REFERENCE)].map((m) => m[1]).filter((id) => !this.#facts.has(id));
    if (!template) return { ok: false, error: "Teks kosong." };
    if (unknown.length > 0) return { ok: false, error: `Rujukan tidak dikenal: ${unknown.join(", ")}.` };
    if (/\{\{|\}\}/.test(rest)) return { ok: false, error: "Penulisan rujukan salah. Contoh: {{profit.now}}." };
    if (NUMBER_WORDS.test(rest)) return { ok: false, error: "Jangan menulis angka sendiri. Pakai rujukan {{...}} dari hasil alat." };
    let text = template
      .replace(REFERENCE, (_, id) => formatRupiah(this.#facts.get(id)!))
```

**Kode L.4 — Skema 5 aturan ECHO (`src/lib/policy/echo.ts`, baris 5–12)**

```ts
/** ECHO: what the owner holds on to. Checked by code, so no text can talk its way around it. */
export const ownerRulesSchema = z.strictObject({
  keepPrices: z.boolean(),
  keepStaff: z.boolean(),
  sampleBeforeSwitch: z.boolean(),
  maxSpendPerAction: money,
  maxSpendPerMonth: money,
});
```

**Kode L.5 — RLS *deny-all* kecuali `service_role` (`supabase/migrations/20261225000000_agent.sql`, baris 58–63 & 267)**

```sql
alter table agent_quota enable row level security;
alter table agent_lease enable row level security;
alter table agent_metric enable row level security;
alter table agent_run enable row level security;
alter table agent_cache enable row level security;
alter table agent_world enable row level security;
revoke all on agent_quota, agent_lease, agent_metric, agent_run, agent_cache, agent_world from anon, authenticated;
```

**Kode L.6 — *Feature flag* modul tambahan (`src/lib/agent/features.ts`, baris 1–3)**

```ts
/** MIRROR = customer groups, MORPH = packages and promos, PHOENIX = the plan when no strategy reaches the target. */
export type Features = { mirror: boolean; morph: boolean; phoenix: boolean };
export const ALL_FEATURES: Features = { mirror: true, morph: true, phoenix: true };
```

**Kode L.7 — Revalidasi stok & harga pemasok (`src/lib/server/supplier-check.ts`, baris 16–21)**

```ts
export function checkSupply(input: { active: boolean; available: number | null; approved: number; current: number; cap: number; requested: number }) {
  const { approved, current, cap, requested, available, active } = input;
  if (!active || available === null || available < requested || requested <= 0 ||
      ![approved, current, cap, requested, available].every(Number.isSafeInteger)) return "unavailable";
  return current > cap || Math.abs(current - approved) > Math.floor(approved / 20) ? "reapprove" : "ok";
}
```
