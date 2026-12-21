# CHRONOS — Autonomous Business Intelligence & Simulation Engine

*Test tomorrow before changing today.*

**Dokumen konsep tim • Tech League 2026 • Software Development • 21 Desember 2026**

> Bagaimana jika pemilik kedai bisa mencoba empat strategi untuk bulan depan, melihat strategi mana yang gagal ketika pemasok mundur, lalu menerapkan satu perubahan kecil yang bisa diuji hari ini?

CHRONOS membantu pemilik UMKM menyelidiki masalah, mencari alternatif di luar bisnisnya, menguji keputusan dalam simulasi, dan menjalankan perubahan setelah memperoleh persetujuan. Pemilik menetapkan tujuan, batas risiko, dan standar mutu. Agen mengerjakan penelusuran data, perhitungan, koordinasi, dan pemantauan hasil.

Dokumen ini merangkum visi produk dan mengusulkan satu demonstrasi untuk tim beranggotakan empat orang. Seluruh angka kedai, penawaran pemasok, dan hasil simulasi bersifat ilustratif. Belum ada klaim akurasi, penghematan aktual, atau validasi pasar.

## 1. Pengguna dan masalah utama

**Pengguna utama yang diusulkan adalah pemilik kedai kopi independen** yang memegang keputusan harga, pembelian, dan promosi. Satu kedai cukup untuk memperlihatkan hubungan antara resep, pemasok, penjualan, kapasitas barista, dan laba.

Saat margin turun, pemilik harus menjawab beberapa pertanyaan sekaligus. Apakah susu makin mahal, banyak bahan terbuang, atau pelanggan beralih ke produk dengan margin lebih kecil? Kalau mengganti susu, berapa banyak pelanggan yang mungkin pergi sebelum penghematannya habis? Kalau membuat promo, apakah barista sanggup menangani tambahan pesanan?

CHRONOS menyatukan pertanyaan itu dalam satu keputusan yang bisa ditelusuri. Setiap rekomendasi harus menunjukkan data pendukung, asumsi yang belum diuji, kemungkinan gagal, serta tindakan yang akan terjadi jika disetujui.

### Cara kerja yang terinspirasi dari Git

| Konsep | Padanan dalam bisnis |
|---|---|
| Snapshot | Salinan kondisi kedai pada waktu tertentu, termasuk harga dan stok |
| Branch | Satu alternatif keputusan yang diuji terpisah dari operasi kedai |
| Test | Uji laba, kapasitas, mutu, dan ketahanan terhadap gangguan |
| Diff | Perbandingan perubahan biaya, volume, risiko, dan tindakan |
| Merge | Penerapan bagian rencana yang secara khusus disetujui pemilik |
| Rollback | Pemulihan pengaturan yang bisa dibalik atau usulan tindakan korektif |

Pesanan yang sudah dikirim, uang yang sudah dibelanjakan, dan pengalaman pelanggan tidak bisa dihapus seperti perubahan kode. CHRONOS harus menjelaskan batas tersebut sebelum meminta persetujuan.

## 2. Sembilan modul dalam satu sistem

Semua modul menggunakan keadaan bisnis yang sama. Agen memilih modul sesuai pertanyaan dan bukti yang tersedia. Tim bisa mengimplementasikannya sebagai fungsi atau layanan yang dipanggil satu agen.

