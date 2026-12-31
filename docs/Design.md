# Panduan desain CHRONOS

**Tujuan desain** — Pemilik kedai kopi bisa melihat dampak sebuah keputusan sebelum mengeluarkan uang. Dalam satu layar, ia perlu tahu apa yang berubah, berapa dampaknya pada laba, dan tindakan apa yang masih menunggu persetujuannya.

Acuan awal ialah landing page pada commit `5f0c074` (26 Desember 2026). Bagian 1–5 mencatat keputusan yang sudah dipakai. Bagian 6 memberi arah untuk layar yang belum dibangun. [PRD §13–14](PRD.md) menjelaskan cakupan produk dan [panduan API](API-AGEN.md) menjelaskan perilaku agen.

## 1. Identitas yang dipertahankan

- **Oranye dan putih hangat.** Gunakan terracotta untuk memberi fokus pada kata, angka, atau pilihan yang penting. Biarkan ruang kosong memisahkan kelompok informasi.
- **Tipografi sebagai pusat perhatian.** Satu judul besar, satu paragraf pendek, satu tindakan utama. Pada simulator, beri penekanan terbesar pada nilai laba.
- **Gambar garis satu warna.** Kedai dan ikon fitur memakai SVG dengan `stroke="currentColor"`, ujung dan sudut membulat. Hindari render 3D, bayangan timbul, kilap, gradasi pada ikon, dan emoji sebagai kontrol. Gradasi lembut boleh dipakai pada bidang latar yang luas.
- **Logo asli.** Pakai [logo horizontal](../public/Chronos-Horizontal.svg) di navigasi dan footer, serta [simbol](../public/Chronos-Icon.svg) untuk ruang kecil. Pertahankan proporsi dan bentuk huruf. Mode malam menampilkan logo putih.
- **Bahasa Indonesia.** Gunakan istilah yang dipakai pemilik kedai seperti “harga susu per liter”, “laba awal”, dan “ganti pemasok”. Nama modul internal cukup dipakai dalam dokumentasi teknis.

