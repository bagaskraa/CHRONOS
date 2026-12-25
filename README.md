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

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan |
| `npm run lint` | ESLint |
| `npm run typecheck` | Cek tipe TypeScript |
| `npm test` | Unit test (Vitest) |
| `npm run build` | Build produksi |

## Struktur

- `src/app`: halaman dan route (Next.js App Router)