| Modul | Pertanyaan utama | Pekerjaan dan hasil |
|---|---|---|
| **CHRONOS** | Apa yang terjadi jika kita mengubah strategi? | Membuat cabang simulasi, membandingkan hasil terhadap kondisi awal, dan menyimpan asumsi setiap cabang. |
| **DOPPELGANGER** | Adakah pengganti yang memenuhi kebutuhan dengan biaya lebih rendah? | Mencari produk atau pemasok alternatif, menyamakan satuan, memeriksa spesifikasi, menghitung biaya sampai kedai, dan menyiapkan permintaan sampel. |
| **ECHO** | Batas keputusan apa yang dipegang pemilik? | Mencatat kebijakan yang dikonfirmasi, mengenali pola keputusan, dan meminta klarifikasi bila preferensi bertentangan. Riwayat persetujuan tidak memberi izin otomatis. |
| **BLACKBOX** | Apa yang berubah sebelum laba turun? | Menyusun kronologi transaksi, perubahan harga, stok, promosi, dan biaya. Mengurutkan dugaan penyebab disertai bukti serta data yang masih kurang. |
| **MIRROR** | Pelanggan mana yang mungkin terdampak? | Membentuk persona sintetis dari pola agregat pelanggan, menyusun hipotesis respons, dan merancang uji pada pelanggan nyata. |
| **DOMINO** | Apa efek berantai dari perubahan ini? | Menelusuri hubungan antarbahan, resep, menu, beban kerja, stok, dan kas. Menandai batas yang terlampaui ketika kondisi berubah. |
| **PHOENIX** | Bagaimana bisnis pulih ketika semua strategi awal gagal? | Menyusun urutan pemulihan berdasarkan urgensi, likuiditas, dan batas pemilik. Mengusulkan target sementara bila target awal tidak mungkin dicapai. |
| **MORPH** | Apa alternatif penggunaan atau pasar untuk produk ini? | Menguji segmen pelanggan, paket produk, ukuran, dan waktu penjualan alternatif. Menyiapkan draf katalog untuk eksperimen. |
| **REWIND** | Apa yang bisa dikembalikan jika hasilnya buruk? | Menyimpan konfigurasi sebelumnya, memeriksa transaksi yang sudah terjadi, lalu menawarkan pemulihan atau langkah kompensasi yang aman. |

**Contoh hubungan antarmodul.** BLACKBOX menemukan kenaikan biaya susu. DOPPELGANGER mencari alternatif. ECHO mengingatkan bahwa pemilik mensyaratkan uji rasa. CHRONOS menghitung potensi penghematan, MIRROR menyoroti pelanggan yang sensitif terhadap rasa, dan DOMINO menghitung titik saat kehilangan penjualan menghapus manfaatnya. Pemilik lalu dapat menyetujui sampel saja.

## 3. Studi kasus kedai kopi

> “Naikkan laba bulanan dari Rp15 juta menjadi Rp25 juta tanpa mengurangi karyawan atau menaikkan harga jual secara signifikan.”

### 3.1 Menetapkan kondisi awal

| Indikator per bulan | Nilai |
|---|---:|
| Omzet | Rp100.000.000 |
| Total biaya operasional termasuk bahan | Rp85.000.000 |
| Laba operasional sederhana | Rp15.000.000 |
| Margin operasional | 15% |
| Target laba | Rp25.000.000 |
| Tambahan laba yang dibutuhkan | Rp10.000.000 |

Istilah “secara signifikan” perlu diperjelas. Untuk demo, anggap pemilik memilih **harga satuan tetap, jumlah karyawan tetap, dan pemasok baru wajib lolos uji rasa**. Catat batas itu sebelum simulasi dimulai.

BLACKBOX memeriksa empat hipotesis awal, yaitu kenaikan harga susu, bahan terbuang, menu bermargin rendah, dan transaksi yang sepi pukul 13.00–16.00. Agen membandingkan hari serta periode yang setara. Jika catatan limbah tidak tersedia, agen menandainya sebagai data yang perlu dikumpulkan.

### 3.2 DOPPELGANGER menelusuri alternatif

Versi awal DOPPELGANGER membantu konsumen mencari produk pengganti dengan fungsi dan bahan serupa. Di CHRONOS, agen menerapkan kemampuan ini pada keputusan pengadaan dan menghitung dampaknya terhadap keseluruhan bisnis.

| Pemasok | Harga per liter | Kebutuhan | Biaya bulanan | Selisih terhadap A |
|---|---:|---:|---:|---:|
| A, saat ini | Rp24.000 | 500 L | Rp12.000.000 | — |
| B | Rp20.000 | 500 L | Rp10.000.000 | Hemat Rp2.000.000 |
| C | Rp18.500 | 500 L | Rp9.250.000 | Hemat Rp2.750.000 |

