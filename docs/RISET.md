# CHRONOS: Hasil Riset

Dicek 24 Desember 2026. Tanda **dibaca** berarti angkanya dilihat langsung di halaman sumber. Tanda **cuplikan** berarti baru terlihat di hasil pencarian dan perlu dibuka sebelum dikutip di proposal.

## 1. Apakah masalahnya nyata?

Ya, dan sedang terjadi.

| Temuan | Sumber | Status |
|---|---|---|
| Harga bahan baku susu naik 17–34% pada 2026 menurut pelaku industri, dan harga jual akan disesuaikan | [Kontan](https://industri.kontan.co.id/news/harga-bahan-baku-terkerek-industri-pengolahan-susu-siap-sesuaikan-harga-jual) | dibaca |
| Harga kopi Arabica naik 20–30% sejak November 2025 menurut pelaku usaha, sehingga kedai ikut menaikkan harga | [Kontan](https://industri.kontan.co.id/news/produksi-kopi-susut-akibat-bencana-sumatra-pebisnis-dituntut-adaptif) | dibaca |
| Kopi Tuku menaikkan Kopi Susu Tetangga dari Rp23.000 ke Rp25.000 mulai 24 April 2026 | [IDN Times](https://www.idntimes.com/business/economy/toko-kopi-tuku-sesuaikan-harga-per-hari-ini-kst-naik-jadi-rp25-ribu-00-brqf5-4s65h6) | dibaca |
| Stok susu UHT di ritel dilaporkan langka pada Januari 2026 | [Katadata](https://katadata.co.id/amp/video/news/69613f3151ec5/susu-uht-langka-di-ritel-efek-program-makan-bergizi-gratis/) | dibaca |
| Ada 5,28 juta usaha penyediaan makanan dan minuman pada 2024. Angka khusus kedai kopi belum ditemukan | [BPS](https://www.bps.go.id/id/publication/2025/12/31/e46a55af756331ede8016b91/statistik-penyediaan-makanan-minuman-2024.html) | dibaca |

**Dampak ke produk:** cerita "harga susu naik, lalu pemilik harus memutuskan" punya dasar berita. Gangguan "pemasok mundur" di DOMINO juga punya padanan nyata, yaitu kelangkaan stok.

## 2. Apakah angka S1–S3 masuk akal?

| Parameter | Nilai kita | Pembanding | Penilaian |
|---|---|---|---|
| Biaya bahan S1 | 38,2% omzet | Beban pokok Fore Coffee 2025 sekitar 38,3%, dihitung dari [laba bruto Rp924 miliar dan pendapatan Rp1.497 miliar](https://www.bareksa.com/berita/saham/2026-04-20/tahun-pertama-di-bursa-fore-coffee-bukukan-laba-rp90-miliar-ini-strategi-2026) (dibaca) | Sejalan |
| Margin operasional S1 | 15% | Fore Coffee sekitar 7,1%, dari sumber yang sama | Optimistis |
| Margin operasional S2 | 7,0% | Sama seperti di atas | Sejalan |
| Harga susu pemasok A | Rp24.000/L | Diamond 1 L isi 12 seharga Rp288.500, atau Rp24.042/L, penjual di Tokopedia (cuplikan, tautan persis dan tanggalnya belum dipastikan) | Sejalan |
| Harga susu pemasok B | Rp20.000/L | Greenfields 1 L isi 12 seharga Rp239.000, atau Rp19.917/L, [Indotrading](https://en.indotrading.com/jayautamasantikah/greenfields-uht-low-p587935.aspx) (cuplikan, data 2023–2024) | Mungkin, tetapi harganya lama |
| Limbah S1 | sekitar 12% biaya bahan | Tidak ditemukan angka pembanding | **Tetap asumsi** |

Fore adalah jaringan dengan ratusan gerai. Angkanya hanya pembanding kasar untuk kedai satu gerai.

## 3. Siapa pesaingnya?

Pesaing terdekat adalah **OLIN dari ESB**, asisten AI khusus usaha kuliner. Perbandingan ini memakai [halaman resminya](https://www.esb.id/en/olin) (dibaca). Produknya belum dicoba langsung.

| Kemampuan | OLIN | CHRONOS |
|---|---|---|
| Prediksi penjualan dan pantauan kesehatan bisnis | Ada | Bukan fokus |
| Rekomendasi promo dan paket | Ada | Ada, sebagai cabang yang diuji |
| Syarat data | Memakai produk ESB, minimal 3 bulan | CSV dari mana saja |
| Mencari pemasok alternatif di luar | Tidak disebut | Ada |
| Menguji keputusan terhadap gangguan | Tidak disebut | Ada |
| Asumsi terbuka dan bisa diubah | Tidak disebut | Ada |
| Menjalankan tindakan setelah disetujui | Tidak disebut | Ada |

"Tidak disebut" bukan berarti tidak ada. Majoo juga mencantumkan asisten AI lewat WhatsApp untuk data penjualan (cuplikan).

**Dampak ke produk:** "AI yang memberi saran untuk bisnis kuliner" sudah ada di pasar. Keunggulan yang bisa dipertahankan adalah menguji keputusan sebelum dijalankan, mencari alternatif di luar data kedai, dan mengeksekusi dengan izin.

## 4. Apakah pencarian pemasok bisa diandalkan?

Sebagian. Satu pencarian biasa menemukan harga susu 1 L, tetapi:

- Listing grosir yang muncul bertanggal 2023–2024.
- Tidak ada ketentuan minimum order khusus kafe.
- Dua situs yang dicoba menolak akses otomatis.

**Dampak ke produk:** hasil DOPPELGANGER lebih tepat disebut kandidat yang perlu dikonfirmasi, bukan harga final. Setiap harga harus membawa tanggal, dan harga lama atau tanpa tanggal ditandai. Tindakan yang masuk akal setelahnya adalah meminta penawaran atau sampel, dan itu sudah sesuai alur PRD.

Yang belum diuji: kualitas hasil lewat Tavily. Butuh API key.

## 5. Yang belum diketahui

| Pertanyaan | Cara menjawab | Siapa |
|---|---|---|
| Apakah pemilik kedai benar-benar kesulitan mengambil keputusan ini? | Wawancara 2–3 pemilik | Tim |
| Data apa yang mereka catat, dan apakah limbah termasuk? | Wawancara yang sama | Tim |
| Berapa limbah yang wajar? | Wawancara, lalu ubah asumsi S1 | Tim |
| Apakah Tavily menemukan pemasok yang layak? | Tes 10 kata kunci | Peran AI, setelah ada key |
| Apakah Gemini memilih alat dengan benar? | Evaluasi skenario | Peran AI, setelah ada key |
| Berapa persen UMKM yang mencatat keuangan secara nasional? | Belum ditemukan. Cari di publikasi BPS atau OJK bila dibutuhkan proposal | Dokumen |

### Panduan wawancara, 10 menit

Tanyakan kejadian yang pernah dialami, bukan pendapat tentang aplikasi kita.

1. Kapan terakhir kali harga bahan naik? Apa yang dilakukan waktu itu?
2. Pernah ganti pemasok? Bagaimana menemukannya, dan apa yang membuat yakin?
3. Kalau laba turun, dari mana tahu penyebabnya? Berapa lama mencarinya?
4. Apa saja yang dicatat: penjualan, harga beli, bahan terbuang? Di mana?
5. Kira-kira berapa bahan yang terbuang dalam seminggu?
6. Pernah coba promo atau paket yang ternyata rugi? Apa yang terjadi?

Catat jawabannya tanpa nama orang atau nama kedai. Guidebook hal. 13 mewajibkan persetujuan tertulis untuk memakai data pribadi yang nyata.
