# Rencana Cezar: QC dan dokumen

Hasil akhirnya: proposal, README, lisensi, surat orisinalitas, poster, dan naskah demo siap, dan aplikasinya sudah dicoba dari sisi pengguna tanpa bug berat yang tersisa. Merilis aplikasi dan merekam video final tidak termasuk rencana ini.

Kerjakan berurutan. Centang tugas kalau bukti di "Selesai kalau" sudah ada.

## Bisa dikerjakan sekarang

- [ ] **1. QC aplikasi setiap ada perubahan (rutin)**
  - Tiap ada perubahan masuk `main`, coba aplikasinya seperti pemilik kedai. Tidak perlu memeriksa kodenya. Daftar yang dicoba ada di bagian "Cara QC".
  - Mulai dari sekarang dengan mode terbatas dan data contoh.
  - Selesai kalau: setiap perubahan sudah dicoba, dan semua bug yang ditemukan sudah dicatat.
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
- [ ] **10. QC akhir**
  - Nunggu: tugas Paulus, Ghufron, dan Bagaskara selesai, kecuali cek akhir Bagaskara.
  - Ulangi seluruh daftar di "Cara QC" dengan AI, login, dan email asli, di laptop dan HP.
  - Selesai kalau: semua poin lolos dan tidak ada bug berat yang tersisa. Kabari Bagaskara supaya cek akhirnya bisa jalan.

## Cara QC

Ambil versi terbaru dengan `git switch main` dan `git pull`, lalu jalankan `npm ci` dan `npm run dev`. Buka http://localhost:3000.

**Yang dicoba:**

- [ ] Pengguna baru bisa mulai dari halaman depan sampai melihat data contoh tanpa bingung.
- [ ] Upload CSV yang benar berhasil, dan CSV yang salah memunculkan pesan yang jelas.
- [ ] Isi target laba, jalankan analisis, dan hasilnya masuk akal.
- [ ] Keempat ruang chat menjawab sesuai pertanyaan, dengan angka dan saran pemasok yang sama.
- [ ] Setuju menjalankan aksi satu kali, meski tombolnya diklik dua kali.
- [ ] Tolak tidak menjalankan apa pun.
- [ ] Membatalkan promo mengembalikan keadaan semula.
- [ ] Refresh, tombol kembali, dan pindah halaman tidak menghilangkan hasil.
- [ ] Tampilan rapi di HP dan mode malam, dan tulisannya mudah dipahami.

**Kalau ketemu bug,** buat satu Issue di GitHub untuk tiap bug:

```text
Judul: [Berat/Sedang/Ringan] masalahnya apa
Langkah: 1. ... 2. ... 3. ...
Harusnya: ...
Yang terjadi: ... (sertakan screenshot)
Perangkat: laptop / HP, browser apa
```

- **Berat:** aplikasi macet, angka salah, data hilang, atau aksi jalan tanpa persetujuan. Harus beres sebelum siap rilis.
- **Sedang:** fitur jalan tapi membingungkan.
- **Ringan:** salah ketik atau tampilan kurang rapi.

**Bug diserahkan ke:** tampilan ke Paulus, jawaban AI dan angka ke Ghufron, data, login, dan email ke Bagaskara. Setelah diperbaiki, coba lagi, dan tutup Issue-nya hanya kalau sudah benar.

## Nama file berkas lomba

- `SoftDev_GEMINI MAKE NO MISTAKE_Paulus Ale Kristiawan_Proposal.pdf`
- `SoftDev_GEMINI MAKE NO MISTAKE_Paulus Ale Kristiawan_Orisinalitas.pdf`
- `SoftDev_GEMINI MAKE NO MISTAKE_Paulus Ale Kristiawan_Poster.png` (atau `.jpg`)

## Yang ditunggu orang lain darimu

- Semua: daftar bug dari QC.
- Bagaskara: kabar bahwa QC akhir sudah lolos.
- Paulus: surat yang siap ditandatangani dan poster untuk dicek visualnya.

## Aturan bersama

- Kerja di branch sendiri dan buka pull request kecil.
- Jangan commit kunci rahasia atau data pribadi asli.
- Setelah semua tugas selesai, hanya perbaikan kesalahan, tanpa isi baru.