Angka tersebut baru mencakup harga barang. Agen juga membandingkan ongkos kirim, minimum pembelian, kapasitas penyimpanan, masa simpan, jadwal pengiriman, dan volume yang benar-benar bisa digunakan. Misalnya, bila C mensyaratkan pembelian 700 L, biaya pesanannya menjadi Rp12,95 juta. Agen harus menghitung apakah sisa 200 L dapat digunakan pada periode berikutnya.

Kecocokan deskripsi produk hanya membantu menyusun daftar kandidat. Pemilik tetap menilai rasa dan kualitas. Agen menampilkan bukti setiap spesifikasi, masa berlaku penawaran, serta kolom yang belum terverifikasi.

**Temuan penting untuk pemilik.** Mengganti A dengan B hanya menutup 20% dari kebutuhan tambahan laba. Agen perlu menguji strategi lain atau menyatakan target belum tercapai.

### 3.3 MIRROR dan MORPH merancang eksperimen

| Kelompok ilustratif | Hipotesis | Cara mengujinya |
|---|---|---|
| Mahasiswa | Lebih tertarik pada paket hemat | Bandingkan margin dan jumlah pesanan paket pada hari setara |
| Pekerja kantoran | Menghindari antrean panjang | Catat waktu tunggu dan pembatalan |
| Pelanggan loyal | Peka terhadap perubahan susu | Uji rasa tanpa label merek sebelum mengganti bahan |
| Pelanggan baru | Responsif terhadap promo sore | Ukur pembelian ulang setelah promo selesai |

MORPH menggunakan hipotesis ini untuk menyusun tiga paket produk serta alternatif promosi pukul 13.00–16.00. Persona virtual membantu tim merancang pertanyaan. Respons mereka tidak dihitung sebagai survei pelanggan atau bukti kenaikan penjualan.

### 3.4 CHRONOS membandingkan empat cabang

Tabel berikut menunjukkan contoh aritmetika untuk demo. Semua nilai dalam **juta rupiah per bulan**. Perubahan omzet dan biaya diukur terhadap kondisi awal. Biaya negatif berarti penghematan.

| Cabang | Strategi | Δ omzet | Δ biaya | Laba simulasi |
|---|---|---:|---:|---:|
| Awal | Operasi berjalan seperti biasa | 0 | 0 | 15 |
| A | Beralih ke pemasok B setelah lolos uji | 0 | −2 | 17 |
| B | Paket produk | +7 | +3 | 19 |
| C | Promosi jam sepi | +6 | +3 | 18 |
| D | Pemasok B, paket, promo, dan pengurangan limbah | +12 | +1 | 26 |

**Rumus:** laba skenario = laba awal + perubahan omzet − perubahan biaya.

Cabang D mengasumsikan Rp1 juta omzet dari paket dan promo saling tumpang tindih. Tambahan omzetnya menjadi Rp7 juta + Rp6 juta − Rp1 juta = Rp12 juta. Tambahan biaya bersih berasal dari Rp6 juta biaya program, dikurangi Rp2 juta penghematan susu dan Rp3 juta pengurangan limbah bahan lain. Asumsi limbah Rp3 juta perlu dibuktikan secara terpisah agar penghematan susu tidak dihitung dua kali.

**Uji pembuktian.** Jika penghematan limbah hanya Rp1 juta, laba D turun menjadi Rp24 juta. Rencana ini gagal mencapai target. Agen seharusnya meminta data limbah atau mengusulkan pilot sebelum menawarkan penerapan penuh.

### 3.5 DOMINO menguji ketahanan keputusan

