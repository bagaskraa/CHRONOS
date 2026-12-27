# Perbaikan database dan backend CHRONOS — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pemilik dapat mengubah strategi, menyetujui satu pesanan sampel, memeriksa hasilnya, dan memulihkan tindakan yang diizinkan tanpa pesanan ganda atau kehilangan bukti.

**Architecture:** Pertahankan Next.js, kontrak `AgentStore`, penyimpanan memori untuk lokal dan PostgreSQL melalui RPC untuk produksi. Pertahankan `agent_world` sebagai kondisi terkini per pemilik dan skenario. Simpan bukti keputusan dan pekerjaan email secara terpisah dalam transaksi yang sama dengan perubahan bisnis.

**Tech Stack:** Node.js ≥24, Next.js 16.5.3 App Router, TypeScript, Supabase PostgreSQL/Auth, Resend, Vercel, Vitest dan PGlite.

**Spec:** [PRD §6, §10–11, §14–17](../../PRD.md) · [Kontrak API](../../API-AGEN.md) · [Desain agen §11](../../AI-AGENT.md) · [Guidebook hlm. 15–25](../../software-development-rules.pdf).

## Global Constraints

- Rencana per 26 Desember 2026, acuan `37677e6`. Status diperbarui 27 Desember 2026. T1 cloud memakai izin terpisah. T2–T5 masuk commit lokal 874bca4. T6 terbatas pada pengujian lokal. Kotak yang mencakup pemeriksaan eksternal atau UI tetap terbuka. Lihat [hasil dan batas pengujian](../../plans/verifikasi-backend.md).
- PRD menetapkan Gate 1 dan Gate 2 sebagai target internal tim. Tenggat kompetisi mengikuti guidebook. Semua jam memakai WIB.
- FR-20–26 mewajibkan kendali pemilik, pemeriksaan versi, hasil terverifikasi dan jejak keputusan. Token acak 256 bit, simpan hash, sekali pakai, berlaku 30 menit. Target tindakan tanpa izin dan duplikasi masing-masing nol.
- FR-27–30 membatasi Resend ke inbox tim. Pengguna sendiri mengirim kontak asli lewat `mailto:` atau `wa.me`. Catat hanya `contact_opened`. Gunakan data sintetis. Rahasia tetap di server.
- Gunakan migrasi baru berurutan. Aktifkan RLS, cabut akses tabel dan RPC dari public, anon dan authenticated, batasi hak service_role sesuai fungsi. Periksa identitas dan peran di server karena service_role melewati RLS. Baca panduan Next yang relevan di `node_modules/next/dist/docs/` sesuai AGENTS.md sebelum implementasi.
- Nama RPC, tabel baru, anggaran waktu dan jeda pengulangan di bawah merupakan usulan teknis. Pertahankan respons klien yang ada kecuali penambahan status yang disepakati bersama Pengembang 3.

## Review Focus

1. Persetujuan datang sewaktu agen membuat usulan pengganti. Hanya satu jalur boleh menang (T2).
2. Stok habis tanpa perubahan harga. Jangan membuat pesanan atau mengirim email (T3).
3. Proses mati setelah pesanan tercatat. Pekerjaan email harus dapat ditemukan lagi (T4).
4. Webhook ganda atau terlambat setelah reset. Jangan menghidupkan pesanan lama (T4–T5).
5. Pemulihan atau reset gagal di tengah penyimpanan. Kondisi bisnis, anggaran dan riwayat harus konsisten (T5).

---

## Urutan dan kapasitas

| Tanggal | Penanggung jawab | Hasil yang harus bisa diperiksa |
|---|---|---|
| 26–27 Des | Pengembang 2 (P2), 5 jam | T1, migrasi dasar dan akses di lingkungan uji. P3 memperoleh kontrak status sejak awal |
| 27–29 Des | P2, 9 jam | T2, audit dan penggantian atomik. P1 mengerjakan T3 secara paralel, 5 jam |
| 29 Des–1 Jan | P2, 12 jam | T4, satu pesanan dan satu email. P1 mengintegrasikan T5, 5 jam |
| 1–2 Jan | P2, 5 jam bersama P1 dan P3 | Uji koneksi nyata, empat layar, pemulihan dan Gate 1 |
| 3–6 Jan | Seluruh tim | Perbaikan hasil uji, Gate 2, bukti demo dan pembekuan |

