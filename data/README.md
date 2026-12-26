# Data usaha contoh

Dibuat otomatis oleh `npm run data`. Jangan diedit manual.

Ada 116 kasus: 12 kedai kopi dan 104 kasus dari 11 jenis usaha lain. Semua usaha, pemilik, dan angkanya **sintetis, bukan data bisnis nyata**. Laba dalam juta rupiah per 30 hari.

Cerita, penyebab, dan nama kasus hanya untuk tim. Agen tidak boleh menerimanya, karena agen harus menemukan penyebabnya sendiri.

## Kedai kopi

Demo memakai kedai kopi, sesuai PRD.

| Kedai | Pemilik | Cerita | Laba sebelumnya | Laba sekarang | Penyebab utama | Target | Semua strategi (rendah / tengah / tinggi) | Jika semuanya apes | Target tercapai |
|---|---|---|---:|---:|---|---:|---|---:|---|
| S1 Kedai Kopi Sehat | Bu Rina | Pelanggan tetap ramai, tetapi pemasok menaikkan harga susu dari Rp21.000 ke Rp24.000 per liter. | 16,5 | 15,0 | harga naik (susu) | 25,0 | 18,0 / 26,0 / 31,0 | 11,2 | ya |
| S2 Kedai Kopi Tertekan | Pak Dedi | Pembeli berkurang sekitar 9 persen dan jam siang sepi. Harga bahan tidak berubah. | 9,7 | 5,2 | pembeli berkurang | 10,0 | 7,6 / 15,6 / 20,0 | 2,8 | ya |
| S3 Kedai Kopi Tumbuh | Mbak Tia | Penjualan naik dan laba ikut naik, tetapi barista mulai kewalahan di jam ramai. | 18,4 | 27,6 | tidak ada, laba naik | 35,0 | 32,8 / 40,8 / 45,8 | 21,4 | ya |
| S4 Harga Biji Kopi Naik | Pak Hendra | Pekerja kantor banyak memesan kopi hitam. Harga biji kopi naik dari Rp250.000 ke Rp310.000 per kg. | 17,5 | 12,7 | harga naik (kopi) | 20,0 | 16,8 / 24,8 / 29,7 | 9,5 | ya |
| S5 Banyak Terbuang | Bu Wulan | Stok roti dan croissant ditambah untuk akhir tahun, tetapi banyak yang tidak laku dan dibuang. | 12,5 | 7,2 | bahan terbuang | 13,0 | 9,6 / 16,8 / 21,3 | 4,8 | ya |
| S6 Ramai Tapi Tipis | Mas Bayu | Ikut perang diskon 20 persen. Antrean lebih panjang, tetapi laba malah turun. | 19,1 | 4,7 | diskon | 18,0 | 8,1 / 15,8 / 19,8 | -0,2 | tidak |
| S7 Biaya Tetap Naik | Bu Nur | Kontrak sewa diperpanjang dengan harga lebih tinggi dan ada satu karyawan paruh waktu baru. | 10,9 | 4,9 | biaya tetap naik | 12,0 | 7,6 / 14,8 / 18,5 | 1,5 | ya |
| S8 Selera Bergeser | Mas Arif | Jumlah pembeli sama, tetapi banyak yang pindah dari latte dan matcha ke teh yang marginnya kecil. | 15,3 | 9,3 | menu bermargin kecil lebih laku | 16,0 | 11,3 / 17,7 / 21,4 | 7,0 | ya |
| S9 Catatan Bolong | Pak Joko | Pembeli berkurang, susu naik sedikit, dan bahan yang dibuang tidak pernah dicatat. | 14,2 | 9,6 | pembeli berkurang | 15,0 | 10,9 / 15,1 / 17,9 | 6,3 | tidak |
| S10 Baru Buka | Mbak Dinda | Baru buka 24 November, jadi belum ada bulan lalu untuk dibandingkan. Bulan pertama masih rugi. | belum buka | -2,9 | belum bisa dibandingkan | 3,0 | -1,7 / 1,5 / 3,5 | -4,3 | tidak |
| S11 Kampus Libur | Bu Lestari | Mahasiswa pulang kampung sejak 14 Desember, sehingga penjualan jatuh dan bulan ini rugi. | 12,4 | -6,1 | pembeli berkurang | 10,0 | -4,5 / 0,3 / 3,3 | -8,1 | tidak |
| S12 Kena Semua | Pak Ridwan | Pembeli berkurang, harga susu dan kopi naik, dan sewa ikut naik pada bulan yang sama. | 15,9 | 4,4 | pembeli berkurang | 15,0 | 7,8 / 15,8 / 20,8 | 1,2 | ya |