- **Pemasok B mundur.** Batalkan asumsi penghematan Rp2 juta. Jika kembali ke A dengan asumsi lain tetap, laba D menjadi Rp24 juta. Cari pemasok pengganti dan jalankan ulang simulasi.
- **Pelanggan tidak menyukai susu baru.** Jika kontribusi bersih tiap minuman Rp10.000, kehilangan 200 penjualan per bulan menghapus penghematan Rp2 juta. Ini menjadi alasan untuk menguji rasa terlebih dahulu.
- **Harga susu A naik 40%.** Pada volume tetap, harga menjadi Rp33.600/L dan biaya bulanan menjadi Rp16,8 juta. Laba awal turun menjadi Rp10,2 juta. Perbarui harga pembanding sebelum menilai ulang seluruh alternatif.
- **Antrean melampaui kapasitas.** Batasi kuota promo atau pindahkan jam promosi. Jangan menghitung penjualan yang tidak sanggup dilayani.

Jika seluruh strategi melanggar batas, PHOENIX membuat rencana bertahap. Misalnya, ukur limbah selama seminggu, lakukan uji sampel, dan jalankan satu paket terbatas sebelum menetapkan target baru.

## 4. Kendali manusia dan eksekusi

Setiap persetujuan berlaku untuk tindakan, versi rencana, batas biaya, dan periode tertentu. Bila harga atau stok berubah sebelum eksekusi, agen memvalidasi ulang dan meminta persetujuan baru untuk perubahan material.

| Tingkat keputusan | Contoh tindakan | Kendali |
|---|---|---|
| Analisis | Membaca data yang diizinkan, menghitung margin, menguji skenario | Agen dapat menjalankan secara mandiri |
| Persiapan | Membuat draf pesanan, katalog, atau jadwal promo | Draf terpisah dari operasi aktif |
| Komitmen | Mengirim permintaan sampel, menerbitkan promo, membuat pesanan | Pemilik melihat rincian dan dapat menyetujui, merevisi, atau menolak |
| Pemulihan | Menghentikan promo, mengembalikan katalog, meminta pembatalan pesanan | Periksa dampak dan izin sebelum eksekusi |

### Contoh kartu keputusan

> **Usulan pertama • Uji sampel pemasok B**  
> Pesan 2 L dengan harga Rp20.000/L. Batas total Rp50.000 termasuk ongkir. Pesanan rutin pemasok A tetap aktif.  
> **Alasan:** potensi hemat Rp2 juta per bulan pada volume penuh. Kualitas rasa belum terverifikasi.  
> **Pilihan pemilik:** setujui sampel, ubah batas biaya, atau tolak.  
> **Batas kewenangan:** persetujuan sampel tidak mengizinkan perpindahan pemasok.

Setelah persetujuan, sistem membuat pesanan di lingkungan demo, mencatat ID transaksi, lalu membaca kembali statusnya. Klik ganda atau percobaan ulang tidak boleh membuat pesanan kedua. Jika koneksi putus setelah pengiriman, agen memeriksa status dahulu. Jika status tetap tidak diketahui, eskalasi ke pemilik.

### Pemantauan dan REWIND

Simpan versi katalog sebelum perubahan. Selama pilot, bandingkan laba kontribusi, waktu tunggu, volume pesanan, dan tingkat pembelian ulang dengan periode pembanding. Bila batas pemilik dilanggar, tampilkan selisih dan usulan pemulihan. Promo dapat dinonaktifkan untuk transaksi berikutnya. Pesanan yang sudah diterima pelanggan tetap dihormati.

## 5. Rancangan teknis yang diusulkan

### Alur agen

1. Terjemahkan tujuan pengguna menjadi metrik, periode, dan batasan yang dapat diuji.
2. Ambil snapshot data. Periksa periode kosong, satuan, duplikasi transaksi, dan kesegaran harga.
3. Pilih alat investigasi sesuai temuan. Jika biaya bahan mendominasi, cari substitusi. Jika omzet turun saat biaya stabil, periksa perubahan volume dan komposisi menu.
4. Buat beberapa cabang dengan asumsi tercatat. Jalankan perhitungan dan singkirkan opsi yang melanggar batas mutlak.
5. Sajikan pilihan, ketidakpastian, bukti, dan langkah terkecil yang berguna. Jika informasi tidak cukup, minta data yang relevan.
6. Validasi persetujuan di backend, jalankan tindakan, dan periksa hasilnya.
7. Bandingkan hasil aktual dengan simulasi. Perbarui snapshot dan tawarkan eksperimen berikutnya.

