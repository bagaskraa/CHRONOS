# Rencana Cezar: dokumen dan tes pull request

Hasil akhirnya: proposal, README, lisensi, surat orisinalitas, poster, dan naskah demo siap, dan setiap pull request sudah dites sebelum digabung. Merilis aplikasi dan merekam video final tidak termasuk rencana ini.

Kerjakan berurutan. Centang tugas kalau bukti di "Selesai kalau" sudah ada.

## Bisa dikerjakan sekarang

- [ ] **1. Tes setiap ada pull request baru (rutin)**
  - Ini berulang sampai semua pull request selesai. Langkahnya ada di bagian "Cara tes pull request".
  - Selesai kalau: setiap pull request punya komentar hasil tes sebelum digabung.
- [ ] **2. Masukkan draf proposal ke `main`**
  - Drafnya masih di branch `feat/proposal-dan-verifikasi`. Isi juga dua nama yang masih `[ISI NAMA]`.
  - Selesai kalau: pull request sudah digabung.
- [ ] **3. Lengkapi README dan lisensi**
  - Guidebook meminta 9 bagian: header, fitur, tech stack, prasyarat, environment variables, cara mulai, contoh pemakaian, akun demo, dan lisensi. Saran lisensinya MIT, kalau semua setuju.
  - Selesai kalau: 8 bagian terisi, akun demo ditandai menyusul, dan file `LICENSE` sudah masuk.
- [ ] **4. Siapkan surat orisinalitas**
  - Pakai [template resmi](https://ipb.link/orisinalitas-tech-league). Tulis semua alat AI yang dipakai tim, termasuk Claude, karena AI tanpa deklarasi bisa didiskualifikasi.
  - Selesai kalau: isinya sama dengan deklarasi AI di proposal, siap ditandatangani Paulus, dan berupa PDF maksimal 2 MB.
- [ ] **5. Tulis naskah demo**
  - Ikuti naskah 150 detik di PRD bagian 16. Agen harus terlihat memakai alat, lalu pemilik menyetujui sebelum aksi berjalan. Sebutkan bahwa pesanan masuk ke pemasok tiruan dan email masuk ke inbox tim.
  - Selesai kalau: naskahnya muat dalam 90 detik sampai 3 menit saat dibaca.

## Nunggu yang lain dulu

Jangan mulai sebelum yang ditulis di "Nunggu" sudah beres.

- [ ] **6. Isi akun demo di README**
  - Nunggu: akun demo dari Bagaskara.
  - Selesai kalau: 9 bagian README lengkap dan akun demonya bisa dipakai masuk.
- [ ] **7. Latihan demo**
  - Nunggu: Ghufron selesai menguji AI asli di empat ruang chat.
  - Jalankan naskah di komputer lokal dengan AI asli.
  - Selesai kalau: satu latihan selesai dalam 90 detik sampai 3 menit tanpa terputus.
- [ ] **8. Buat poster**
  - Nunggu: screenshot dari Paulus.
  - Ukuran 1080 × 1350 piksel, JPG atau PNG, maksimal 5 MB. Isinya identitas tim, judul, fitur atau arsitektur, tampilan aplikasi, dan kode QR. QR boleh mengarah ke repo GitHub.
  - Selesai kalau: Paulus setuju dengan visualnya dan QR terbuka di HP tanpa login.
- [ ] **9. Finalkan proposal jadi PDF**
  - Nunggu: screenshot dari Paulus, nama model AI dari Ghufron, dan catatan hasil uji dari Ghufron dan Bagaskara.
  - Pakai [template sampul](https://ipb.link/cover-proposal-tech-league), masukkan screenshot dan hasil uji terbaru, lalu selesaikan semua catatan `TODO TIM`.
  - Format: A4, Times New Roman 12 (judul 14), spasi 1,5, rata kiri-kanan, margin kiri 4 cm dan sisi lain 3 cm.
  - Selesai kalau: isi maksimal 10 halaman, daftar pustaka maksimal 1, lampiran maksimal 5, ukuran maksimal 10 MB, dan tidak ada klaim uji yang belum dilakukan.

## Cara tes pull request

1. Ambil branch-nya: `git fetch`, lalu `git switch nama-branch` dan `git pull`.
2. Jalankan berurutan: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
3. Jalankan `npm run dev`, lalu coba bagian yang diubah di browser.
4. Coba juga alur utamanya: isi target laba, jalankan analisis, lalu setujui usulan. Pastikan tidak ada aksi yang jalan sebelum disetujui.
5. Tulis hasilnya sebagai komentar di pull request:

   ```text
   Hasil tes: LOLOS / GAGAL
   Lint, typecheck, test, build: lolos / gagal di ...
   Yang dicoba di browser: ...
   Masalah yang ditemukan: ... (sertakan langkah dan screenshot)
   ```

Kalau lolos, pull request boleh digabung. Kalau gagal, pembuat pull request yang memperbaiki, lalu kamu tes ulang. Untuk pull request yang cuma mengubah dokumen, cukup cek isi dan tautannya.

## Nama file berkas lomba

- `SoftDev_GEMINI MAKE NO MISTAKE_Paulus Ale Kristiawan_Proposal.pdf`
- `SoftDev_GEMINI MAKE NO MISTAKE_Paulus Ale Kristiawan_Orisinalitas.pdf`
- `SoftDev_GEMINI MAKE NO MISTAKE_Paulus Ale Kristiawan_Poster.png` (atau `.jpg`)

## Yang ditunggu orang lain darimu

- Semua: hasil tes pull request, supaya bisa digabung.
- Paulus: surat yang siap ditandatangani dan poster untuk dicek visualnya.

## Aturan bersama

- Kerja di branch sendiri dan buka pull request kecil. Untuk pull request buatanmu, minta anggota lain yang mengecek.
- Jangan commit kunci rahasia atau data pribadi asli.
- Setelah semua tugas selesai, hanya perbaikan kesalahan, tanpa isi baru.
