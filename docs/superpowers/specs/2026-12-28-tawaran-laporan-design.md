# CHRONOS | Tawaran laporan di kolom chat

28 Desember 2026 · Disetujui · Melanjutkan [rancangan Chlono](2026-12-28-chlono-design.md)

## Tujuan

Setiap analisis selesai, Chlono menawarkan laporannya. Pemilik cukup menekan Tab lalu Enter, tanpa mencari tautan.

## Perilaku

- Setelah analisis selesai, Chlono bertanya "Mau lihat laporan hasil analisisnya?". Kolom pesan yang kosong menampilkan saran samar "Ya, buka laporannya". Berlaku di panel dan layar penuh.
- Tab mengisi kolom, lalu Enter atau tombol kirim menjalankannya. Di layar sentuh, label Tab menjadi tombol **Pakai**.
- Esc menutup tawaran untuk hasil itu. Panel tetap terbuka. Tab lalu kembali memindahkan fokus seperti biasa.
- Kalimat yang dikirim tanpa diubah membuka laporan yang sudah ada di `/ruang/[modul]?run=…#hasil`. Permintaan ini tidak sampai ke server dan tidak memakai kuota AI. Kalimat lain dikirim seperti biasa.
- Tidak ada tawaran jika analisis gagal, batasnya habis, di luar topik, atau Chlono masih butuh jawaban. Percakapan yang hanya bisa dibaca juga tidak mendapat tawaran.

## Pendekatan

| Pilihan | Hasil |
| --- | --- |
| Saran samar di kolom pesan | Dipilih. Selalu muncul, juga dalam Mode terbatas, dan terasa seperti mengobrol |
| Tombol di bawah jawaban | Tidak dipilih pemilik produk |
| Aturan di prompt agen | Mengubah backend, memakai kuota, dan bisa terlupa oleh model |

## Di luar cakupan

- Cetak laporan dan PDF menunggu bagian anggota lain. Setelah siap, ganti tujuan `openReport` di panel dan `showReport` di layar penuh. Setelah itu kalimatnya boleh menyebut "cetak".
- Saran untuk pertanyaan lain dan tebakan kalimat saat mengetik.
- Perubahan backend, kontrak API, dan database.

## Langkah

- [x] `hasReport` di `ruang/session.ts` beserta tesnya. Laporan memakai aturan yang sama.
- [x] `REPORT_REPLY` di `_chlono/talk.ts` dan `Offer` di `_chlono/chat.tsx`.
- [x] Pasang di `room-talk.tsx`, `chlono.tsx`, dan `room.tsx`.
- [x] Periksa Tab, Enter, Esc, dan tidak adanya permintaan jaringan di panel, layar penuh, dan lebar HP.