### Pembagian tanggung jawab teknologi

| Komponen | Peran |
|---|---|
| LLM dan pengatur alur agen | Memahami instruksi, memilih alat, membaca dokumen, menjelaskan hasil, dan mengubah rencana saat kondisi berubah |
| Database relasional | Menyimpan transaksi, resep, stok, harga, snapshot, kebijakan, persetujuan, dan riwayat eksekusi |
| Pencarian semantik dan RAG | Menemukan spesifikasi yang relevan dalam katalog serta mengembalikan sumber untuk diperiksa |
| Mesin perhitungan | Menghitung laba, biaya per unit, kebutuhan bahan, dan titik impas dengan rumus yang dapat diuji |
| Optimasi dan simulasi | Membandingkan kombinasi di bawah batas anggaran, stok, kapasitas, dan waktu |
| Peta dependensi | Menghubungkan pemasok dengan bahan, resep, menu, dan dampak pada laba |
| Layanan eksekusi | Memeriksa izin dan versi data, menjalankan transaksi, mencegah duplikasi, serta mencatat hasil |

LLM tidak menentukan sendiri angka laba. Mesin perhitungan menerima parameter eksplisit dan mengembalikan hasil yang dapat dihitung ulang. Untuk versi lanjut, gunakan simulasi Monte Carlo hanya ketika rentang dan distribusi masukan mempunyai dasar data. Jika data tipis, tampilkan skenario rendah, dasar, dan tinggi dengan asumsi terbuka.

### Data minimum untuk prototipe

- **Penjualan** — waktu, menu, kuantitas, diskon, nilai bersih, dan status pembatalan.
- **Resep dan bahan** — kebutuhan per porsi, satuan, hasil produksi, serta bahan terbuang.
- **Pemasok** — ID produk, spesifikasi, harga, minimum pesanan, ongkir, kapasitas, masa berlaku penawaran, dan hasil uji.
- **Operasional** — biaya tetap, jam kerja, dan kapasitas layanan per periode.
- **Keputusan** — tujuan, batasan, ID snapshot, versi skenario, bukti, persetujuan, dan hasil tindakan.

### Contoh alat yang dapat dipanggil agen

| Alat | Hasil yang dapat diperiksa |
|---|---|
| `get_business_snapshot()` | ID versi data dan daftar data yang belum lengkap |
| `investigate_margin()` | Kontribusi perubahan biaya dan volume per periode |
| `find_substitutes()` | Kandidat beserta bukti spesifikasi dan ketidakcocokan |
| `calculate_landed_cost()` | Biaya efektif setelah ongkir, jumlah minimum, dan sisa stok |
| `simulate_branch()` | Proyeksi bersyarat, asumsi, dan selisih dari baseline |
| `stress_test()` | Batas yang dilanggar dan skenario yang perlu dihitung ulang |
| `request_approval()` | Rincian tindakan dan keputusan pemilik |
| `create_sample_order()` | Nomor pesanan dan status transaksi di sistem demo |
| `compare_actuals()` | Selisih antara hasil pilot dan perkiraan |
| `restore_catalog_version()` | Status pemulihan dan daftar transaksi yang tetap berlaku |

## 6. Lima layar utama

| Layar | Pertanyaan yang dijawab |
|---|---|
| **Business DNA** | Berapa laba saat ini, sumber biayanya apa, dan data mana yang belum tersedia? |
| **Investigation Room** | Bukti mana yang mendukung dugaan penyebab dan alternatif dari DOPPELGANGER? |
| **Parallel Universe** | Bagaimana perbandingan cabang jika harga pemasok atau respons pelanggan berubah? |
| **Agent Control Center** | Alat apa yang dijalankan, apa hasilnya, dan tindakan mana yang menunggu persetujuan? |
| **Reality Monitor** | Apakah hasil aktual sesuai simulasi dan bagian mana yang perlu dipulihkan? |