[Cliento karya tubik](https://dribbble.com/shots/27033484-Cliento-SaaS-Landing-Page-Scroll) menjadi acuan untuk komposisi, jarak, dan urutan gerak. Dalam rekaman referensi, detik 2–5 memperlihatkan judul yang menajam per kata, detik 9–14 memperlihatkan contoh kiri–kanan, dan detik 29–32 memperlihatkan panel langkah. Bingkai oranye di luar halaman adalah bagian dari presentasi video.

## 2. Warna dan huruf

Palet bersama berada di [globals.css](../src/app/globals.css). [Sakelar tema](../src/app/_theme.tsx) menyimpan pilihan siang atau malam di perangkat. Landing page dan ruang usaha memakai pilihan yang sama.

| Variabel | Siang | Malam | Kegunaan |
| --- | --- | --- | --- |
| `--paper` | `#FFFFFF` | `#191716` | Latar utama |
| `--ink` | `#1C1917` | `#FFFAF7` | Teks utama |
| `--muted` | `#69615C` | `#CBC0B8` | Keterangan dan satuan |
| `--line` | `#EAE5DF` | `#463A33` | Pemisah konten |
| `--soft` | `#FAF8F6` | `#24201E` | Permukaan sekunder |
| `--accent` | `#B94510` | `#FFAB71` | Teks aksen, ikon, fokus papan ketik |
| `--wash` | `#FFEDE1` | `#432C20` | Latar pilihan aktif |
| `--orange` | `#F26522` | `#F26522` | Isi grafik dan sakelar |

Tombol **Coba Simulasi** memakai bidang gelap `#201E1C` dengan panah pada bidang oranye `#EA5A16`. Versi penutup memakai bidang putih di atas latar gelap. Nilai positif pada simulator memakai teks `#11663E` di atas `#E3F7E9`. Sertakan tanda perubahan dan status tertulis agar makna tetap terbaca tanpa warna.

| Peran | Huruf | Ukuran acuan |
| --- | --- | --- |
| Judul utama | Instrument Serif 400 | 76–124 px di desktop, mengikuti lebar layar di ponsel |
| Judul bagian | Instrument Serif 400 | 58–92 px di desktop, 35–60 px di ponsel |
| Isi dan navigasi | Geist Sans | Isi 16–20 px, navigasi sekitar 16 px |
| Angka simulator | Geist Sans | Laba utama 32–46 px, nominal rata kanan saat dibandingkan |

Font dimuat melalui [next/font](../src/app/layout.tsx). Geist Mono tersedia untuk kebutuhan teknis. Jaga angka dan satuannya tetap berdekatan. Atur lebar teks dan pemenggalan baris sebelum merapatkan huruf.

## 3. Alur landing page

| Bagian | Yang dilihat atau dilakukan pengunjung |
| --- | --- |
| Pembuka | Logo, navigasi, [langit pagi](../public/dawn.webp), sakelar siang/malam, judul “Intip masa depan kedaimu hari ini.” dan tombol utama. **Buka Aplikasi** di header menuju `/masuk`, yang langsung meneruskan ke Beranda jika pengunjung sudah masuk atau layanan akun belum diatur. |
| Pintasan | Analisis laba, Cari pemasok, Uji strategi, dan Kontrol aksi membuka langkah terkait di `#cara-kerja`. |
| Studi kasus | Di `#studi-kasus`, ikuti masalah Bu Rina dari harga susu yang naik hingga perbandingan dua pemasok. Selang-selingkan struk atau grafik dengan penjelasan dan satu angka penting. |
| Simulasi | Tombol utama langsung menuju `#simulasi` tanpa login. Letakkan hasil, slider, pilihan strategi, asumsi, target, dan Atur ulang dalam satu panel. |
| Cara kerja | Satu langkah terbuka pada satu waktu. Saat langkah berubah, contoh di sebelahnya ikut berubah. |
| FAQ dan penutup | Jawab pertanyaan tentang data, batas simulasi, dan persetujuan di `#faq`. Tombol terakhir kembali ke simulator tanpa menghapus pilihan. |

**Jarak dan responsivitas.** Lebar header maksimal 1.376 px, studi kasus dan simulator 1.040 px, cara kerja 1.140 px, dan FAQ 830 px. Di desktop, beri jarak 80–136 px antarcontoh studi kasus dan 108–200 px di sekitar bagian cara kerja. Gunakan ruang lebih rapat di dalam kelompok kontrol yang saling terkait.

- Pada lebar ≤760 px, gunakan menu ringkas dan satu kolom. Letakkan visual sebelum penjelasan dan hasil simulasi sebelum kontrol. Tombol Escape menutup menu dan mengembalikan fokus.
- Pada lebar ≤600 px, susun empat pintasan menjadi dua kolom. Pastikan tombol utama tetap satu baris di layar 320 px.
- Pakai [komponen grafik](../src/app/_landing/graphics.tsx) untuk logo, kedai, ikon, dan tombol. Periksa [susunan halaman](../src/app/page.tsx) dan [interaksi](../src/app/_landing/experience.tsx) sebelum menambah komponen sejenis.

## 4. Gerak saat scroll

Pertahankan scroll bawaan browser. Pengguna bebas berhenti, berbalik arah, dan melompat langsung melalui navigasi.

| Elemen | Gerak |
| --- | --- |
| Judul bagian | Buram ke tajam dalam 480 ms per kata. Jeda antarkata 65 ms dan antarbaris 220 ms. |
| Penjelasan | Mulai setelah 420 ms, lalu tampil berurutan dengan jeda 32 ms per kata. |
| Struk dan grafik | Naik mengikuti posisi scroll. Batang perbandingan memanjang dari kiri dengan skala yang sama. |
| Angka studi kasus | Hitung menuju nilai akhir selama 900 ms saat angka cukup terlihat. Pembaca layar menerima nilai akhir. |
| Kontrol simulator | Hasil berubah langsung. Batang grafik menyesuaikan lebar dalam 180 ms. |

Saat `prefers-reduced-motion: reduce` aktif, tampilkan teks dan angka akhir tanpa menunggu animasi. Konten harus tetap tersedia jika browser tidak mendukung animasi berbasis scroll. Lihat [ScrollTitle dan Amount](../src/app/_landing/scroll-title.tsx) serta [CSS studi kasus](../src/app/_landing/case-study.module.css).

## 5. Aturan angka dan simulasi

Contoh S1 memakai **data sintetis selama 30 hari**. Laba awal Rp15 juta dan target Rp25 juta. Penawaran awal pemasok baru Rp20.000/liter. Pada titik awal, hasil yang diharapkan adalah sebagai berikut.

| Strategi | Proyeksi laba | Mengikuti slider harga baru |
| --- | ---: | --- |
| Ganti pemasok | Rp17 juta | Ya |
| Paket hemat | Rp19 juta | Tidak |
| Promo siang | Rp18 juta | Tidak |
| Strategi gabungan | Rp26 juta | Ya |

Slider mengubah harga pemasok baru dari Rp16.000 sampai Rp28.000 per liter dengan langkah Rp500. Pemasok lama tetap Rp24.000 per liter. Untuk pembelian 500 liter, setiap kenaikan Rp500 mengurangi laba dua strategi terkait sebesar Rp250.000. **Atur ulang** mengembalikan harga awal dan strategi gabungan.

Bedakan angka studi kasus yang tetap dari proyeksi interaktif. [Demo](../src/app/_landing/demo.ts) menghitung 25 posisi slider dengan mesin simulasi saat halaman dibuat. [Simulator](../src/app/_landing/simulator.tsx) menampilkan hasil itu tanpa memanggil AI atau mengirim pesanan. Jika skenario berubah, cocokkan kembali [narasi](../src/app/_landing/case-study.tsx), asumsi, dan [tes demo](../src/app/_landing/demo.test.ts).

## 6. Ruang usaha

Beranda, ruang percakapan dan layar bisnis memakai [navigasi bersama](../src/app/(workspace)/_ui/shell.tsx) dan [gaya ruang usaha](../src/app/(workspace)/workspace.css). Judul halaman memakai Instrument Serif 40–64 px. Isi, kontrol, dan angka memakai Geist Sans dengan angka tabular. Latar langit dan animasi per kata cukup untuk halaman publik.

Di desktop, pasangkan hasil pada bidang putih dengan pengaturan atau usulan pada bidang oranye muda. Grafik memakai garis acuan yang sama untuk setiap strategi. Di lebar ≤980 px, susun satu kolom dan tempatkan navigasi di bawah. Pintasan menuju target dan usulan mengurangi jarak gulir. Pemilih usaha ada di atas pada semua ukuran layar.

| Layar menurut PRD | Prioritas desain |
| --- | --- |
| [Beranda](../src/app/(workspace)/beranda/home.tsx) · `/beranda` | Mulai dari keluhan. Pengguna baru disambut lewat percakapan singkat, lalu melihat langkah pertama yang mengikuti jawabannya. Dari sana ia dapat memilih panduan CSV atau data contoh. Saat kembali, lihat kabar dari Chlono, yaitu tindakan yang perlu ditinjau, pekerjaan jatuh tempo dan temuan, lalu pekerjaan terakhir beserta status keputusannya. **Tanya Chlono** membuka percakapan dengan pertanyaan yang sudah terisi. Kabar baik juga ditampilkan supaya halamannya tidak kosong. |
| [Ruang kerja](../src/app/(workspace)/ruang/room.tsx) · `/ruang/[modul]` | Percakapan Chlono dalam layar penuh. Pilih Investigasi bisnis, Cari pemasok, Simulasi strategi atau Uji risiko di bagian atas. Di desktop percakapan mengambil 75% lebar, sedangkan bukti dan laporan 25% dengan huruf lebih kecil, karena ruang ini untuk mengobrol. Percakapan bergulir di dalam kotaknya, sedangkan kolom pesan tetap di bawah. Setiap ruang punya riwayat sendiri. Memilih ruang berikutnya membuka pratinjau sebelum pengguna mengirim permintaan. |
| [Ringkasan](../src/app/(workspace)/twin/twin.tsx) · `/twin` | Grafik dari omzet ke laba, dua periode, biaya bahan, margin, sumber data, serta ringkasan target dan aturan pemilik. **Carikan jalan keluar** memulai analisis dari temuan dan membuka hasilnya di Ruang Keputusan. Target diubah di sana, jadi formulirnya hanya ada di satu halaman. |
| [Ruang Keputusan](../src/app/(workspace)/keputusan/keputusan.tsx) · `/keputusan` | Mulai dari langkah agen, lalu bandingkan laba, risiko, asumsi dan penawaran pemasok. **Uji target lain** membuka formulir target di halaman yang sama (`/keputusan?target`), dan semua tautan untuk menguji strategi menuju ke sana. Strategi digambar sebagai cabang dari kedai sekarang, lengkap dengan perubahan omzet dan biayanya, supaya terlihat bahwa yang diuji adalah salinan. Kelima kondisi beserta labanya tampil sebagai pilihan di bawah cabang, karena risiko mudah terlewat di dalam menu tarik-turun. Di lebar ≤600 px, langkah yang sudah selesai, pesan lanjutan dan dasar perhitungan dilipat. Halaman ini hanya mengikuti analisis strategi, sehingga investigasi atau uji risiko tidak menggeser usulan. Jika ada beberapa analisis, pemilik memilihnya di atas halaman. Tombol **Tinjau persetujuan** ada di langkah terakhir dan di kartu usulan. Pemasok, perubahan laba, asumsi, rencana bertahap dan ide penawaran berada dalam tab **Dasar perhitungan**. Tab yang paling menjelaskan usulan terbuka lebih dulu. Pilihan batang hanya mengubah rincian yang dibaca. Usulan yang bisa disetujui berasal dari server. |
| [Pusat Kendali](../src/app/(workspace)/kontrol/kontrol.tsx) · `/kontrol` | Pisahkan persetujuan, pelaksanaan, laporan bulanan dan riwayat. Tugas yang jatuh tempo tampil paling atas, sedangkan yang selesai atau dibatalkan dilipat. Riwayat tindakan, audit keputusan dan catatan analisis berbagi satu panel bertab dengan enam entri terbaru. Tinjau penerima, biaya dan dampak sebelum menyetujui. Tampilkan pratinjau server sebelum membatalkan. |
| [Etalase Demo](../src/app/(workspace)/etalase/etalase.tsx) · `/etalase` | Menu dan harga dari versi katalog yang aktif. Semua penawaran mengikuti perubahan yang disetujui atau dikembalikan. |
| [Data usaha](../src/app/(workspace)/data/data.tsx) · `/data` | Unggah atau ganti CSV, lihat jumlah baris yang diterima, baris bermasalah dan angka yang memakai perkiraan. |
| [Akun](../src/app/(workspace)/_ui/auth.tsx) · `/masuk` dan `/daftar` | Demo bisa diakses langsung. Tampilkan formulir hanya ketika layanan akun tersedia. Saat `npm run dev`, halaman ini tetap terbuka dengan keterangan pratinjau agar tim bisa mengerjakannya. Langit pagi dari landing page dipakai di sini karena halaman ini masih publik. Kesalahan tampil di atas tombol kirim dan masukan dipertahankan. Setelah keluar, data akun hilang dari layar dan memori halaman. Pengguna dengan akses baca tidak mendapat kontrol eksekusi. |

[Pengelola sesi](../src/app/(workspace)/_ui/workspace.tsx) memisahkan usaha dan akun. Pilihan usaha, aturan, percakapan, laporan dan riwayat tindakan dapat dibuka kembali dari server. Token persetujuan dan daftar analisis lokal tetap mengikuti tab melalui `sessionStorage`. Membuka pengingat di tab lain tidak memberi izin untuk menyetujui. Setelah tab ditutup, pemilik perlu membuat usulan baru untuk memperoleh token lain.

**Chlono.** Agen tampil dengan nama Chlono dan [logo sendiri](../src/app/(workspace)/_chlono/chat.tsx), yaitu ikal berbentuk C yang tandanya berubah mengikuti keadaan: dua sinar saat siaga, lengkung saat pemilik mengetik, tiga titik saat bekerja, tiga sinar saat ada kabar, dan centang saat jawaban selesai. CHRONOS tetap nama produk. [Wajahnya](../src/app/(workspace)/_chlono/chlono.tsx) mengambang di kiri atas semua halaman, atau di kanan bawah pada lebar ≤1160 px. Mengarahkan kursor menampilkan panel chat, dan mengekliknya membuat panel tetap terbuka. Panel ini menggantikan kartu “Pilih ruang kerja” di Beranda, karena kartu itu terbaca sebagai pemberitahuan dan tidak memberi tahu bahwa isinya percakapan. Pemilik memilih satu dari empat ruang, dan setiap ruang punya riwayat sendiri. Di lebar ≤600 px wajah langsung membuka layar penuh dan tampil tanpa nama. Pada lebar ≤1160 px wajah menepi saat halaman digulir ke bawah, lalu kembali saat digulir ke atas, supaya tidak menutupi isi.

Angka di wajah menghitung [kabar](../src/app/(workspace)/_chlono/news.ts) yang belum dilihat, dan titik menandai ruangnya. Kabar dihitung dari data yang tersedia tanpa memanggil AI, dan hanya muncul selama aplikasi terbuka. Analisis dari panel tetap berjalan ketika pemilik pindah halaman, lalu balon memberi tahu saat jawabannya selesai. Pesan tidak memberi persetujuan. Rincian perilakunya ada di [rancangan Chlono](superpowers/specs/2026-12-28-chlono-design.md). Setelah analisis selesai, Chlono menawarkan laporannya lewat saran samar di kolom pesan, dan Tab mengisinya. Saran itu membuka laporan yang tersimpan tanpa memanggil AI. Rinciannya ada di [tawaran laporan](superpowers/specs/2026-12-28-tawaran-laporan-design.md).

**Sambutan pengguna baru.** Setelah mendaftar, Chlono membuka Beranda lewat [percakapan pertama](../src/app/(workspace)/beranda/greeting.tsx) berisi sapaan dan lima pertanyaan, satu per satu: nama kedai, masalah, catatan yang sudah ada, kapasitas saat ramai, dan aturan pemilik. Setiap pertanyaan punya tempat di formulir unggahan atau di aturan ECHO. Target laba tidak ditanyakan, dan wawancara usaha baru tetap berada di roadmap. [Naskahnya](../src/app/(workspace)/beranda/intro.ts) tetap, tanpa AI, dan memakai `WELCOME` serta `guideUpload`. Pertanyaan boleh dikosongkan dan seluruh sambutan bisa dilewati. Setelah itu Beranda menampilkan nama kedai, langkah pertama, catatan yang masih kurang, dan batas pemilik. Tidak ada angka usaha sampai data diunggah.

[Gambar kedai](../src/app/(workspace)/beranda/sketch.tsx) menggantikan riwayat percakapan. Bentuknya sama dengan ikon kedai di landing page dan bertambah mengikuti jawaban: papan nama yang terisi saat nama diketik, barang di trotoar sesuai masalah, nota di tali, antrean satu orang per 10 porsi, dan papan aturan. Matahari naik satu tingkat di setiap pertanyaan sebagai penanda kemajuan. Garisnya satu warna, dan aksen menandai bagian yang sedang ditanyakan. Awning baru berwarna ketika Beranda terbuka. Langit foto dan animasi per kata tidak dipakai karena keduanya milik halaman publik. Garis tergambar dalam 900 ms, begitu juga perpindahan ke Beranda. Jawaban bisa diberikan tanpa menunggu animasi.

Di Beranda, bagian gambar yang datanya masih kosong diberi titik aksen. Saat disorot atau difokus, muncul keterangan data yang kurang. Mengkliknya membuka satu pertanyaan itu saja, lalu kembali ke Beranda. Dengan begitu pemilik tidak perlu mengulang seluruh perkenalan.

Masalah dan aturan tersimpan di profil server. Nama, catatan, dan kapasitas mengikuti tab sampai profil punya kolomnya, lalu mengisi formulir unggahan. Tim bisa membuka sambutan kapan saja lewat `/beranda?sambutan`, atau dari tautan di halaman Daftar saat `npm run dev`.

**Langkah agen.** Tampilkan urutan kerja yang sama saat agen berjalan dan setelah hasilnya tersimpan, supaya pemilik bisa memeriksa asal sebuah usulan tanpa membuka catatan teknis. [Jejak langkah](../src/app/(workspace)/_ui/trace.ts) merangkum keluaran alat menjadi satu kalimat dengan angka dari mesin hitung. [Tampilannya](../src/app/(workspace)/_ui/trail.tsx) berurutan ke kanan di desktop dan ke bawah di lebar ≤600 px. Di Ruang Keputusan, urutan ditutup dengan **Keputusan pemilik** dan **Pelaksanaan** agar batas antara usulan agen dan tindakan nyata terlihat. Warna aksen menandai langkah yang berjalan atau menunggu pemilik. Panel saat agen bekerja baru muncul setelah 250 ms karena mode terbatas selesai hampir seketika. Jangan menambah jeda buatan. Keluaran lengkap tiap alat tetap ada di Pusat Kendali.

**Satu keputusan, lalu buktinya.** Halaman yang memuat banyak panel setara membuat pemilik harus mencari sendiri apa yang perlu diputuskan. Letakkan keputusan dan tombolnya di layar pertama, lalu kelompokkan bukti dalam [tab](../src/app/(workspace)/_ui/parts.tsx) yang bisa dipindah dengan tombol panah, Home dan End. Penawaran pemasok dibandingkan dalam tabel dan menjadi kartu saat ruangnya kurang dari 610 px. Tindakan yang tidak bisa dibatalkan memakai dialog aplikasi dengan akibat yang tertulis jelas. Fokus kembali ke tombol asal ketika dialog ditutup. Next menyimpan halaman yang baru ditinggalkan di dokumen, jadi hindari ID yang sama di dua halaman.

**Memuat, salah alamat, dan gagal.** Header dan [kerangka halaman](../src/app/(workspace)/_ui/shell.tsx) sudah ada di HTML pertama, sehingga pengguna langsung tahu ia berada di mana. Semua keadaan memuat memakai [logo yang bergerak](../src/app/(workspace)/_ui/loader.tsx): garis-garisnya menyambung menjadi satu lingkaran, berputar, lalu kembali menjadi logo satu per satu. Tombol utama menampilkannya hanya jika tombol itu yang memulai pekerjaan. Pekerjaan lain yang lebih lama dari 0,4 detik, seperti persetujuan setelah dialognya tertutup, ditandai “Memproses…” di bawah layar. Dengan pengurangan gerak, logo diam dan teksnya tetap terbaca. Menu menandai Beranda ketika pengguna berada di ruang kerja atau Data usaha, karena keduanya dibuka dari sana. [Halaman 404](../src/app/not-found.tsx) dan [halaman gagal](../src/app/error.tsx) memakai gambar kedai dengan papan nama, satu kalimat penjelasan dan jalan keluar. Tema malam yang tersimpan diterapkan sebelum halaman digambar.

**Rentang dan target.** Satu angka laba terlihat lebih pasti daripada hitungannya. Di kondisi normal, [pembanding strategi](../src/app/(workspace)/keputusan/comparison.tsx) menulis rentangnya tepat di bawah angka besar. Label hijau “Target tercapai” hanya dipakai jika perkiraan rendahnya juga mencapai target. Jika baru perkiraan tengah yang sampai, labelnya “Target tercapai di perkiraan tengah” dengan warna biasa. Aturan label ini juga berlaku saat harga bahan naik, pemasok mundur, atau permintaan melonjak, karena angkanya perkiraan tengah. Rentangnya tidak ditulis di sana, karena server hanya mengirim satu angka.

**Kode juri.** Tautan kecil [Punya kode juri?](../src/app/(workspace)/_ui/judge.tsx) ada di setiap formulir yang memulai analisis, tidak sebagai isian tetap, karena pemilik kedai tidak memerlukannya. Kode disimpan selama tab terbuka, ikut di semua analisis dan pesan lanjutan, lalu dihapus jika server menolaknya. Selama terpasang, sisa percobaan umum diganti “Memakai jatah juri”.

**Nominal.** Isian uang menampilkan pemisah ribuan saat diketik. Baca nilainya dengan `amountIn` dari [format.ts](../src/app/(workspace)/_ui/format.ts), karena formulir mengirim teks “25.000.000”. Sen dari nota yang ditempel dibuang.

**Pratinjau tautan.** [Gambar 1200 × 630](../src/app/opengraph-image.jpg) tampil ketika tautan dibagikan. Angkanya mengikuti tabel S1 di bagian 5, jadi buat ulang gambarnya jika skenario berubah. Di Vercel alamat situs terisi otomatis. Di hosting lain, isi `metadataBase` pada [layout.tsx](../src/app/layout.tsx).

Alur ini menghindari permintaan target laba sebelum pemilik memahami masalah. Form target tersedia di Ruang Keputusan. Tampilkan pengingat dari data saat pengguna kembali, tanpa menjalankan model. Laporan di [ruang kerja](../src/app/(workspace)/ruang/report.tsx) harus menyebut versi data dan membedakan simulasi dari tindakan. Uji risiko bersifat eksploratif. Terapkan asumsi ke usulan asal hanya setelah konfirmasi.

Bedakan **data observasi**, **asumsi**, **hasil simulasi**, dan **hasil eksekusi**. Sediakan sumber angka dan waktu pembaruan. Saat data belum tersedia, jelaskan apa yang kurang. Jangan menggantinya dengan nol. Saat permintaan gagal, pertahankan masukan dan beri cara mencoba lagi. Gunakan [klien Chronos](../src/lib/client/chronos.ts) untuk integrasi.

## 7. Pemeriksaan sebelum menggabungkan perubahan UI

- [ ] Cek lebar 320, 390, 768, 1024, dan 1440 px. Tidak ada potongan teks, tombol bertumpuk, atau scroll horizontal halaman.
- [ ] Uji tema siang dan malam, mode pengurangan gerak, serta scroll turun dan naik.
- [ ] Uji Tab, Enter, Escape, tombol panah pada slider dan tab, fokus setelah navigasi, dan penggunaan layar sentuh. Cincin fokus terlihat di setiap kontrol dan kontras teks minimal 4,5 : 1 di kedua tema.
- [ ] Coba keempat strategi, kedua ujung slider, dan Atur ulang. Cocokkan hasil awal dengan tabel S1.
- [ ] Pastikan data contoh berlabel dan tindakan yang berdampak jelas bagi pemilik.
- [ ] Jalankan `npm run lint`, `npm run typecheck`, `npm test`, dan `npm run build` untuk perubahan kode.
- [ ] Jika keputusan desain berubah, perbarui bagian terkait di dokumen ini beserta alasannya dan tautan ke implementasi.
