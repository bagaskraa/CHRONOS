# Rencana Paulus: UI/UX

Hasil akhirnya: layar jujur soal risiko, sudah dicek di HP dan mode malam, dan siap rilis. Merilis aplikasi tidak termasuk rencana ini.

Kerjakan berurutan. Centang tugas kalau bukti di "Selesai kalau" sudah ada.

## Bisa dikerjakan sekarang

- [ ] **1. Gabungkan perbaikan UI/UX dan animasi loading**
  - Cek tampilannya, lalu commit file di `src/app` dan `docs/Design.md` saja. File di `data/` cuma berubah format barisnya, dan `Chlono.zip` tidak perlu ikut.
  - Selesai kalau: pull request sudah masuk `main` dan semua tes lolos.
- [ ] **2. Buat "Target tercapai" tidak terlalu yakin**
  - Tulis rentang labanya di sebelah label, di `src/app/(workspace)/keputusan/comparison.tsx`.
  - Selesai kalau: strategi gabungan S1 menampilkan Rp26 juta bersama rentang Rp18–31 juta.
- [ ] **3. Kembalikan kolom kode juri**
  - Server masih menerima kodenya. Cukup tautan kecil "Punya kode juri?" di form target dan ruang chat.
  - Selesai kalau: kode benar memakai jatah juri, dan kode salah menampilkan pesan yang jelas.

## Nunggu yang lain dulu

Jangan mulai sebelum yang ditulis di "Nunggu" sudah beres.

- [ ] **4. Tampilkan laba kalau pemilik diam saja**
  - Nunggu: Ghufron mengirim angka "diam saja" ke layar.
  - Pasang pembandingnya di Ruang Keputusan, di sebelah laba tiap strategi.
  - Selesai kalau: pada kedai contoh S1, kondisi harga bahan naik menampilkan Rp10,2 juta tanpa tindakan.
- [ ] **5. Cek semua layar dengan AI asli menyala**
  - Nunggu: Ghufron menetapkan model AI, dan Bagaskara menyiapkan akun lihat-saja.
  - Coba di HP sungguhan, mode malam, dan akun yang cuma bisa lihat.
  - Selesai kalau: alur dari target sampai persetujuan lancar di HP dan laptop, dan akun lihat-saja tidak punya tombol aksi.
- [ ] **6. Kirim 6 screenshot ke Cezar**
  - Nunggu: semua perubahan layarmu di atas sudah masuk `main`.
  - Halaman depan, Beranda, Ringkasan, Keputusan, Kendali, dan Etalase.
  - Selesai kalau: semuanya diambil dari versi `main` terbaru dengan data contoh.
- [ ] **7. Tanda tangani surat orisinalitas sebagai ketua**
  - Nunggu: Cezar menyiapkan suratnya.
  - Selesai kalau: nama lengkap, NIM/NISN, tanggal, dan tanda tangan sudah terisi.

## Yang ditunggu orang lain darimu

- Semua: perubahan UI/UX di `main`. Ini paling dulu.
- Cezar: 6 screenshot.

## Aturan bersama

- Kerja di branch sendiri dan buka pull request kecil.
- Sebelum menggabungkan, pastikan `npm run lint`, `npm run typecheck`, `npm test`, dan `npm run build` lolos.
- Setelah masuk `main`, kabari Cezar apa yang berubah supaya bisa di-QC. Bug yang dia temukan di bagianmu, kamu yang perbaiki.
- Jangan commit `.env.local` atau kunci rahasia apa pun.
- Setelah semua tugas selesai, hanya perbaikan bug, tanpa fitur baru.