Setiap layar membedakan data observasi, asumsi pengguna, keluaran simulasi, dan hasil eksekusi. Pengguna dapat membuka sumber angka dan waktu terakhir pembaruan.

## 7. Fokus kompetisi untuk empat orang

**Usulan MVP:** selesaikan satu alur dari penurunan margin sampai pesanan sampel yang terverifikasi. Pusatkan implementasi pada BLACKBOX, DOPPELGANGER, CHRONOS, dan satu uji DOMINO. Terapkan batas ECHO lewat kebijakan eksplisit. Tampilkan REWIND hanya untuk operasi yang memang bisa dipulihkan. MIRROR, MORPH, dan PHOENIX dapat diperdalam setelah alur utama stabil.

### Naskah demo 150 detik

| Waktu | Aksi di layar | Bukti untuk juri |
|---|---|---|
| 0–15 detik | Pemilik memasukkan target Rp25 juta dan batasannya | Tujuan tingkat tinggi dipahami agen |
| 15–40 detik | Agen memeriksa transaksi dan menemukan kenaikan biaya susu | Query aktual dan sumber angka |
| 40–65 detik | DOPPELGANGER menemukan B dan C, lalu memeriksa minimum order | Harga termurah dapat menghasilkan komitmen kas lebih besar |
| 65–90 detik | CHRONOS menghitung empat cabang dan menunjukkan asumsi penting | Angka dapat ditelusuri sampai rumus |
| 90–115 detik | Pengguna mengubah penghematan limbah dari Rp3 juta menjadi Rp1 juta | Laba D turun menjadi Rp24 juta dan agen merevisi usulan |
| 115–140 detik | Pemilik menyetujui uji sampel, agen membuat pesanan | ID dan status pesanan tersimpan di database demo |
| 140–150 detik | Buka riwayat keputusan dan pesanan rutin | Bukti bahwa agen hanya menjalankan tindakan yang disetujui |

Untuk final, biarkan juri memilih gangguan lain seperti pemasok mundur atau biaya naik. Gunakan data sintetis yang dapat diubah dan hitung ulang saat demo berlangsung. Hindari menampilkan hasil yang sudah ditentukan sebagai keluaran agen.

### Pembagian tanggung jawab sementara

| Anggota | Tanggung jawab | Bukti selesai |
|---|---|---|
| 1 | Alur agen, kebijakan, pemilihan alat, dan perencanaan ulang | Agen mengubah langkah sesuai hasil alat |
| 2 | Model data, backend, transaksi, dan deployment | Pesanan dapat diverifikasi dan aman dari duplikasi |
| 3 | Kalkulasi, DOPPELGANGER, simulasi, dan uji sensitivitas | Angka cocok dengan hitungan manual dan batas dipatuhi |
| 4 | Antarmuka, wawancara UMKM, pengujian alur, dan koordinasi demo | Pengguna memahami perbandingan dan konsekuensi persetujuan |

Semua anggota perlu memahami alur lengkap dan dapat menjelaskan kode yang menjadi tanggung jawabnya. Dokumentasi, proposal, poster, dan latihan presentasi dikerjakan bersama.

## 8. Pengujian dan bukti dampak

| Uji | Hasil yang diharapkan |
|---|---|
| Hitung ulang studi kasus | Laba awal Rp15 juta. Cabang A, B, C, D masing-masing Rp17, Rp19, Rp18, dan Rp26 juta |
| Catatan limbah kosong | Sistem meminta data atau menampilkan rentang. Penghematan tidak dianggap pasti |
| Susu murah dengan spesifikasi tidak sesuai | Kandidat ditandai tidak memenuhi syarat meskipun harga rendah |
| Pemilik menolak sampel | Tidak ada pesanan baru |
| Harga berubah setelah persetujuan | Agen membandingkan persyaratan baru dan menahan transaksi yang melampaui izin |
| Tombol persetujuan ditekan dua kali | Hanya satu pesanan tercatat |
| Pemasok tidak tersedia | Agen mencari alternatif atau menjelaskan bahwa tidak ada opsi valid |
| Promo dipulihkan | Katalog kembali ke versi sebelumnya tanpa menghapus transaksi yang sudah terjadi |

