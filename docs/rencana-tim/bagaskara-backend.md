# Rencana Bagaskara: database, login, dan email

Hasil akhirnya: data tersimpan, akses aman, dan satu persetujuan menghasilkan tepat satu email. Semua uji dilakukan di komputer sendiri dan proyek Supabase khusus uji. Merilis aplikasi dan mengubah database utama tidak termasuk rencana ini.

Kerjakan berurutan. Centang tugas kalau bukti di "Selesai kalau" sudah ada.

## Bisa dikerjakan sekarang

- [ ] **1. Uji ketujuh migrasi di database uji**
  - Jalankan `node scripts/test-postgres.mjs` (butuh Docker), lalu pasang migrasinya di proyek Supabase khusus uji. Migrasi ketujuh dibutuhkan Beranda dan ruang kerja.
  - Selesai kalau: percakapan dan hasil analisis masih ada setelah server lokal dimatikan dan dinyalakan lagi.
- [ ] **2. Uji login asli lewat browser**
  - Coba daftar, masuk, keluar, dan akun lihat-saja. Kabari Paulus kalau akunnya siap.
  - Selesai kalau: akun A tidak bisa membuka data akun B, dan akun lihat-saja ditolak saat mencoba menyetujui.
- [ ] **3. Siapkan akun demo dan daftar pengaturan**
  - Akun demo hanya berisi data buatan. Daftar pengaturan berisi nama kunci di `.env.example`, kegunaannya, dan siapa pemegangnya, tanpa nilai rahasianya.
  - Selesai kalau: anggota lain bisa menjalankan aplikasi lengkap di laptopnya dengan daftar itu dan kunci dari pemegangnya.
- [ ] **4. Uji email asli ke inbox tim**
  - Isi `RESEND_API_KEY`, `TEAM_INBOX`, `CRON_SECRET`, dan `OUTBOX_ORIGIN=http://localhost:3000` di `.env.local`. Setujui satu sampel, lalu jalankan `npm run outbox -- --once`.
  - Selesai kalau: satu persetujuan menghasilkan tepat satu email meski tombol diklik dua kali, dan penolakan tidak mengirim apa pun.
- [ ] **5. Jalankan uji keamanan di PRD bagian 15**
  - Fokus ke persetujuan kedaluwarsa, persetujuan yang dipakai ulang, akses tanpa login, dan harga yang berubah setelah disetujui.
  - Selesai kalau: tidak ada tindakan yang jalan tanpa izin, dan hasilnya tercatat di `docs/plans/verifikasi-backend.md`.

## Nunggu yang lain dulu

Jangan mulai sebelum yang ditulis di "Nunggu" sudah beres.

- [ ] **6. Cek akhir versi gabungan**
  - Nunggu: semua pull request sudah digabung, dan bug berat dari QC Cezar sudah beres.
  - Jalankan `npm run lint`, `npm run typecheck`, `npm test`, dan `npm run build` di `main`.
  - Selesai kalau: keempatnya lolos setelah semua pull request masuk.

## Yang ditunggu orang lain darimu

- Paulus: akun lihat-saja.
- Cezar: akun demo untuk README dan catatan hasil uji.

## Aturan bersama

- Kerja di branch sendiri dan buka pull request kecil.
- Sebelum menggabungkan, pastikan `npm run lint`, `npm run typecheck`, `npm test`, dan `npm run build` lolos.
- Setelah masuk `main`, kabari Cezar apa yang berubah supaya bisa di-QC. Bug yang dia temukan di bagianmu, kamu yang perbaiki.
- Jangan commit `.env.local` atau kunci rahasia apa pun.
- Setelah semua tugas selesai, hanya perbaikan bug, tanpa fitur baru.
