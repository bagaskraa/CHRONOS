# CHRONOS

*Test tomorrow before changing today.*

Aplikasi web berbasis agen AI yang membantu pemilik kedai kopi menguji strategi sebelum menjalankannya. Detail produk ada di [docs/PRD.md](docs/PRD.md).

## Menjalankan proyek

```bash
npm install
cp .env.example .env.local
npm run dev
```

Buka http://localhost:3000.

Untuk Supabase, buka Settings → API Keys. Isi `SUPABASE_URL` dengan URL proyek, `SUPABASE_SECRET_KEY` dengan kunci `sb_secret_…` untuk database dan `SUPABASE_PUBLISHABLE_KEY` dengan `sb_publishable_…` untuk login. Perbarui juga variabel deployment saat migrasi. Kunci JWT lama tidak digunakan lagi. Simpan secret hanya di server. Jika sudah memakai `.env`, hindari menimpa nilainya dengan entri kosong di `.env.local`.

Gunakan Node.js 24 atau lebih baru. Jalankan `npm run typecheck` agar Next.js membuat tipe route sebelum TypeScript memeriksa kode. Lihat [verifikasi backend](docs/plans/verifikasi-backend.md) untuk membedakan hasil tes lokal dan pengujian Supabase.

## Perintah

### Database dan antrean email

Untuk database baru, terapkan seluruh migrasi di `supabase/migrations` sesuai urutan nama. Supabase Cloud CHRONOS sudah mencatat enam versi hingga `20270101000000_escalate_outbox`. Beranda dan ruang kerja memerlukan migrasi ketujuh [20270102000000_workspaces.sql](supabase/migrations/20270102000000_workspaces.sql) sebelum menjalankan versi ini dengan Supabase. Worker memerlukan migrasi keenam untuk mengeskalasi email tanpa konfirmasi. Cocokkan riwayat CLI dan terapkan hanya versi yang belum tercatat. Jangan jalankan ulang CREATE pada objek yang sudah ada. Lihat [hasil verifikasi backend dan database](docs/plans/verifikasi-backend.md).

Saat layanan email diaktifkan, gunakan satu proses persisten `npm run outbox` atau jadwalkan POST ke `/api/internal/outbox` setiap menit dengan header `Authorization: Bearer <CRON_SECRET>`. Isi `OUTBOX_ORIGIN` dengan origin HTTPS tepercaya dan pasang rahasia acak minimal 32 karakter yang sama pada worker serta server. `npm run outbox -- --once` memproses satu batch hingga lima pekerjaan. Jalankan hanya di lingkungan yang memang diizinkan mengirim email. Tanpa penjadwal, pekerjaan tertunda tidak diproses otomatis setelah proses berhenti. Gunakan inbox tim untuk Resend dan konfigurasi webhook di [panduan API](docs/API-AGEN.md#tugas-pengembang-2).

### Skrip pengembangan

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan |
| `npm run lint` | ESLint |
| `npm run typecheck` | Cek tipe TypeScript |
| `npm test` | Unit test (Vitest) |
| `npm run data` | Buat ulang data sintetis dan ringkasannya di `data/` |
| `npm run agent -- S1` | Coba agen di terminal dengan AI tiruan, tanpa API key. Tambah `--asli` untuk memakai AI asli |
| `npm run eval` | Uji AI asli di 10 situasi. Butuh `LLM_API_KEY`. Tambah `-- --serangan` untuk 18 permintaan jahat dan tidak lazim, `-- --lanjutan` untuk 16 pesan lanjutan, `-- --tambahan` untuk 9 kasus Reality Monitor, MIRROR, MORPH, PHOENIX, dan ingatan agen, `-- 3` untuk tiga putaran, atau `-- --tiruan` untuk AI tiruan |
| `npm run build` | Build produksi |

## Struktur

- `src/app`: halaman dan route (Next.js App Router)
- `src/lib/domain`: tipe dan skema yang dipakai bersama
- `src/lib/client`: fungsi siap pakai untuk memanggil server dari layar
- `src/lib/data`: generator data sintetis dan pembaca CSV unggahan
- `src/lib/engine`: mesin hitung deterministik, tanpa LLM
- `src/lib/agent`: loop agen, alat, dan pembatasnya
- `src/lib/policy`: aturan pemilik (ECHO), diperiksa oleh kode
- `src/lib/suppliers`: pencarian pemasok lewat Tavily atau Exa, dengan data contoh sebagai cadangan
- `src/lib/server`: batas percobaan, persetujuan, eksekusi, pengembalian (REWIND), unggahan, Reality Monitor, login, penyimpanan, dan log
- `src/app/api`: [API untuk layar](docs/API-AGEN.md)
- `supabase/migrations`: tabel dan fungsi database untuk agen
- `data`: [ringkasan](data/README.md), CSV, dan data card usaha contoh, semuanya sintetis