**Metrik teknis.** Ukur persentase tugas yang selesai, akurasi kecocokan pemasok terhadap penilaian pemilik, selisih hitungan terhadap referensi manual, waktu respons, dan jumlah tindakan tanpa izin. Target pengujian untuk tindakan tanpa izin adalah nol.

**Metrik pengguna.** Bandingkan waktu pemilik menyusun keputusan secara manual dan dengan CHRONOS pada kasus yang setara. Minta pemilik menjelaskan risiko pilihan dan tindakan yang baru saja disetujui. Selama pilot, pisahkan potensi penghematan, penghematan yang benar-benar terjadi, serta dampaknya pada laba.

**Validasi simulasi.** Gunakan data periode awal untuk membangun model dan periode berikutnya untuk mengecek proyeksi baseline. Pengujian ini tidak membuktikan strategi yang belum pernah dijalankan. Uji strategi tersebut melalui pilot terbatas dengan pembanding yang masuk akal.

## 9. Kaitan dengan rubrik Tech League

Berdasarkan guidebook Software Development yang dibahas tim, halaman 21–24.

| Penilaian Preliminary | Bobot | Bukti yang disiapkan |
|---|---:|---|
| Implementasi agen dan kolaborasi manusia | 25% | Pemilihan alat, perubahan rencana, dan persetujuan yang benar-benar membatasi eksekusi |
| Fungsionalitas dan kualitas teknis | 20% | Aplikasi berjalan, dokumentasi, pengujian mandiri, dan transaksi tersimpan |
| Identifikasi masalah dan nilai solusi | 20% | Satu pemilik kedai sebagai pengguna utama, wawancara, serta perbandingan proses manual |
| Arsitektur dan rekayasa teknis | 15% | Pemisahan LLM, mesin simulasi, database, dan layanan eksekusi |
| UI/UX dan poster | 10% | Perbandingan cabang yang terbaca, sumber angka, dan QR preview |
| Dampak dan keberlanjutan | 10% | Hasil uji pengguna, batas bukti, dan rencana pilot |

Di final, demo dan eksekusi agen berbobot 30%, penguasaan teknis 25%, stabilitas 20%, presentasi 15%, dan UI/UX 10%. Menurut guidebook, kode, arsitektur, dan fitur inti dibekukan pada **6 Januari 2027 pukul 23.59 WIB**. Siapkan akun demo, kuota, dan versi rilis yang dapat diakses sampai **19 Januari 2027 pukul 23.59 WIB**. Deklarasikan penggunaan AI dan cantumkan dependensi beserta lisensinya.

## 10. Pertanyaan validasi sebelum mengunci MVP

1. Kapan terakhir kali pemilik kedai mengganti pemasok? Bukti apa yang membuatnya yakin?
2. Data penjualan, resep, harga beli, dan limbah mana yang sudah dicatat secara konsisten?
3. Keputusan apa yang paling menyita waktu dan berapa lama prosesnya sekarang?
4. Tindakan apa yang boleh disiapkan agen dan mana yang wajib memperoleh izin per transaksi?
5. Hasil pilot seperti apa yang cukup kuat untuk mempertahankan atau menghentikan strategi?

## 11. Rumusan untuk proposal

**Usulan judul:** CHRONOS — Platform Agentic AI Berbasis Digital Twin untuk Simulasi Keputusan, Optimasi Operasional, dan Eksekusi Strategi Bisnis UMKM secara Adaptif.

**Pitch singkat:** Pemilik kedai ingin menaikkan laba tanpa mengorbankan rasa. CHRONOS menyelidiki sumber biaya, menemukan pemasok alternatif, lalu menguji beberapa strategi pada kembaran digital kedai. Ketika asumsi berubah, CHRONOS menghitung ulang konsekuensinya. Pemilik dapat menyetujui satu uji sampel sambil mempertahankan pemasok lama dan menilai hasilnya sebelum mengambil keputusan yang lebih besar.