Sekitar 31 jam P2 sampai Gate 1, mengacu asumsi PRD 4–6 jam/hari. P2 mengintegrasikan migrasi sesuai urutan. P1 dan P2 menyepakati tipe bersama sebelum mengubah `execution.ts`. P3 menangani UI. Anggota dokumentasi menyimpan bukti, diagram dan batasan. Bila tim tinggal tiga orang, pindahkan seluruh fitur tambahan ke roadmap sesuai K15. Jangan memotong pengujian izin demi fitur tambahan.

## Peta perubahan

Semua nama berkas server di bawah relatif terhadap `src/lib/server/`. Migrasi berada di `supabase/migrations/`. Setiap perubahan `store.ts` harus memiliki implementasi setara di `sql-store.ts` dan `memory-store.ts`. Uji keduanya dengan kontrak yang sama di `store.test.ts`. Sesuaikan pembersihan tabel di `test-database.ts` untuk setiap migrasi.

| Tahap | Berkas baru | Berkas utama yang diubah |
|---|---|---|
| T1 | `docs/plans/verifikasi-backend.md` | `store.test.ts`, `README.md` |
| T2 | `20261227000000_audit_replace.sql`, `proposal-service.ts` | `agent-service.ts`, `agent-service.test.ts`, penyimpanan |
| T3 | `supplier-check.ts`, `supplier-check.test.ts` | `world.ts`, `execution.ts`, `execution.test.ts`, `src/lib/client/chronos.ts` |
| T4 | `20261229000000_order_outbox.sql`, `outbox.ts`, `outbox.test.ts`, `src/app/api/internal/outbox/route.ts` | `execution.ts`, `email.ts`, `email-status.ts`, `config.ts`, `.env.example`, penyimpanan |
| T5 | `20261231000000_reset_rewind.sql` | `execution.ts`, `execution.test.ts`, `data-service.ts`, `data-service.test.ts`, penyimpanan |
| T6 | Bukti uji di dokumen T1 | `docs/API-AGEN.md`, `docs/AI-AGENT.md`, `README.md` |

## Pelaksanaan

Gunakan Node 24. Jalankan `rtk npm ci` pada checkout bersih. Untuk T1–T5, tulis kasus Vitest yang disebutkan, jalankan perintah tahap sebelum perubahan, pastikan kegagalan sesuai perilaku yang kurang, lalu jalankan ulang sampai seluruh tes lulus. Contoh asersi memakai hasil fixture lokal tiap tes. Pisahkan commit tiap tahap setelah pemeriksaan diff.

### T1 · Verifikasi database dan konfigurasi (P0)

