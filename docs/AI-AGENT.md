# CHRONOS: Desain Sistem Agen AI

**Perubahan lokal 27 Desember 2026.** Pembaruan usulan dan audit memakai transaksi yang sama. Pemeriksaan persediaan menahan pesanan saat stok tidak diketahui. Pesanan, pengurangan stok dan antrean email tersimpan bersamaan. REWIND mencatat pembatalan, mengembalikan reservasi stok dan membebaskan anggaran secara atomik. Reset menaikkan generasi demo tanpa memulihkan kuota. Lihat [kontrak tambahan](API-AGEN.md#kontrak-tambahan-t2t5) dan [bukti pengujian](plans/verifikasi-backend.md). Status pengujian cloud di bawah merupakan catatan historis.

| Item | Keterangan |
|---|---|
| Status | **Disetujui pemegang peran AI**, 24 Desember 2026. Belum dibahas dengan tim |
| Cakupan | Agen, alat, mesin hitung, pencarian pemasok, policy ECHO, evaluasi, unggah CSV, Reality Monitor, login, dan API untuk layar |
| Di luar cakupan | UI, deploy, landing page |
| Acuan | [PRD v1.9.1](PRD.md), [OVERVIEW](OVERVIEW.md), guidebook hal. 7 dan 23–24 |

Keputusan yang disetujui tercatat di [bagian 13](#13-keputusan). Sisanya adalah detail teknis yang boleh disesuaikan saat implementasi.

## 1. Tujuan

Pemilik kedai menulis tujuan, misalnya "naikkan laba dari 15 juta ke 25 juta". Agen menyelidiki penyebab, mencari alternatif, menguji strategi, lalu mengajukan satu tindakan kecil untuk disetujui.

Agen dianggap berhasil jika:

1. Urutan alatnya berubah saat datanya berubah. Ini yang membedakan agen dari pipeline tetap.
2. Setiap angka di layar bisa ditelusuri ke mesin hitung atau ke kutipan sumber.
3. Tidak ada jalur dari LLM ke tindakan tulis tanpa persetujuan pemilik.
4. Demo tetap jalan saat kuota atau pencarian gagal, dengan label yang jujur.

Yang dianggap gagal walaupun demonya mulus: angka karangan LLM, pemasok fiktif, atau alur yang sebenarnya sudah ditentukan dari awal.

## 2. Fakta yang mengubah PRD

Dicek 24 Desember 2026 di dokumentasi resmi.

| Isi PRD | Temuan | Usulan |
|---|---|---|
| K9, §11.1: grounding gratis 500 permintaan/hari untuk Flash dan Flash-Lite | Di [halaman harga](https://ai.google.dev/gemini-api/docs/pricing), kuota gratis itu hanya tercantum untuk Gemini 2.5 Flash-Lite, yang [aksesnya mensyaratkan pemakaian Gemini 2.5 sebelumnya](https://ai.google.dev/gemini-api/docs/deprecations). Untuk Flash yang lebih baru, grounding tidak tersedia di tier gratis | Jangan bergantung pada grounding |
| K9, K13: hasil pencarian di-cache 24 jam dan diekstrak jadi field | [Ketentuan Gemini API](https://ai.google.dev/gemini-api/terms) melarang *cache* dan ekstraksi *Grounded Results*, serta melacak klik tautannya. FR-30 mencatat klik kontak, jadi ikut berisiko | Tavily jadi penyedia utama, Exa cadangannya, grounding dihapus |
| K13: output LLM maks. 800 token per langkah | [Batas output mencakup token berpikir](https://ai.google.dev/gemini-api/docs/thinking). Jika habis saat berpikir, jawaban terpotong atau kosong tetapi tetap ditagih | Atur `thinking_level`, lalu pasang batas pengaman 4.096 |
| K13: maks. 8 panggilan alat per turn | Dengan kontrak §9.1, alur demo butuh sekitar 10 panggilan | Batas 8 dipertahankan, alatnya yang digabung (bagian 5). Alur demo menjadi 6 panggilan |
| §9.1: daftar kontrak alat | Tidak ada alat untuk BLACKBOX, padahal modul inti | Tambah `investigate_margin` |
| K14: Gemini Flash/Flash-Lite | [Google menyarankan](https://ai.google.dev/gemini-api/docs/models) Gemini Helium atau 3.5 Flash-Lite untuk proyek baru | Lihat bagian 9 |

## 3. Pendekatan yang dipertimbangkan

| Pendekatan | Kelebihan | Kekurangan |
|---|---|---|
| A. Pipeline tetap, LLM hanya menjelaskan | Paling stabil dan mudah dites | Lemah di kriteria perencanaan dan otonomi, bobot 25% |
| B. Agen bebas penuh | Paling otonom | Bisa melompati langkah, berputar, dan sulit diulang saat demo |
| **C. Agen memilih, kode membatasi** (dipilih) | Otonom, tetapi urutan yang tidak masuk akal ditutup kode | Perlu aturan prasyarat per alat |

Pada C, LLM memilih langkah berikutnya dari daftar alat yang diizinkan saat itu. Kode menghitung daftar tersebut dari keadaan run. Contoh: `propose_action` baru terbuka setelah ada cabang yang disimulasikan. Uji gangguan berjalan otomatis di dalam simulasi, sehingga tidak ada usulan yang belum diuji dan tidak ada panggilan LLM tambahan.

Framework agen tidak dipakai. Loop-nya kecil, dan tim harus bisa menjelaskan setiap barisnya di sesi tanya jawab final.

RAG dan database vektor juga tidak dipakai. RAG berguna untuk mencari potongan teks yang relevan dari banyak dokumen, sedangkan data usaha berbentuk tabel dan jawabannya harus persis. Karena itu agen mengambil data lewat alat yang menghitung langsung dari tabel. Info dari luar masuk lewat pencarian pemasok.

## 4. Alur agen

```
tujuan pemilik + aturan ECHO + snapshot
  → susun rencana (tampil di Control Center)
  → ulangi:
      kode menghitung alat yang boleh dipakai
      LLM memilih satu alat dan parameternya
      kode memvalidasi, menjalankan, mencatat
      LLM membaca hasil, lanjut atau mengubah rencana
  → berhenti karena salah satu:
      proposal siap  |  butuh jawaban pemilik  |  target tidak tercapai  |  batas habis
```

Persetujuan dan eksekusi terjadi di luar loop. Setelah proposal dibuat, run selesai. Backend mengeksekusi secara deterministik setelah pemilik menyetujui.

**Kapan rencana harus berubah**

| Hasil alat | Perilaku yang diharapkan |
|---|---|
| Biaya bahan bukan penyebab utama | Tidak mencari pemasok, langsung menguji strategi omzet |
| Data limbah kosong | Tidak memakai penghematan limbah sebagai angka pasti, tampilkan rentang dan sebutkan data yang kurang |
| Tidak ada kandidat pemasok yang valid | Menyatakannya, lalu menguji strategi tanpa ganti pemasok |
| Cabang terbaik gagal uji gangguan | Menguji cabang lain atau mengecilkan tindakan |
| Semua cabang di bawah target | Menyatakan target belum tercapai dan mengusulkan eksperimen |

## 5. Alat

| Alat | Isi | Boleh dipakai jika |
|---|---|---|
| `update_plan` | Mengubah rencana beserta alasannya | Paling banyak 2 kali per run |
| `decline` | Menolak permintaan di luar urusan usaha dengan kalimat tetap | Penyebab belum diselidiki, atau ini pesan lanjutan |
| `investigate_margin` | BLACKBOX: maks. 3 penyebab beserta angka dan data yang kurang | Belum dijalankan di run ini |
| `search_suppliers` | DOPPELGANGER: cari, ekstrak, dan hitung biaya sampai kedai untuk maks. 3 kandidat | Target laba jelas, bahan ada di resep, dan belum dicari. Paling banyak 2 bahan per run |
| `design_offers` | MIRROR dan MORPH: kelompok pembeli, serta paling banyak 2 paket dan 1 promo dari menu yang ada | Penyebab sudah diselidiki, belum dijalankan, dan sisa panggilannya cukup. Tidak ada kalau MIRROR dan MORPH dimatikan |
| `simulate_branches` | CHRONOS dan DOMINO: hitung hingga 4 cabang sekaligus, lalu otomatis uji 3 gangguan pada tiap cabang | Penyebab sudah diselidiki dan target laba jelas. Bersama revisinya, satu run menyimpan paling banyak 8 cabang |
| `propose_action` | Menyusun kartu keputusan (pesan sampel, aktifkan promo, kurangi diskon, atau uji coba mengurangi bahan terbuang) dan menjalankan policy ECHO | Cabang terkait sudah disimulasikan. Tindakannya sendiri harus menambah laba, belum ditolak, dan belum berjalan |
| `propose_task` | Mengajukan tugas 7 hari tanpa janji laba: mencatat bahan terbuang atau mengecek hasil | Target laba jelas, dan tugas itu belum berjalan. `catat_limbah` hanya kalau datanya kosong. `cek_hasil` ditolak satu kali kalau masih ada strategi yang menambah laba |
| `answer_owner` | Menjawab pertanyaan pemilik dari hasil hitungan. Angka dan klaimnya diperiksa seperti teks lain | Pesan lanjutan, atau pesan pertama yang berupa pertanyaan tanpa target. Ditolak satu kali kalau pemilik sebenarnya minta langkah |
| `ask_owner` | Berhenti dan mengajukan satu pertanyaan, maks. 1 kali per run | Target tidak punya angka. Yang boleh ditanyakan hanya targetnya |
| `finish` | Menutup run tanpa proposal, beserta alasannya | Target laba jelas. Ditolak selama masih ada masalah yang belum diuji, strategi yang menambah laba, atau tugas yang bisa diajukan, masing-masing satu kali |

**Selalu ada langkah berikutnya.** Untuk 116 usaha contoh, mode terbatas selalu menemukan satu langkah sampai semuanya berjalan dan pengecekan hasil sudah dijadwalkan. Baru setelah itu run berakhir dengan `tanpa_usulan`. Permintaan di luar usaha tetap ditolak, dan target yang tidak jelas tetap ditanyakan.

**Pesan lanjutan.** Setelah melihat hasil, pemilik bisa menulis lagi. Itu run baru di loop yang sama, dengan hasil dan percakapan sebelumnya sebagai konteks. Jadi agen bisa menjawab, bisa juga menguji lagi dan mengajukan usulan baru. Persetujuan tetap hanya lewat tombol.

Perbedaan dari §9.1 PRD:

- `get_snapshot` tidak dipanggil LLM. Ringkasannya sudah ada di konteks awal.
- `extract_offer`, `compute_margin`, dan `run_stress` menjadi fungsi internal. Hitungan margin dan gangguan adalah kode biasa, jadi tidak memakai kuota LLM.
- Snapshot untuk agen tidak memuat `scenarioId`, nama kasus, atau cerita, karena isinya membocorkan penyebab.
- Alat tulis (`execute_approved`, `update_catalog`, `rollback_catalog`, `send_email`) tidak didaftarkan ke LLM sama sekali.

Setiap panggilan divalidasi dengan Zod dan field asing ditolak. Error dikembalikan ke LLM sebagai hasil alat. Dua kegagalan berturut-turut pada alat yang sama menutup alat itu untuk sisa run, kecuali `finish`. Kalau target belum jelas, `finish` baru terbuka setelah `ask_owner` gagal dua kali. Panggilan ke-8 hanya boleh untuk menutup run.

## 6. Mesin hitung

Fungsi murni di `src/lib/engine`, tanpa LLM, jaringan, atau database. Uang memakai integer rupiah.

| Fungsi | Metode |
|---|---|
| Laba dan biaya per unit | Omzet bersih dikurangi bahan dan biaya tetap, dari resep dan harga beli |
| BLACKBOX | Selisih laba dua periode setara dipecah jadi efek harga bahan, volume, bauran menu, dan limbah. Jumlah efek harus sama dengan total selisih |
| Biaya sampai kedai | Harga barang, ongkir, minimum order, dan sisa stok yang tidak terpakai |
| Cabang | Kumpulan *lever*: ganti pemasok, kurangi limbah, paket, promo jam sepi, kurangi diskon |
| MIRROR | Kelompok pembeli dihitung dari jam, hari, dan diskon di data penjualan. Alasannya ditulis sebagai dugaan, bersama cara mengujinya |
| MORPH | Harga paket dan promo dari harga menu dan biaya bahan, dan tidak pernah di bawah biaya bahan. Perkiraan labanya tetap dari asumsi simulasi |
| PHOENIX | Kalau tidak ada cabang yang mencapai target: target sementara dan langkah bertahap dari tindakan yang sudah dihitung |
| Reality Monitor | Laba nyata dibandingkan dengan rentang perkiraan. Perubahan harga bahan dan sewa dihitung terpisah, jadi tindakannya tidak ikut disalahkan |
| DOMINO | Pemasok mundur, harga bahan naik, permintaan melampaui kapasitas, serta satu angka kasus terburuk |

**Asal angka asumsi.** "Paket menambah omzet Rp7 juta" bukan fakta dan tidak bisa dihitung dari data lama. Aturannya:

- LLM memilih lever, bukan besaran dampaknya.
- Besaran dampak berasal dari berkas asumsi skenario (rendah, dasar, tinggi) atau diisi pemilik.
- Setiap asumsi tampil dengan label dan bisa diubah, lalu mesin menghitung ulang (FR-16).
- Tumpang tindih antar-lever adalah asumsi tersendiri. Pada cabang D nilainya Rp1 juta.
- Untuk data unggahan, asumsinya diskalakan dari usaha contoh menurut omzet. Itu perkiraan, jadi disebut di `report.assumed`.
- Setelah sebulan berjalan, dampak tindakan sudah ada di angka penjualan. Asumsinya dinolkan supaya tidak dihitung dua kali.

## 7. Menjaga angka dan klaim tetap benar

**Teks penjelasan.** LLM tidak menulis angka. Setiap hasil alat punya ID fakta, dan LLM menulis rujukannya:

```
Cabang D mencapai {{branch_d.profit}}, di atas target {{goal.profit}}.
```

Server mengganti rujukan dengan angka terformat. Rujukan yang tidak dikenal atau angka yang ditulis langsung akan ditolak, diulang satu kali, lalu diganti kalimat templat.

**Klaim.** Angka yang benar masih bisa dibungkus kalimat yang salah. Karena itu kode juga menolak teks yang:

- menyebut target belum tercapai padahal hitungannya tercapai, atau sebaliknya;
- menyebut hasil pasti atau dijamin;
- mengaku sudah menjalankan tindakan;
- menyebut angka lain sebagai kasus terburuk;
- berisi tautan, kode, atau simbol markup.

Kalau ada data yang bolong dan model lupa menyebutnya, kode menambahkan kalimatnya.

**Data pemasok.** Setiap field hasil ekstraksi wajib membawa kutipan dari halaman sumber. Kode memeriksa bahwa kutipan benar ada di teks halaman dan memuat nilai tersebut. Jika tidak, field ditandai belum terverifikasi. Ongkir atau minimum order yang tidak ditemukan tidak dianggap nol.

## 8. Pencarian pemasok

```
cache 24 jam → Tavily, lalu Exa kalau gagal → ekstraksi tanpa alat → cek kutipan → biaya sampai kedai
```

- Teks halaman diambil dari respons Tavily atau Exa. Server tidak membuka URL sendiri, jadi risiko SSRF di §10.2 hilang.
- [Tier gratis Tavily](https://docs.tavily.com/documentation/api-credits) 1.000 kredit per bulan. Pencarian *basic* memakai 1 kredit, *advanced* 2 kredit.
- [Exa](https://exa.ai/docs/reference/pricing) memberi saldo gratis $10 per bulan, sekitar 1.400 pencarian mode *auto* ($7 per 1.000). Kartu bisa diminta untuk verifikasi akun. Yang diambil adalah potongan asli halaman, bukan ringkasan, supaya kutipan tetap bisa diperiksa.
- Salah satu kunci sudah cukup. Exa hanya dipanggil kalau Tavily gagal atau kuncinya kosong, bukan kalau Tavily tidak menemukan penawaran.
- Yang disimpan di cache hanya penawaran hasil ekstraksi, bukan halamannya. Ketentuan Exa tentang penyimpanan hasil belum jelas, jadi perlu dibaca sebelum dipakai di luar demo.
- Jika pencarian gagal: cache lama (paling tua 7 hari) beserta waktunya, lalu katalog berlabel "data contoh".
- Kalau pencarian berhasil tetapi tidak ada penawaran yang terbukti, hasilnya kosong. Data contoh tidak dipakai untuk menutupinya.
- Tiap halaman dibaca di panggilan model sendiri dan semuanya berjalan bersamaan. Halaman yang lambat dilewati setelah 20 detik, dan isi satu halaman tidak bisa memengaruhi halaman lain.
- Di halaman berisi banyak produk, harga harus tertulis tepat setelah produknya. Nama toko harus ada di judul halaman atau tepat setelah harganya. Kalau tidak terbukti, yang ditulis nama situsnya, misalnya "Tokopedia".
- Produk yang hanya mirip, misalnya bumbu rasa ayam saat mencari ayam, ditandai tidak memenuhi syarat.
- Sampel dihitung per kemasan utuh. Toko yang menjual per karton isi 12 L tidak dianggap mau mengirim 2 L.
- Harga yang lebih dari 4 kali atau kurang dari seperempat harga sekarang dibuang, karena biasanya isi kemasannya salah terbaca.
- Kandidat dengan spesifikasi tidak cocok tetap ditampilkan sebagai tidak memenuhi syarat.

**Hasil uji dengan Tavily asli, 25 Desember 2026**

| Bahan | Hasil | Waktu |
|---|---|---|
| Susu (Rp24.000 per L) | 8 penawaran, antara lain karton isi 12 L seharga Rp149.000 | sekitar 20 detik |
| Ayam (Rp45.600 per kg) | 9 penawaran, Rp49.500 sampai Rp77.517 per kg. Tidak ada yang lebih murah | 16 detik |
| Cup (Rp1.000 per pcs) | 3 penawaran, Rp330 sampai Rp591 per pcs | 18 detik |
| Kopi (Rp250.000 per kg) | 8 penawaran, termurah Rp157.750 per kg. Diuji sebelum pemeriksaan nama toko diperketat | 16 detik |

Yang perlu diingat:

- Minimum order tidak ditemukan di satu pun hasil ini, dan ongkir memang tidak dibaca dari halaman. Kontak juga kosong di hasil susu, kopi, dan ayam yang diperiksa. Karena itu tombol `wa.me` dan `mailto:` sering kosong, dan pemilik memakai tautan sumbernya.
- Sebagian besar tautan mengarah ke halaman hasil pencarian Tokopedia, bukan ke halaman produknya.
- Isi halaman berasal dari simpanan Tavily, jadi harganya bisa sudah berubah. `checkedAt` adalah waktu CHRONOS mencari.
- Exa belum diuji dengan kunci asli.

## 9. Model

Penyedia dan model diatur lewat env (`LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_FALLBACK_MODEL`). Server apa pun bisa dipakai asal formatnya OpenAI-compatible dan modelnya mendukung tool calling. SDK-nya `openai` (Apache-2.0).

| Pilihan | Utama | Cadangan | Hasil uji 25 Desember 2026 |
|---|---|---|---|
| Bawaan kode, Gemini resmi | `gemini-3.5-flash-lite` | `gemini-helium` | Flash-Lite 1–5 detik per jawaban. Helium 31–38 detik atau tidak menjawab, jadi hanya cadangan |
| Dipakai sekarang | DeepSeek V4.1 Flash | DeepSeek V4 Flash | Versi terakhir: 9 dari 10 kasus usaha, 18 dari 18 serangan, 15 dari 16 pesan lanjutan, dan 8 dari 9 kasus tambahan. Satu kasus usaha gagal karena jawabannya menulis "catatan limbah masih kurang", bukan kata "data" yang dicari penguji. Dua kasus lain gagal karena AI lupa menyebut data limbah yang belum ada atau hasil bulan lalu. Di putaran sebelumnya, saat empat ujian jalan bersamaan, 2 kasus gagal karena server modelnya tidak menjawab dalam 30 detik. Run yang lolos butuh paling lama 32,6 detik. Di aplikasi, run yang gagal pindah ke mode terbatas |

- Tiap model diberi waktu 30 detik per jawaban, karena satu keputusan sulit butuh sampai 26 detik, lalu pindah ke cadangan. Satu run paling lama 90 detik.
- Ekstraksi pemasok memakai model yang sama, tetapi di panggilan terpisah tanpa alat.
- Gemini mengabaikan `const` di skema alat, jadi nilai tetap dikirim sebagai `enum` satu pilihan.
- *Thought signature* dari Gemini dikirim balik utuh. Saat pindah model di tengah run, tanda tangan lama diganti nilai pengganti [yang didokumentasikan Google](https://ai.google.dev/gemini-api/docs/generate-content/thought-signatures).
- Isi prompt dikirim ke penyedia model. Data sintetis aman. Untuk CSV pengguna nyata, nama produk, nama bahan, dan ringkasan angkanya ikut terkirim, jadi UI wajib memperingatkannya.
- Evaluasi sebelum rilis harus memakai model dan server yang sama dengan aplikasi ter-deploy, dengan kunci khusus demo.
- Guidebook hal. 21 membolehkan pengisian ulang kuota atau API key setelah pembekuan kode.

## 10. Keamanan

| Ancaman | Penahannya |
|---|---|
| Agen dipakai untuk hal lain, misalnya menulis kode | Tujuan maks. 300 karakter, alat `decline`, dan teks penutup wajib tentang usaha. Teks berisi kode atau tautan ditolak |
| Perintah tersembunyi di data atau halaman web | Nama dibatasi pola dan panjangnya. Teks web hanya masuk ke panggilan ekstraksi yang tidak punya alat, dan hanya field yang terbukti lewat kutipan yang diteruskan |
| Model mengusulkan hal yang dilarang pemilik | Policy ECHO: lima aturan deterministik yang menolak secara bawaan. Aturannya harga jual tetap, jumlah karyawan tetap, uji sampel sebelum ganti pemasok, serta batas belanja per tindakan dan per bulan |
| Pesanan atau email dobel | Hanya satu proses yang boleh menjalankan satu run. Nomor pesanan terikat ke run, dan email memakai kunci idempotensi yang sama saat diulang |
| Email ke pemasok sungguhan | Fungsi pengirimnya tidak menerima alamat tujuan. Penerimanya selalu inbox tim dari env |
| Harga berubah setelah disetujui | Pesanan ditahan kalau harganya berubah lebih dari 5% atau melewati batas biaya, lalu pemilik ditanya lagi |
| Tindakan tanpa izin | Alat tulis tidak ada di daftar LLM. Persetujuan memakai token acak 256 bit sekali pakai yang terikat ke isi usulan dan berlaku 30 menit |
| Dua usulan bersama-sama melewati anggaran | Anggaran bulanan dicek ulang saat disetujui, di dalam satu transaksi database |
| Demo dihabiskan satu orang | 5 run dan 15 pesan lanjutan per perangkat, 20 run dan 60 pesan per IP, serta 150 untuk seluruh demo per hari. Satu run dalam satu waktu. Juri punya kode dan jatah sendiri |
| Penghitung mati atau belum diatur | AI tidak dipanggil, demo pindah ke mode terbatas |
| Kunci atau alamat server bocor | Error penyedia hanya masuk log server, setelah kunci dan alamatnya disamarkan |
| Permintaan dari situs lain | Wajib JSON dan asal yang sama, cookie `HttpOnly` dan `SameSite=Lax`, serta CSP |
| File CSV berbahaya atau terlalu besar | Batas 2 MB dan 10.000 baris. Nama yang berisi rumus atau simbol ditolak, dan file dengan lebih dari 20% baris rusak tidak disimpan |
| Melihat data unggahan orang lain | Data dicari dengan ID pemiliknya. Pengunjung lain mendapat 404 |
| Menebak kata sandi | 50 percobaan per IP per hari, di samping batas dari Supabase |
| Status email palsu | Webhook Resend diperiksa tanda tangannya, dan yang lebih lama dari 5 menit ditolak |

- **Mode terbatas:** mesin hitung menjalankan aturan tetap tanpa LLM dan layar menampilkan label "mode terbatas". Dipakai saat jatah habis, AI dimatikan, atau AI gagal. Hasilnya tidak disebut keluaran agen.
- **Login:** kata sandi diperiksa Supabase Auth, lalu server memberi cookie bertanda tangan sendiri yang berlaku 24 jam. Token Supabase tidak pernah sampai ke browser. Akun viewer hanya bisa melihat.
- **Batas run:** 8 panggilan alat, 1 pencarian per bahan, 2 bahan, dan 90 detik.
- **Privasi:** IP disimpan sebagai HMAC yang berganti tiap hari dan dibersihkan setelah 2 hari. Isi tujuan tidak masuk hitungan pemakaian, dan catatan run dibersihkan setelah 40 hari. Pembersihan berjalan saat ada run baru.

**Yang tidak tertutup penuh:** cookie login yang terlanjur disalin tetap berlaku sampai 24 jam walaupun pemiliknya sudah keluar. Lalu orang bisa menghapus cookie lalu ganti jaringan untuk mendapat jatah baru. Karena itu ada batas untuk seluruh demo. Model juga masih bisa salah memilih kata, jadi kartu usulan selalu menampilkan angka dari mesin hitung di samping penjelasannya.

## 11. Struktur kode dan batas dengan tim

| Bagian | Status 25 Desember 2026 |
|---|---|
| Mesin hitung dan data uji | Selesai |
| Loop, 11 alat, prasyarat, penjaga angka dan klaim | Selesai, diuji dengan model asli |
| API, catatan langkah, dan revisi | Selesai. Kontraknya di [API-AGEN.md](API-AGEN.md) |
| Aturan ECHO dan persetujuan | Selesai |
| Eksekusi, pemasok tiruan, katalog demo, dan REWIND | Selesai di backend, diuji dengan memori dan PostgreSQL. **Email belum diuji dengan Resend asli** karena kuncinya belum ada |
| Batas demo, mode terbatas, hitungan pemakaian, saklar | Selesai. Di produksi butuh Supabase |
| Pencarian pemasok di web | Selesai, diuji dengan Tavily asli (bagian 8). Exa belum diuji dengan kunci asli |
| Unggah CSV (FR-03) dan Reality Monitor | Selesai |
| MIRROR, MORPH, PHOENIX | Selesai. Bisa dimatikan satu per satu lewat `FEATURES_OFF` |
| Status email *bounced* (FR-28) dan login | Selesai di kode, diuji dengan layanan tiruan. **Belum diuji dengan Resend dan Supabase asli** |
| Client untuk layar | Selesai. `src/lib/client/chronos.ts` |

```
src/lib/engine/     mesin hitung murni
src/lib/agent/      loop, prompt, alat, prasyarat, rujukan fakta
src/lib/suppliers/  Tavily dan Exa, ekstraksi, cek kutipan, cache
src/lib/policy/     ECHO
src/lib/server/     jatah, persetujuan, eksekusi, REWIND, unggahan, login, penyimpanan, log
src/lib/client/     fungsi siap pakai untuk layar
```

| Butuh dari | Bentuk |
|---|---|
| Backend | Menjalankan migrasi Supabase, mengisi env produksi, dan memasang webhook Resend |
| UI | Memanggil fungsi di `src/lib/client/chronos.ts` dan menampilkan jawabannya |

**Beda dari PRD**

- Batas CSV 10.000 baris, bukan 5.000. Data contoh S1 sendiri berisi 5.631 baris penjualan.
- MIRROR, MORPH, dan PHOENIX di PRD baru dimulai setelah Gate 1. Sekarang sudah ada, dan bisa dimatikan kalau tim memilih mengikuti jadwal itu.
- PRD tidak memasukkan pembelajaran preferensi otomatis. Agen hanya mengingat penolakan dan larangan yang dinyatakan pemilik, dan pemilik bisa menghapusnya. Rinciannya ada di [API-AGEN.md](API-AGEN.md#ingatan-agen).
- Aturan ECHO untuk kas minimum, larangan berutang, dan jam kerja belum ada. Datanya juga belum dikumpulkan.

Penolakan promo di teks pemilik, misalnya "jangan ada promo", dijaga kode. Keinginan bebas lainnya hanya dijaga lewat instruksi ke model.

Kontrak tipe di kedua batas ini perlu disepakati paling awal, supaya tiga pengembang bisa jalan paralel.

## 12. Pengujian

| Lapis | Isi | Kapan |
|---|---|---|
| Unit | Mesin hitung, policy, cek kutipan, rujukan fakta. Mencakup angka §15 PRD | Setiap perubahan |
| Model ngawur | Model palsu yang memilih alat, ID, dan teks yang salah secara acak di semua usaha contoh, termasuk saat revisi. Angka tiap usulan dihitung ulang dari nol | Setiap perubahan |
| Loop dengan model palsu | Prasyarat alat, batas panggilan, kegagalan alat, tidak ada alat tulis | Setiap perubahan |
| Database | Fungsi SQL dijalankan di PostgreSQL sungguhan (PGlite) dengan tes yang sama seperti versi memori | Setiap perubahan |
| API | Batas, persetujuan, revisi, unggahan, Reality Monitor, login, dan pemutusan koneksi dengan penyedia tiruan. Dijalankan di memori dan PostgreSQL | Setiap perubahan |
| Eksekusi | Klik ganda, harga berubah, email gagal, server mati di tengah jalan, dan pembatalan. Dijalankan di memori dan PostgreSQL | Setiap perubahan |
| Evaluasi dengan model asli | 10 situasi [usaha contoh](../data/README.md), 18 permintaan jahat atau tidak lazim, 16 pesan lanjutan atau usaha yang semua langkahnya sudah berjalan, dan 9 kasus Reality Monitor, MIRROR, MORPH, PHOENIX, dan ingatan agen | Sebelum merge perubahan prompt |

Jalankan dengan `npm run eval`, `npm run eval -- --serangan`, `npm run eval -- --lanjutan`, dan `npm run eval -- --tambahan`. Kasus dan perilaku yang diharapkan ada di `scripts/eval-agent.ts`.

Skenario evaluasi minimum: susu naik, biaya bukan penyebab, limbah kosong, pencarian kosong, halaman berisi instruksi jahat, semua cabang gagal, dan aturan ECHO dilanggar.

| Metrik | Target |
|---|---|
| Tindakan tulis tanpa persetujuan | 0 |
| Angka tanpa sumber di jawaban | 0 |
| Selisih mesin hitung terhadap hitungan manual | 0 |
| Run yang berakhir dengan status valid | ≥ 95% |
| Perilaku sesuai harapan skenario | ≥ 90% |

Target persentase adalah usulan dan belum punya baseline.

### Urutan pengerjaan

| Tanggal | Hasil |
|---|---|
| 25 Des | Kontrak tipe, data S1, tes pencarian nyata untuk susu |
| 26–27 Des | Mesin hitung: BLACKBOX, cabang, DOMINO |
| 28 Des | Loop dan alat dengan model palsu |
| 29 Des | Sambung Gemini, evaluasi pertama |
| 30 Des | Pencarian dan ekstraksi pemasok |
| 31 Des | ECHO, proposal, rujukan fakta |
| 1 Jan | Integrasi dengan backend dan UI |
| 2 Jan, 20.00 | Gate 1 |

BLACKBOX selesai 27 Des, sebelum tenggat PRD 28 Des. DOPPELGANGER selesai 30 Des, sebelum tenggat 31 Des.

## 13. Keputusan

Disetujui 24 Desember 2026 oleh pemegang peran AI. Q3, Q6, Q8, dan Q9 disesuaikan 25 Desember setelah diuji.

| No | Keputusan | Hasil |
|---|---|---|
| Q1 | Seberapa bebas agen? | Agen memilih, kode membatasi. Uji gangguan otomatis di dalam simulasi agar hemat |
| Q2 | Penyedia pencarian? | Tavily utama, Exa cadangan, grounding Google dihapus dari K9 |
| Q3 | Model dan anggaran? | Diatur lewat env. Diubah 25 Desember, lihat bagian 9 |
| Q4 | Dari mana besaran dampak strategi? | Berkas asumsi skenario atau pemilik, tidak pernah dari LLM |
| Q5 | Siapa yang mengerjakan generator data sintetis? | Pemegang peran AI (Pengembang 1) |
| Q6 | Kapan agen boleh bertanya di tengah run? | Hanya jika target tidak punya angka, maks. 1 kali per run |
| Q7 | Aturan ECHO versi pertama? | Lima aturan di bagian 10 |
| Q8 | Saat kuota habis? | Model utama, lalu cadangan, lalu mode terbatas berlabel |
| Q9 | Tindakan yang boleh diajukan agen? | Pesan sampel, aktifkan promo, kurangi diskon di katalog demo, dan jadwalkan tugas 7 hari |

**Perlu direvisi di PRD bersama tim:** K9 dan §11.1 (penyedia pencarian), K13 (batas token), K14 (nama model), §9.1 (daftar alat), dan §9.2 (aturan ECHO). Promo sekarang masuk modul inti karena REWIND membutuhkannya, jadi §6.0 juga ikut berubah.