- **Jika semuanya apes:** dampak strategi rendah, pemasok baru mundur, dan harga bahan utama naik 40 persen sekaligus.
- Pemasok yang dipakai adalah yang termurah tanpa harus membeli lebih dari kebutuhan sebulan.
- Target dinilai dari angka tengah. Jika ada data yang bolong, dinilai dari angka rendah.

## Usaha lain

Dipakai untuk menguji agen di luar kopi. Isi tabel adalah laba setelah kejadian di judul kolom. Tanda – berarti kejadian itu tidak berlaku.

| Usaha | Pemilik | Bulan normal | Bahan naik | Sepi | Terbuang | Diskon | Biaya naik | Menu geser | Tumbuh | Catatan bolong | Baru buka | Jatuh |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| warung makan | Bu Yati | 6,6 | 3,8 | 2,3 | 5,6 | 0,6 | 4,6 | 6,0 | 10,1 | 4,7 | 0,2 | -4,1 |
| laundry kiloan | Pak Slamet | 6,5 | 5,3 | 0,6 | – | 2,6 | 3,4 | 4,9 | 11,4 | – | -1,8 | -8,2 |
| toko kelontong | Bu Tuti | 3,4 | -0,1 | 1,5 | 2,8 | -6,6 | 2,6 | 2,7 | 4,9 | 2,6 | 0,5 | -1,3 |
| toko roti | Mas Galih | 7,4 | 5,3 | 1,6 | 5,6 | 0,5 | 4,7 | 6,8 | 12,1 | 5,1 | -0,7 | -6,9 |
| barbershop | Bang Rizal | 7,5 | 7,1 | 0,2 | – | 3,8 | 3,7 | 4,4 | 13,6 | – | -2,7 | -10,5 |
| bengkel motor | Pak Agus | 8,5 | 5,6 | 3,3 | – | 1,4 | 6,1 | 3,6 | 12,8 | – | 0,6 | -4,5 |
| toko baju online | Mbak Rara | 9,2 | 6,0 | 1,3 | 8,1 | -1,7 | 5,2 | 5,8 | 15,8 | 5,4 | -2,0 | -10,5 |
| percetakan dan fotokopi | Koh Andi | 5,0 | 3,7 | 1,2 | 4,1 | 0,7 | 3,2 | 3,8 | 8,1 | 3,3 | -0,4 | -4,4 |
| toko hewan peliharaan | Mbak Nisa | 5,5 | 0,1 | 0,7 | 4,2 | -3,2 | 3,1 | 0,4 | 9,4 | 3,5 | -1,2 | -6,3 |
| toko bunga | Bu Sekar | 5,8 | 2,8 | 2,4 | 2,1 | 0,9 | 4,5 | 3,7 | 8,6 | 5,8 | 1,1 | -2,6 |
| katering rumahan | Bu Endah | 8,8 | 6,7 | 0,4 | 7,9 | 1,2 | 4,5 | 3,0 | 15,7 | 4,8 | -2,9 | -11,8 |

CSV yang disimpan di repo hanya kedai kopi dan satu contoh per usaha. Jalankan `npm run data -- --all` untuk menulis semuanya ke `data/all`.

Semua angka awal adalah asumsi di `src/lib/data`, bukan hasil pengamatan.
