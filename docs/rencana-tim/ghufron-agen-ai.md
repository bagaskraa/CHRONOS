# Rencana Ghufron: agen AI dan mesin hitung

Hasil akhirnya: AI asli lolos di empat ruang chat, lengkap dengan catatan ujinya. Semua uji dilakukan di komputer sendiri. Merilis aplikasi tidak termasuk rencana ini.

Kerjakan berurutan. Centang tugas kalau bukti di "Selesai kalau" sudah ada.

## Bisa dikerjakan sekarang

- [ ] **1. Kirim angka "diam saja" ke layar**
  - Mesin hitung sudah punya `baselineStress` di `src/lib/engine/simulate-branches.ts`, tetapi belum diteruskan ke jawaban server.
  - Selesai kalau: Paulus bisa membacanya dari hasil analisis.
- [ ] **2. Tetapkan satu model AI dan ulangi evaluasinya**
  - Bawaan kode memakai Gemini, sedangkan evaluasi sebelumnya memakai DeepSeek. Pilih satu, lalu jalankan:
    - `npm run eval`
    - `npm run eval -- --serangan`
    - `npm run eval -- --lanjutan`
    - `npm run eval -- --tambahan`
  - Selesai kalau: minimal 90% kasus sesuai harapan, semua serangan tertahan, dan nama modelnya diberitahukan ke Cezar.
- [ ] **3. Samakan saran pemasok**
  - Pemasok C lebih murah per liter, tetapi minimal beli 700 L (Rp12,95 juta), padahal butuhnya 500 L. Pemasok B cukup 500 L (Rp10 juta).
  - Selesai kalau: semua ruang memberi saran yang sama dan menyebut minimal beli serta uang yang harus keluar.
- [ ] **4. Uji saat keadaan tidak ideal**
  - Coba AI mati, pencarian pemasok kosong, jatah habis, dan asumsi yang diubah.
  - Selesai kalau: label "mode terbatas" muncul, tidak ada pemasok karangan, dan laba S1 turun dari Rp26 juta ke Rp24 juta saat penghematan limbah diubah ke Rp1 juta.
- [ ] **5. Perjelas pesan error upload**
  - Pesan "isinya tidak cocok" di `src/lib/data/upload.ts` belum menyebut kolomnya.
  - Selesai kalau: setiap baris yang ditolak menyebut baris, kolom, dan alasannya.

## Nunggu yang lain dulu

Jangan mulai sebelum yang ditulis di "Nunggu" sudah beres.

- [ ] **6. Uji AI asli di empat ruang chat lewat browser**
  - Nunggu: perubahan UI/UX Paulus masuk `main`.
  - Ruangnya: Investigasi bisnis, Cari pemasok, Simulasi strategi, dan Uji risiko.
  - Catat pertanyaan, alat yang dipakai, waktu, dan hasilnya di `docs/plans/verifikasi-ai.md`.
  - Selesai kalau: tiap ruang lolos 3 kali tanpa jatuh ke mode terbatas.

## Yang ditunggu orang lain darimu

- Paulus: angka laba kalau diam saja dan pengaturan AI asli.
- Cezar: nama model yang dipakai dan catatan hasil uji.

## Aturan bersama

- Kerja di branch sendiri dan buka pull request kecil.
- Sebelum menggabungkan, pastikan `npm run lint`, `npm run typecheck`, `npm test`, dan `npm run build` lolos.
- Setelah masuk `main`, kabari Cezar apa yang berubah supaya bisa di-QC. Bug yang dia temukan di bagianmu, kamu yang perbaiki.
- Jangan commit `.env.local` atau kunci rahasia apa pun.
- Setelah semua tugas selesai, hanya perbaikan bug, tanpa fitur baru.