- [x] Buat tes `service role only` yang memeriksa hak untuk semua tabel dan RPC agen termasuk unggahan. Periksa katalog untuk kedua peran klien dengan asersi `expect(exposedObjects).toEqual([])`. Tambahkan regresi `production missing secret` dengan `expect(config.aiBlocked).toBe("penghitung_belum_siap")` saat kunci model tersedia tetapi konfigurasi penghitung tidak lengkap. Bila tes sudah hijau, pertahankan sebagai baseline.
- [x] Jalankan `rtk npm test -- src/lib/server/store.test.ts src/lib/server/config.test.ts`. Perbaiki selisih hak melalui migrasi tambahan jika ditemukan.
- [x] Di proyek Supabase uji yang disetujui tim, cek riwayat migrasi sebelum menerapkan dua migrasi awal yang belum terpasang. Uji RPC melalui REST memakai konfigurasi server seperti produksi. PGlite hanya menguji SQL secara lokal.
- [x] Ikuti [konfigurasi Pengembang 2](../../API-AGEN.md#tugas-pengembang-2). Uji login pemilik A/B dan viewer, pembacaan lintas pemilik ditolak, viewer tidak bisa menulis, data bertahan setelah restart, kuota tetap setelah reset. Bedakan sesi demo sah dari permintaan tanpa identitas. Catat kode respons dan ID anonim. Bila akses belum tersedia, tandai pengujian cloud tertunda dan lanjutkan pengujian lokal.
- [x] Commit `test: verifikasi hak database dan konfigurasi demo`.

### T2 · Audit dan penggantian proposal atomik (P0, FR-20–21, FR-25–26)

- [ ] Tambah tes `replacement rollback`, `decision races replacement` dan `audit survives reset`. Setelah kegagalan insert, `expect(old.status).toBe("pending_approval")`. Saat persetujuan menang, `expect(replacement).toBeNull()`. Uji dua koneksi PostgreSQL independen di staging karena PGlite satu koneksi tidak membuktikan perilaku konkuren.
- [x] Jalankan `rtk npm test -- src/lib/server/store.test.ts src/lib/server/agent-service.test.ts`.
- [x] Buat `agent_audit_log` dengan ID kejadian unik, owner, scenario, generasi demo, aktor, run, waktu server, jenis, ID snapshot, versi, parameter yang disaring dan hasil. Simpan salinan tetap input keputusan yang relevan beserta versinya saat usulan dibuat. Hindari token, kunci dan isi CSV mentah. Batasi role aplikasi ke INSERT/SELECT. Tanpa penghapusan berantai dari run. Catat persetujuan, penolakan, penggantian dan pembatalan dalam transaksi perubahan status. Sediakan pembacaan terbatas pemilik dan generasi aktif untuk Control Center.
- [x] Tambahkan `AgentStore.replaceRun(oldId: string, next: RunRecord, approval: {tokenHash: string, expiresAt: Date}): Promise<boolean>` lewat RPC `agent_replace_run`. Gunakan urutan kunci yang sama dengan `agent_decide`. Periksa pemilik, skenario, generasi, versi dan status pending. Nonaktifkan yang lama, simpan yang baru beserta harga terkait dan tulis audit dalam satu transaksi. Konflik menghasilkan false tanpa mutasi. Kesalahan penulisan membatalkan seluruh transaksi.
- [x] Pindahkan pemanggilan bersama ke `proposal-service.ts` melalui `replaceProposal(store: AgentStore, oldId: string, next: RunRecord, approval: {tokenHash: string, expiresAt: Date}): Promise<void>`. Tangani false sebagai konflik 409 atau kejadian konflik jika stream sudah terbuka. Jangan keluarkan token pengganti. Terapkan pada pesan lanjutan dan perubahan anggaran. Untuk revisi asumsi, batalkan segera versi lama yang sudah tidak valid dan catat kegagalan kalkulasi secara eksplisit.
- [x] Ulangi tes. Buktikan klik ganda, penolakan, token kedaluwarsa, snapshot usang dan penulisan audit gagal tidak membuat efek ganda. Commit `fix: satukan penggantian usulan dan audit keputusan`.

### T3 · Revalidasi sebelum pesanan (P0, FR-22–25)

- [x] Tulis tes `price boundary` untuk Rp40.000 dengan batas Rp50.000. `expect(check(42000)).toBe("ok")`, `expect(check(42001)).toBe("reapprove")`. Uji juga turun lebih dari 5%, melewati batas walau kenaikan kecil, stok 1 L untuk permintaan 2 L dan pemasok mundur. Untuk dua kasus terakhir, `expect(orders).toHaveLength(0)` dan `expect(emails).toHaveLength(0)`.
- [x] Jalankan `rtk npm test -- src/lib/server/supplier-check.test.ts src/lib/server/execution.test.ts`.
- [x] Definisikan `checkSupply(input: {approved: number, current: number, cap: number, requestedMl: number, availableMl: number | null, active: boolean}): "ok" | "reapprove" | "unavailable"`. Gunakan rupiah utuh dan mililiter. Status tidak aktif, stok kurang atau tidak diketahui menahan pesanan. Untuk sumber web, tampilkan ketidakpastian dan kontak manual. Pastikan demo S1 punya stok sintetis berlabel.
- [x] Simpan status, stok dan harga pemasok tiruan per skenario dalam World. Sediakan kontrol gangguan khusus demo di samping perubahan harga. Baca ulang kondisi dalam setiap percobaan tulis berbasis versi. Pemasok mundur membatalkan usulan, membebaskan anggaran yang dicadangkan dan memicu pencarian ulang. Harga material memanggil alur kartu baru. Jangan mengganti pemasok otomatis.
- [ ] Ulangi tes termasuk dua permintaan atas stok terakhir. Pastikan T4 mengurangi stok sekali bersama pesanan. Verifikasi di UI perubahan asumsi limbah Rp3 juta menjadi Rp1 juta mengubah laba D Rp26 juta menjadi Rp24 juta. Commit `fix: periksa pemasok dan stok sebelum eksekusi`.

### T4 · Pesanan dan antrean email (P0, FR-23–24, FR-27–30)

- [x] Tambah tes `crash after commit`, `duplicate execute`, `late webhook`, `unknown delivery` dan `quota exhausted`. Untuk satu persetujuan ganda, `expect([orders.length, jobs.length]).toEqual([1, 1])`. Setelah pemulihan, `expect(uniqueMessageIds.size).toBe(1)`. Bila status tidak diketahui, `expect(blindResends).toBe(0)`.
- [x] Jalankan `rtk npm test -- src/lib/server/outbox.test.ts src/lib/server/execution.test.ts src/lib/server/store.test.ts`.
- [x] Buat `agent_outbox` dengan kunci unik `(owner, idempotency_key)` berdasarkan ID persetujuan dan versi, run, scenario, generasi, payload tetap, status, attempts, next_attempt_at, lease_until, holder, message_id, waktu dan ringkasan error. Indeks pekerjaan yang siap diambil. Simpan satu pekerjaan per pesanan sampel.
- [x] Definisikan `AgentStore.commitOrder(input: {record: RunRecord, version: number, world: World, key: string, email: Email}): Promise<"created" | "existing" | "conflict">`. RPC `agent_commit_order` memvalidasi ulang persetujuan dan versi, lalu menyimpan World hasil T3, audit dan pekerjaan queued secara atomik. Duplikat membaca hasil lama. Konflik versi memuat ulang data dan mengulang T3. Kegagalan antrean membatalkan pesanan. Jangan kirim email dari dalam transaksi.
- [ ] Buat `drainOutbox(now: Date, limit: number): Promise<number>` di `outbox.ts`. Klaim batch lewat RPC memakai row lock dan SKIP LOCKED, lease 60 detik, periksa holder saat menyimpan hasil. Panggil segera setelah commit dan sediakan pemicu terjadwal terautentikasi di endpoint internal. P2 harus membuktikan jadwal berjalan pada paket hosting yang dipilih tanpa browser terbuka. Bila tidak tersedia, gunakan pemanggil terjadwal lain yang disetujui tim. Tombol coba lagi hanya meminta pemeriksaan pekerjaan yang sama.
- [x] Gunakan `sendToTeam` dengan kunci tetap dan inbox dari konfigurasi server. Coba ulang hanya kegagalan sementara yang pasti, setelah 1, 5, lalu 15 menit. Batasi dalam jendela 23 jam yang ada. Setelah timeout ambigu, cek webhook/status dahulu, lalu eskalasi bila belum pasti. Kuota habis atau konfigurasi kosong harus terlihat sebagai email tertahan. Pisahkan status pesanan dari status email. Simpan ID, waktu dan hasil pengiriman. Dedup webhook terverifikasi dan cegah status lama menimpa hasil akhir.
- [x] Simulasikan respons RPC hilang setelah commit. Baca ulang pesanan dan pekerjaan menggunakan kunci semula, lalu pastikan percobaan berikutnya mengembalikan ID yang sama. Bila status belum dapat dibaca, tampilkan status belum pasti dan jangan membuat ID baru.
- [ ] Ulangi tes. Di staging, gunakan inbox tim, matikan proses setelah commit lalu verifikasi pemulihan otomatis, satu ID email, satu pesanan. Uji bounce dengan fixture, alamat di luar allowlist ditolak, klik tautan hanya mencatat kontak dibuka. Commit `feat: simpan pesanan dan antrean email secara atomik`.

### T5 · Reset dan REWIND konsisten (P0, FR-02, FR-26, PRD §10)

- [x] Uji `reset during dispatch`, `reset isolates generation` dan `undo rollback`. `expect(busy.status).toBe(409)`, `expect(quotaAfter).toEqual(quotaBefore)`, `expect(spendAfterFailedUndo).toBe(spendBefore)`. Pengiriman lama setelah reset tidak boleh mengubah World baru.
- [x] Jalankan `rtk npm test -- src/lib/server/execution.test.ts src/lib/server/data-service.test.ts src/lib/server/store.test.ts`.
- [x] Implementasikan `AgentStore.resetScenario(owner: string, scenarioId: string, version: number): Promise<"ok" | "busy" | "conflict">`. Kunci per pemilik dan skenario, periksa proses aktif, tahan reset selama pengiriman belum pasti, batalkan pekerjaan yang belum dikirim, bersihkan run aktif dan ganti World dengan generasi baru dalam satu transaksi. Tolak tulisan dari generasi lama. Simpan audit reset, pertahankan kuota dan unggahan. Hapus token klien setelah sukses.
- [x] Implementasikan `AgentStore.commitUndo(record: RunRecord, version: number, world: World): Promise<boolean>`. Periksa versi, persetujuan pemulihan baru dan dampak terbaru. Simpan perubahan World, status reverted, penyesuaian anggaran yang memang dapat dibebaskan dan audit secara atomik. Jangan menghapus penjualan atau menarik email terkirim.
- [x] Ulangi tes, buktikan reset satu usaha tidak mengubah usaha lain. Commit `fix: jaga konsistensi reset dan pemulihan`.

### T6 · Uji penerimaan dan rilis (P0)

- [ ] Jalankan `rtk npm run lint`, `rtk npm run typecheck`, `rtk npm test`, `rtk npm run build`. Semua harus keluar dengan kode 0. Catat jumlah tes dan commit. Jalankan `rtk npm run agent -- S1` untuk regresi lokal dan evaluasi model aktual pada konfigurasi rilis dengan kuota tim. Pisahkan bukti AI tiruan dan AI asli.
- [ ] Ukur waktu kalkulasi dan langkah LLM pada S1, termasuk percobaan lambat. Catat target asumsi PRD §14 berupa kalkulasi cabang di bawah 2 detik dan langkah LLM di bawah 15 detik. Periksa indikator progres, catat penyimpangan dan bedakan durasi satu langkah dari keseluruhan proses.
- [ ] Jalankan seluruh matriks PRD §15. Tambahkan rekaman uji berikut pada URL rilis dengan data sintetis. Setiap bukti memuat waktu, SHA, skenario, hasil aktual, ID yang disamarkan dan penanggung jawab.

| Jalur | Bukti lulus | Rubrik preliminary |
|---|---|---|
| Twin → Decision Room | S1 laba awal Rp15 juta, target Rp25 juta, cabang A/B/C/D Rp17/19/18/26 juta. Tampilkan query dan perubahan rencana saat D turun ke Rp24 juta | Agen dan kendali manusia 25%, nilai solusi 20% |
| Control Center → Etalase | Tolak menghasilkan nol efek. Setujui sampel 2 L Rp40.000, batas Rp50.000. Klik ganda menghasilkan satu pesanan dan satu pesan ke inbox tim. Pesanan rutin tetap | Fungsionalitas 20%, arsitektur 15% |
| Gangguan dan REWIND | Pemasok mundur menahan pesanan. Promo dipulihkan setelah izin baru. Riwayat penjualan tetap ada. Tampilkan perbedaan data aktual dan simulasi | UI/UX dan poster 10%, dampak 10% |

- [ ] **2 Jan 2027, 20.00 WIB · Gate 1.** Enam modul inti, empat permukaan, persetujuan, eksekusi, DOMINO dan REWIND lulus di URL publik. Jika belum, set `FEATURES_OFF=mirror,morph,phoenix`, fokus ke inti dan catat kegagalan. Mode terbatas tidak membuktikan eksekusi AI asli.
- [ ] **4 Jan, 20.00 WIB · Gate 2.** Hanya aktifkan tambahan teruji. Untuk kegagalan migrasi sebelum freeze, hentikan worker dan penulisan terkait, cocokkan ID pesanan dengan pekerjaan tertunda, pulihkan aplikasi kompatibel sebelumnya dan gunakan migrasi korektif. Jangan hapus data atau memutar ulang email membabi buta.
- [ ] **5 Jan.** Deploy kandidat final. Uji akun juri dari sesi baru. Rekam satu pengambilan 150 detik minimal 720p dengan tool call nyata dan persetujuan. Uji tautan QR tanpa login. Simulasi pengumpulan pukul 20.00 WIB.
- [ ] **6 Jan sebelum 23.59 WIB.** Pastikan proposal, poster, surat orisinalitas, repo publik dengan README sembilan bagian, aplikasi dan video konsisten. Catat lisensi dan deklarasi AI. Commit dokumentasi sebelum rilis final, cocokkan SHA deploy dengan repo, simpan bukti pengumpulan. Kode, fitur inti dan arsitektur dibekukan.
- [ ] **Setelah freeze.** Sampai 19 Jan pukul 23.59 WIB jaga akses, kuota dan akun demo. Hanya perawatan yang diizinkan guidebook, termasuk redeploy commit yang sama. Bila lolos, pitch deck sebelum 16 Jan 23.59, final 17 Jan. Siapkan video cadangan dan latih peralihan dalam dua menit.

## Sesudah kompetisi (P2)

Ukur ukuran World, latensi RPC dan konflik versi sebelum memecah tabel pesanan, katalog dan transaksi. Evaluasi pemindahan unggahan terkompresi ke penyimpanan objek dan definisikan retensi per jenis data. Tinjau pembersihan otomatis 40 hari sebelum menerima data bisnis nyata. Pisahkan kuota dan orkestrasi dari `agent-service.ts` setelah kontrak stabil. Hindari perubahan skema besar selama masa pembekuan.
