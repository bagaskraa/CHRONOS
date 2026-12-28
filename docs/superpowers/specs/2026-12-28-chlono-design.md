# CHRONOS | Chlono, agen personal di setiap halaman

28 Desember 2026 · Sudah dipasang di `feat/ui-ux` · Melanjutkan [empat ruang kerja](2026-12-27-ruang-kerja-design.md) · Acuan [PRD](../../PRD.md) §4, §6 dan §13, [Design.md](../../Design.md) §6, [API-AGEN](../../API-AGEN.md)

## Masalah

Empat kartu "Pilih ruang kerja" di Beranda terbaca sebagai kotak pemberitahuan. Pengguna tidak tahu bahwa setiap kartu membuka percakapan. Temuan dari agen juga tidak bisa dibalas di tempat ia muncul. Akibatnya aplikasi terasa seperti dashboard, padahal agennya sudah bisa diajak bicara dua arah.

## Keputusan

1. Di layar, agen bernama **Chlono** dan memakai logo sendiri berbentuk ikal C, dengan pose siaga, menyimak, bekerja, kabar baru, dan selesai. CHRONOS tetap menjadi nama produk dan logo.
2. Wajah Chlono mengambang di kiri atas semua halaman ruang usaha. Mengarahkan kursor ke wajah itu menampilkan panel chat. Mengekliknya membuat panel tetap terbuka.
3. Kartu ruang kerja di Beranda dihapus dan keempat ruang pindah ke panel. Pemilik tetap memilih ruangnya sendiri dan setiap ruang punya riwayat terpisah, jadi keputusan 27 Desember untuk tidak memakai satu chat universal masih berlaku.
4. `/ruang/[modul]` menjadi layar penuh dari percakapan yang sama, dengan bukti dan laporan di sebelahnya.
5. Chlono memberi kabar di dalam aplikasi. Kabar itu dihitung dari data yang sudah tersedia, tanpa memanggil AI.
6. Backend, kontrak API, dan database tidak berubah.

## Wajah dan panel

| Yang dilakukan pemilik | Yang terjadi |
| --- | --- |
| Kursor diam di wajah selama 150 ms | Panel tampil sebagai intipan |
| Kursor pergi selama 350 ms | Intipan tertutup. Panel yang sudah dipakai tetap terbuka |
| Mengeklik wajah, atau mengeklik dan mengetik di dalam panel | Panel tetap terbuka |
| Mengeklik wajah lagi, tombol tutup, Escape, atau tautan di dalam panel | Panel tertutup. Fokus kembali ke wajah jika sebelumnya ada di dalam panel |

Layar sentuh tidak punya hover, jadi ketukan langsung membuka panel. Kolom pesan difokuskan otomatis hanya di perangkat yang memakai kursor, supaya papan ketik tablet tidak langsung menutupi panel.

Kepala panel berisi "Halo, saya Chlono", nama usaha (diawali "Contoh · " untuk data contoh), tombol layar penuh, dan tombol tutup. Kolom kiri berisi empat ruang, **Percakapan baru**, lima riwayat terakhir di ruang itu, dan **Aturan usaha** sebagai tempat batas ECHO. Kolom kanan berisi percakapan dan kolom pesan.

Wajah tidak tampil di `/masuk`, `/daftar`, `/ruang/[modul]`, dan Beranda pengguna yang belum punya data. Di Beranda itu agen sudah menyapa lewat sambutan, dan angka contoh tidak boleh terlihat seperti milik pemilik.

## Percakapan

| Ruang | Modul | Yang dibutuhkan pesan pertama | Contoh siap pakai |
| --- | --- | --- | --- |
| Investigasi bisnis | BLACKBOX | Tidak ada | Kenapa laba saya berubah dibanding periode sebelumnya? |
| Cari pemasok | DOPPELGANGER | Bahan. Terisi bahan yang harganya paling naik | Cari pemasok dengan biaya bulanan lebih rendah. |
| Simulasi strategi | CHRONOS | Target laba. Jika tidak disebut, Chlono menanyakannya dan pemilik cukup membalas "25 juta aja" | Tujuan dari laporan awal, misalnya "Naikkan laba jadi Rp25.000.000 per bulan" |
| Uji risiko | DOMINO | Hasil simulasi yang sudah diuji. Terisi yang terbaru | Bandingkan dampak kenaikan harga bahan dan perubahan permintaan. |

- Percakapan baru dibuka dengan "Perlu apa kali ini?" dan pertanyaan ruang itu. Contoh hanya mengisi kolom pesan. Analisis berjalan setelah pemilik mengirimnya.
- Setiap ruang melanjutkan percakapan terbaru yang memakai data sekarang. Percakapan dari data lama, atau yang usulannya sudah diganti, hanya bisa dibaca. Pesan yang gagal tetap di percakapan asalnya.
- Selama Chlono bekerja, tampilkan langkah nyata dari aliran kejadian dan tombol **Hentikan**. Jika gagal atau dihentikan, pesan kembali ke kolomnya dan penyebabnya tertulis di percakapan.
- **Tinjau usulan** membuka Ruang Keputusan. Pesan tidak memberi izin.
- Mode terbatas selalu disebut di bawah kolom pesan.

## Kabar

| Asal | Ruang | Tombol | Hilang ketika |
| --- | --- | --- | --- |
| Usulan menunggu persetujuan | Simulasi strategi | Tinjau usulan, ke `/kontrol#persetujuan` | Diputuskan, diganti, atau kedaluwarsa |
| Tugas jatuh tempo | Simulasi strategi | Tinjau tugas, ke `/kontrol#tindakan` | Selesai atau dibatalkan |
| Evaluasi bulanan | Simulasi strategi | Lihat evaluasi, ke `/kontrol#evaluasi` | Laporan berganti |
| Temuan: laba turun, rugi, atau data kurang | Investigasi bisnis | Lihat ringkasan, ke `/twin` | Laporan berganti. Di panel, setelah ruang itu punya percakapan |
| Jawaban yang selesai saat pemilik melihat hal lain | Ruang asal pertanyaannya | Buka percakapan | Ruangnya dibuka |

Angka di wajah menghitung kabar yang belum dilihat, dan titik menandai ruangnya. Membuka ruang menandai kabarnya sudah dilihat di tab itu. Balon di samping wajah hanya muncul untuk jawaban yang selesai. Balon hilang setelah 9 detik dan berhenti menghitung selama disorot, sedangkan angkanya tetap ada. Dengan pengurangan gerak, balon tetap tampil sampai ditutup.

Beranda menampilkan kabar yang sama dengan tombol **Tanya Chlono** pada laporan. Ketika tidak ada masalah, Beranda menampilkan kabar baik dari laporan awal supaya halamannya tidak kosong.

## Selama Chlono bekerja

Analisis dari panel tetap berjalan ketika pemilik pindah halaman. Wajahnya memberi tanda sedang bekerja. Analisis yang dimulai dari Ringkasan, Ruang Keputusan, atau layar penuh tetap berhenti ketika halamannya ditinggalkan, seperti sekarang.

Tombol tindakan di halaman lain terkunci sampai Chlono selesai. Aplikasi memakai satu kunci untuk semua tindakan, dan server mengizinkan satu proses per perangkat.

## Ukuran layar

| Lebar | Wajah | Panel |
| --- | --- | --- |
| Di atas 1160 px | Lingkaran 46 px di margin kiri, 100 px dari atas, namanya di bawah | 496 px, setinggi 760 px atau setinggi layar dikurangi 106 px. Kolom ruang 148 px |
| 601–1160 px | Pil di kanan bawah. Di lebar ≤980 px posisinya di atas navigasi | Terbuka dari kanan bawah, paling lebar 496 px |
| ≤600 px | Pil di kanan bawah, di atas navigasi | Tidak ada. Ketukan membuka ruangnya di layar penuh |

Mulai lebar sekitar 2.280 px panel muat di margin. Di layar yang lebih sempit panel menutupi sebagian isi halaman, karena bentuknya memang mengambang.

## Yang digantikan

- Spec 27 Desember, perjalanan pengguna nomor 4. "Empat pilihan" pindah dari Beranda ke panel.
- Design.md §6, baris Beranda dan Ruang kerja. Sambutan pengguna baru sekarang memperkenalkan Chlono dengan wajah yang sama.

## Di luar cakupan

Pola kabarnya mengacu pada [Muse](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/), yang memberi tahu saat ada perubahan atau saat butuh persetujuan. Pemisahan sesi per ruang dan langkah kerja yang terlihat mengacu pada [Hermes Agent](https://hermes-agent.nousresearch.com/docs). Kemampuan berikut tidak ikut dibangun.

| Kemampuan | Alasan |
| --- | --- |
| Bekerja atau memberi tahu ketika aplikasi ditutup | Muse dan Hermes memakai proses di server. CHRONOS belum punya pemantauan di belakang layar maupun kanal kirimnya |
| Belajar kebiasaan pemilik secara otomatis | Termasuk non-tujuan di PRD §4 |
| Chat lewat Telegram atau WhatsApp | Termasuk non-tujuan di PRD §4 |
| Dua ruang bekerja bersamaan | Server mengizinkan satu proses per perangkat |
| Status "sudah dilihat" yang ikut ke perangkat lain | Membutuhkan kolom baru di profil server |

## Yang sudah dan belum dicoba

Dicoba pada 28 Desember dengan server lokal dalam mode terbatas dan data S1 serta S3. Keempat ruang diterima server tanpa perubahan. Analisis dari panel tetap selesai setelah pindah halaman, dan usulannya bisa disetujui di Ruang Keputusan. Tata letak diperiksa pada 320, 390, 768, 1024, 1161, 1440, 1920, dan 2323 px.

Mode AI, akun dengan login asli, akun yang hanya bisa melihat, dan layar sentuh sungguhan belum dicoba.
