# API Agen

Untuk Pengembang 2 (backend) dan Pengembang 3 (UI).

## Mulai dari sini

Semua endpoint sudah dibungkus di `src/lib/client/chronos.ts`, lengkap dengan tipenya. Dari komponen `"use client"` cukup panggil fungsinya:

```ts
import { chronos, ChronosError } from "@/lib/client/chronos";

const twin = await chronos.twin("S1");

try {
  const done = await chronos.start({ goal, scenarioId: "S1" }, (event) => showStep(event), controller.signal);
  // Tampilkan usulan untuk ditinjau. Panggil decide hanya setelah pemilik memilih tindakan.
  if (done.approval) showProposal(done.runId, done.approval);
} catch (error) {
  if (error instanceof ChronosError) showMessage(error.message); // sudah berbahasa Indonesia
}
```

| Layar (PRD §13) | Fungsi |
|---|---|
| **Halaman awal** | `WELCOME` dan `guideUpload` dari `@/lib/agent/welcome` |
| **Twin** | `briefing` (laporan awal agen), `scenarios`, `twin`, `reset`, dan unggahan: `uploads`, `templateUrl`, `upload`, `deleteUpload` |
| **Decision Room** | `decide`, `changeBudget`, `changeAssumptions`, `askForAnother`, `ask`, `ideas` (kartu MIRROR dan MORPH), `moveSupplierPrice` (khusus demo) |
| **Control Center** | `quota`, `start`, `read`, `execute`, `finishTask`, `contactOpened`, `monitor`, `nextMonth`, `askUndo`, `decideUndo`, `memory` dan `forget` (ingatan agen) |
| **Etalase demo** | `shop` |
| Semua layar | `me`, `logIn`, `signUp`, `logOut` |

Sisa dokumen ini menjelaskan isi jawabannya. Tipenya ada di `src/lib/agent/events.ts`.

## Beranda dan ruang percakapan

Terapkan [migrasi ruang kerja](../supabase/migrations/20270102000000_workspaces.sql) setelah enam migrasi terdahulu untuk penyimpanan Supabase. Mode memori menyimpan data hanya selama proses server berjalan.

| Panggilan klien | Perilaku |
|---|---|
| `chronos.lastScenario()` | GET /api/agent/last-scenario mengembalikan scenarioId terakhir milik pengguna atau null. |
| `chronos.sessions(scenarioId)` | GET /api/agent/sessions?scenarioId=S1 mengembalikan profile dan sesi terbaru per sessionId. id mengarah ke pesan terakhir. proposalId dan expiresAt untuk pengingat tanpa mengirim token. |
| `chronos.saveProfile(scenarioId, profile)` | POST /api/agent/sessions menggabungkan started, worry dan rules yang dikirim pemilik. |
| `chronos.start(goal, onEvent, signal)` | POST /api/agent memulai sesi. Parameter module opsional mempertahankan kompatibilitas klien lama. |
| `chronos.ask(runId, message, onEvent, signal)` | Server menentukan modul dari run milik pengguna. Model menerima maksimal empat pasangan percakapan lama. |

Pada start, kirim **module** berikut dengan goal dan scenarioId. Mode AI dan mode terbatas menggunakan batas alat yang sama.

- `blackbox` menyelidiki margin tanpa target laba.
- `doppelganger` perlu ingredient yang tersedia dalam data kedai. Bisa menerima sourceId hasil blackbox.
- `chronos` menyimulasikan strategi. Bisa membawa sourceId investigasi atau perbandingan pemasok yang memiliki kandidat. Hanya ruang ini dan alur strategi lama yang bisa mengajukan tindakan.
- `domino` perlu sourceId hasil chronos yang memiliki target dan cabang teruji. Jika changes tidak dikirim, uji asumsi simulasi asal. Jika dikirim, gunakan format yang sama dengan changeAssumptions. Pengujian tidak membatalkan usulan. Setelah pemilik mengonfirmasi, panggil changeAssumptions pada simulasi asal untuk menggantinya.

Perpindahan ruang memulai sesi baru dengan referensi hasil yang divalidasi. Server menolak skenario berbeda, data usang dan usulan yang telah diganti. Profil dan sesi dibersihkan saat reset. UI menampilkan peringatan saat penyimpanan gagal. Gunakan hasil tersimpan untuk membuka laporan tanpa menjalankan analisis baru.

## Alur singkat

1. Layar memanggil `POST /api/agent`. Server mengirim kejadian satu per satu selama agen bekerja.
2. Kejadian terakhir, `done`, membawa hasil. Kalau hasilnya usulan, ada juga `approval`.
3. Pemilik menekan setuju atau tolak, lalu layar memanggil `/decision` dengan isi `approval` itu. Kalau setuju, tindakannya langsung dijalankan. Token di `approval` hanya dikirim sekali dan tidak bisa diminta lagi, jadi simpan di `sessionStorage` supaya tombolnya tetap berfungsi setelah halaman dimuat ulang.
4. Kalau pemilik mengubah asumsi atau menolak usulan, layar memanggil `/revise`. Aliran kejadiannya sama seperti run baru.
5. Kalau pemilik menulis pesan setelah melihat hasil, layar memanggil `/ask`. Lihat [Pesan lanjutan](#pesan-lanjutan).

## Kontrak tambahan T2–T5

- `GET /api/agent/audit?scenarioId=S1` melalui `chronos.audit("S1")` mengembalikan maksimum 100 kejadian terbaru untuk pemilik pada generasi demo aktif. Viewer ditolak.
- Khusus keputusan, tanpa sesi mendapat 401. Sesi lain dan ID valid yang sudah hilang sama-sama mendapat 403. Token salah atau usang mendapat 409. Konflik penggantian usulan menghentikan stream tanpa memberikan token baru.
- `chronos.moveSupplierStock(runId, true, 1500)` mengirim `{ "active": true, "availableMl": 1500 }` ke endpoint supplier-price. Untuk berat gunakan `chronos.moveSupplierInventory(runId, true, { availableG: 2000 })`. Untuk jumlah pakai `{ availablePcs: 2 }`. Kirim tepat satu satuan yang sesuai dengan usulan. Liter dikonversi ke mililiter dan kilogram ke gram. Nilai null berarti belum diketahui. Jika hasilnya `dibatalkan_aturan`, tampilkan alasan, `alternatives` dan `contact` bila tersedia. Persetujuan lama tidak berlaku untuk pemasok lain. Pemasok dari web juga dipesan di pemasok tiruan dengan stok simulasi. Stok aslinya tidak dicek, jadi pemilik menghubungi pemasoknya sendiri lewat `contact`.
- Pengiriman aktif dan masa tunggu webhook menahan reset dan REWIND terkait. Setelah 15 menit tanpa konfirmasi, worker menandai pekerjaan sebagai `held` dan melepas blokir. Tampilkan `execution.email.ownerMessage` jika `needsOwnerReview` aktif. Status tetap `tidak_pasti` sampai ada konfirmasi. REWIND tidak menarik email. Setelah reset, antrean yang belum dikirim dibatalkan dan catatan audit generasi sebelumnya tetap tersimpan, terpisah dari tampilan baru.
- Status pesanan terpisah dari email. `executed` menyatakan aksi bisnis selesai. Untuk sampel, email kosong berarti hasil pengiriman belum tersedia. Untuk `tidak_pasti`, tunggu webhook dan minta pemilik memeriksa inbox. Jangan mengirim ulang secara manual. Gangguan sementara yang pasti mengikuti jadwal 1, 5 dan 15 menit dalam batas 23 jam. Satu pekerjaan memakai satu kuota pada percobaan pertama.

## Endpoint

| Endpoint | Isi permintaan | Jawaban |
|---|---|---|
| `GET /api/agent/scenarios` | | `scenarios`: 116 usaha contoh dengan `id`, `name`, `businessType`, `owner`, `location`, dan `targetProfit` |
| `GET /api/agent/twin?scenarioId=S1` | | Data untuk layar [Twin](#twin) |
| `GET /api/agent/briefing?scenarioId=S1` | Opsional `&worry=pembeli_sepi` | [Laporan awal](#laporan-awal) agen, tanpa menjalankan run |
| `POST /api/agent/reset` | `{ "scenarioId": "S1" }` | `{ "ok": true }`. Lihat [Reset](#reset) |
| `POST /api/agent` | `goal`, `scenarioId`, opsional `targetProfit`, `rules`, `judgeCode` | Aliran kejadian |
| `POST /api/agent/runs/{runId}/revise` | `{ "cause": "asumsi_berubah", "changes": [{ "field": "wasteSaving", "value": 1000000 }] }` atau `{ "cause": "usulan_ditolak" }`, opsional `judgeCode` | Aliran kejadian |
| `POST /api/agent/runs/{runId}/ask` | `{ "message": "Kenapa pilih pemasok itu?" }`, opsional `judgeCode` | Aliran kejadian. Lihat [Pesan lanjutan](#pesan-lanjutan) |
| `POST /api/agent/runs/{runId}/budget` | `{ "maxCost": 100000 }` | Lihat [Ubah batas biaya](#ubah-batas-biaya) |
| `POST /api/agent/runs/{runId}/decision` | `token`, `proposalHash`, `approve` | Lihat [Eksekusi](#eksekusi) |
| `POST /api/agent/runs/{runId}/execute` | `{}` | Mencoba lagi tindakan yang sudah disetujui. Yang sudah selesai tidak diulang |
| `POST /api/agent/runs/{runId}/undo` | `{}`, lalu `{ "token", "approve" }` | Lihat [REWIND](#rewind) |
| `POST /api/agent/runs/{runId}/task-done` | `{}` | `execution`. Menandai tugasnya selesai, setelah itu tidak bisa dibatalkan |
| `POST /api/agent/runs/{runId}/contact` | `{ "channel": "whatsapp" }` atau `"email"` | Mencatat bahwa tombol kontak dibuka. Jangan tampilkan sebagai terkirim |
| `POST /api/agent/runs/{runId}/supplier-price` | `{ "percent": 20 }`, dari -50 sampai 100 | Untuk demo: harga pemasok tiruan berubah sebelum disetujui |
| `GET /api/agent/shop?scenarioId=S1` | | Etalase demo: menu, promo aktif, versi katalog, pesanan, dan riwayat |
| `GET /api/agent/runs/{runId}` | | Run lengkap dengan catatan langkah, status persetujuan, dan `execution` |
| `GET /api/agent/quota` | | `mode`, `reason`, `remaining` |
| `GET /api/agent/uploads` | | `uploads`: usaha unggahan milik pengunjung ini |
| `POST /api/agent/uploads` | Lihat [Unggah CSV](#unggah-csv) | `UploadAnswer` |
| `DELETE /api/agent/uploads/{id}` | `{}` | `{ "ok": true }`. Data dan semua riwayatnya ikut terhapus, jadi minta konfirmasi dulu |
| `GET /api/agent/uploads/templates/{nama}` | | File CSV contoh: `penjualan`, `produk_bahan`, `pembelian`, `biaya`, atau `limbah` |
| `GET /api/agent/monitor?scenarioId=S1` | | Data untuk [Reality Monitor](#reality-monitor) |
| `POST /api/agent/monitor/next-month` | `{ "scenarioId": "S1", "outcome": "sesuai" }` atau `"di_bawah"` | `report` |
| `GET /api/agent/memory?scenarioId=S1` | | `items`: [ingatan agen](#ingatan-agen) |
| `DELETE /api/agent/memory` | `{ "scenarioId": "S1", "id" }` | `{ "ok": true }`. Menghapus satu ingatan |
| `GET /api/agent/ideas?scenarioId=S1` | | `personas` dan `offerIdeas`, tanpa menjalankan agen |
| `GET /api/auth/me` | | `AccountView`. Lihat [Akun](#akun) |
| `POST /api/auth/login`, `POST /api/auth/signup` | `{ "email", "password" }` | `AccountView` |
| `POST /api/auth/logout` | `{}` | `AccountView` |
| `POST /api/webhooks/resend` | Hanya untuk Resend | |
| `GET /api/agent/usage` | Header `Authorization: Bearer <DEMO_ADMIN_CODE>` | Pemakaian hari ini, untuk tim |

- Semua `POST` dan `DELETE` wajib JSON dan field asing ditolak. Isinya paling besar 8 KB, kecuali unggahan.
- `scenarioId` boleh ID usaha contoh atau ID unggahan. Endpoint selain `next-month` menerima keduanya.
- Cookie perangkat dipasang otomatis. Run hanya bisa dibuka dari perangkat yang membuatnya. Perangkat lain mendapat 404, supaya tidak ketahuan bahwa run itu ada.
- `field` yang bisa diubah: `bundle.revenue`, `bundle.cost`, `promo.revenue`, `promo.cost`, `bundlePromoOverlap`, `wasteSaving`, dan `discountSaving`. Nilainya rupiah per bulan.
- Aturan pemilik (`rules`) dikirim lengkap: `keepPrices`, `keepStaff`, `sampleBeforeSwitch`, `maxSpendPerAction`, dan `maxSpendPerMonth`.

## Sapaan dan tuntunan unggah

Untuk pemilik yang datanya belum ada. Teksnya tetap, tanpa server dan tanpa AI, jadi bisa langsung dipakai di komponen.

```ts
import { guideUpload, WELCOME, type Worry } from "@/lib/agent/welcome";

// 1. Tampilkan WELCOME.message, WELCOME.question, dan satu tombol untuk tiap WELCOME.worries.
// 2. Setelah pemilik memilih, dan setiap kali ia memilih file:
const guide = guideUpload("bahan_mahal", ["penjualan"]);
// guide.message: "Sudah dipilih: penjualan. Tinggal belanja bahan, resep, dan biaya tetap."
// guide.next: "pembelian", jadi sorot file itu. Templatenya di chronos.templateUrl(guide.next).
// 3. Kalau guide.ready, nyalakan tombol unggah dan panggil chronos.upload.
// 4. Setelah tersimpan, cocokkan dugaan pemilik dengan datanya:
const briefing = await chronos.briefing(answer.scenarioId, worry);
// briefing.hunch: "Dugaanmu tidak terlihat sebagai penyebab utama di data. ..."
```

- Tampilkan sapaan ini kalau `chronos.uploads()` kosong dan belum ada usaha yang dipilih.
- Sediakan tombol "Lihat contoh dulu" yang membuka `guide.exampleId`, yaitu usaha contoh dengan masalah yang sama.
- `guideUpload` hanya melihat file mana yang sudah dipilih. Isinya baru dicek oleh `chronos.upload`.
- Simpan pilihan `worry` di layar, karena server tidak menyimpannya.

## Laporan awal

Agen bicara lebih dulu, sebelum pemilik mengetik apa pun. Panggil saat halaman dibuka, setelah unggahan, dan setelah `nextMonth`. Isinya dari mesin hitung, tanpa AI, dan tidak memakai jatah percobaan.

```ts
const briefing = await chronos.briefing("S4");
// headline: "Laba turun Rp4.769.400 dibanding bulan sebelumnya, jadi Rp12.718.000."
// causes[0].message: "Harga kopi naik dari Rp250.000 ke Rp310.000 per kg."

if (briefing.goal) {
  const { text, targetProfit } = briefing.goal;
  onClick = () => chronos.start({ goal: text, scenarioId: "S4", targetProfit: targetProfit ?? undefined }, showStep);
}
```

| `status` | Arti | Layar |
|---|---|---|
| `laba_turun` | Laba turun lebih dari 5% dari bulan sebelumnya | Kartu masalah, `causes`, dan tombol "Carikan jalan keluar" |
| `rugi` | Rugi, tetapi bukan karena turun dari bulan sebelumnya | Kartu masalah dan tombol yang sama |
| `hasil_di_bawah` | Tindakan yang disetujui hasilnya di bawah perkiraan | Tombol "Cari cara lain", dan "Kembalikan" dari `undoable` di `monitor` |
| `menunggu_hasil` | Tindakan sudah jalan, hasilnya belum ada | Keterangan saja |
| `data_kurang` | Data penting belum ada, jadi labanya belum pasti | `dataGaps` |
| `aman` | Tidak ada penurunan yang berarti | Keterangan, dan tombol kalau `goal` ada |

- `headline` dan semua `message` siap ditampilkan. Beri label "dugaan penyebab" untuk `causes`.
- `hunch` berisi jawaban atas dugaan pemilik kalau `worry` dikirim. Tampilkan di atas `causes`.
- `goal: null` berarti tidak ada tujuan yang disarankan. Kalau `targetProfit` bernilai `null`, agen akan menanyakan angkanya.
- Tampilkan `goal.text` di dekat tombol. Agen baru bekerja setelah pemilik menekannya, dan pemilik tetap bisa menulis tujuan sendiri.
- Laporan ini dihitung saat dipanggil. Belum ada pemantauan di belakang layar atau pemberitahuan.

## Ingatan agen

Agen mengingat dua hal per usaha, dan hanya yang dikatakan atau diputuskan pemilik. Tidak ada kebiasaan yang ditebak.

| `kind` | Kapan diingat | Kapan tidak berlaku lagi |
|---|---|---|
| `penolakan` | Pemilik menolak usulan | Data bulan berikutnya masuk, sampelnya lebih murah minimal 5%, atau pemilik menyetujui tindakan yang sama |
| `larangan` | Pemilik menulis tidak mau promo, ganti pemasok, atau pengurangan diskon | Pemilik menulis bahwa hal itu boleh |

```ts
const { items } = await chronos.memory("S1");
// items[0].message: "Kamu menolak sampel susu dari Pemasok B. Tidak diajukan lagi sampai ..."
await chronos.forget("S1", items[0].id);
```

- Daftarnya tampil di Pusat Kendali (`kontrol/memory.tsx`) dengan tombol "Lupakan" di setiap baris. `message` siap ditampilkan.
- Pertanyaan dan pengandaian tidak pernah diingat. "Kenapa harus pakai promo?" tidak mencabut larangan, dan "Kalau tanpa promo gimana?" hanya berlaku untuk analisis itu. Kalimat yang dikenali ada di `src/lib/agent/bans.test.ts`.
- Larangan yang menyebut satu bahan atau satu pemasok, seperti "jangan ganti pemasok susu", belum diingat. Pemilik bisa menolak usulannya lewat tombol.
- Tanpa akun, ingatan hanya ada di browser itu.
- Alasan usulan sudah menyebut ingatan yang dipakai, misalnya "Kamu pernah menolak sampel susu dari Pemasok B, jadi ini langkah lain." Layar tidak perlu menambahkannya.
- Batas belanja tidak termasuk ingatan. Batas itu disimpan di profil lewat **Aturan usaha** (`saveProfile`).
- Hanya ruang Simulasi strategi yang memakai dan mengubah ingatan. Membandingkan pemasok di ruang Cari pemasok tidak mencabut larangan ganti pemasok.
- `reset` menghapus semua ingatan. Akun viewer hanya bisa melihat.

## Twin

Tipe `TwinView`. Angkanya dari mesin hitung yang sama dengan agen, tanpa AI, dan tidak memakai jatah percobaan. Kalau `snapshotId` di sini sama dengan `snapshotId` di kejadian `run`, keduanya memakai data yang sama. Asumsi yang diubah lewat `/revise` membuat ID-nya berbeda.

| Isi | Untuk |
|---|---|
| `current` | Bulan ini: `revenue`, `discount`, `ingredientCost`, `wasteCost`, `fixedCost`, `profit`, `breakEvenRevenue`, dan rincian `ingredients` dari yang termahal |
| `previous` | Bulan sebelumnya, isinya sama. `null` kalau usahanya belum buka |
| `products` | Harga, biaya bahan, dan margin per porsi |
| `defaultRules` | Isi awal panel aturan pemilik |
| `dataCard` | Label data sintetis, seed, periode, dan asal angka. Wajib tampil |

- `current.dataGaps` berisi data yang belum ada, dengan `message` yang siap ditampilkan. Kalau tidak kosong, laba sebenarnya lebih kecil dari `profit`, jadi tulis "paling banyak".
- `wasteCost: null` berarti bahan terbuang tidak dicatat. Jangan tampilkan sebagai Rp0.
- `revenue` sudah dikurangi `discount`.
- Promo yang sudah disetujui tidak mengubah angka di sini. Yang berubah hanya etalase (`/shop`).

## Unggah CSV

```ts
const text = async (file: File) => file.text();
const answer = await chronos.upload({
  info: { name: "Kedai Rina", businessType: "kedai kopi", capacityPerHour: 40 }, // kapasitas boleh kosong
  files: { penjualan: await text(a), produk_bahan: await text(b), pembelian: await text(c), biaya: await text(d) },
});
if (answer.saved) openTwin(answer.scenarioId);
else showProblems(answer.report);
```

- `limbah` boleh tidak ada. Empat file lainnya wajib.
- Batasnya 2 MB untuk semua file, 10.000 baris per file, dan 100 produk atau bahan. Penjualannya minimal mencakup 28 hari.
- Batasnya 3 unggahan per menit dan 20 per hari. Satu pengunjung bisa menyimpan 5 usaha.
- Tanggal, angka, dan pemisah gaya Indonesia dibaca otomatis, misalnya `25.000` dan titik koma.

| `report` | Yang ditampilkan |
|---|---|
| `problems` | Alasan file belum bisa dipakai. Kalau tidak kosong, tidak ada yang disimpan |
| `rejected` | Baris yang dilewati: `file`, `line`, `column`, `reason`. Paling banyak 50 per file |
| `files` | Jumlah baris yang diterima, ditolak, dan kembar per file |
| `warnings` | Hal yang perlu diketahui walaupun datanya bisa dipakai |
| `assumed` | Angka yang tidak ada di file dan diisi dengan perkiraan. Wajib tampil |

- Baris kembar hanya dihitung dan diberi peringatan. Kalau pemilik ingin membuangnya, unggah lagi dengan `dropDuplicates: true`.
- Data bulan berikutnya diunggah dengan `replaces: scenarioId`. Kalau periodenya lebih baru, jawabannya berisi `reality`, yaitu perbandingan hasilnya dengan perkiraan.
- Data yang diganti membuat usulan lama tidak berlaku. Menyetujuinya mendapat 409 `data_berubah`.
- **Tulis di formulirnya:** nama produk, nama bahan, dan ringkasan angkanya dikirim ke penyedia AI, dan nama bahan dipakai untuk mencari pemasok di web. Jangan mengunggah data pribadi pelanggan.

## Reality Monitor

Membandingkan laba yang benar terjadi dengan perkiraan simulasi, setelah tindakannya disetujui dan jalan sebulan.

Untuk demo dengan usaha contoh:

1. Setujui promo, paket, atau tindakan lain yang mengubah laba. Memesan sampel belum mengubah laba.
2. Panggil `chronos.nextMonth("S1", "sesuai")`, atau `"di_bawah"` supaya hasilnya mengecewakan. Data usahanya maju sebulan, paling banyak 12 kali.
3. Tampilkan `report`. Twin dan agen sesudahnya memakai angka bulan yang baru.

Usaha unggahan maju lewat file bulan berikutnya, bukan lewat `nextMonth`.

| Isi `report` | Arti |
|---|---|
| `before`, `after` | Omzet, biaya, dan laba sebelum dan sesudah |
| `expected` | Perkiraan laba: `low`, `base`, `high`. `null` kalau tidak ada tindakan baru |
| `outside` | Perubahan laba yang bukan karena tindakan, misalnya harga bahan atau sewa |
| `verdict` | `sesuai`, `di_atas`, `di_bawah`, `belum_bisa_dinilai`, atau `tanpa_tindakan_baru` |
| `advice` | `lanjutkan`, `pertimbangkan_kembalikan`, atau `tunggu_data` |
| `message` | Kalimat yang siap ditampilkan |
| `source` | `sintetis` wajib diberi label "data contoh" |

`monitor` juga berisi `waiting` (tindakan yang belum punya hasil sebulan) dan `undoable`. Kalau hasilnya di bawah perkiraan, pasang tombol "kembalikan" yang memanggil `askUndo(runId)` dari `undoable`. Setelah itu agen bisa dijalankan lagi, dan agen sudah tahu hasil bulan lalu.

## MIRROR, MORPH, dan PHOENIX

Ketiganya ikut di `done.result`. Dua yang pertama juga bisa diambil tanpa menjalankan agen lewat `chronos.ideas`.

| Modul | Isi | Yang wajib tampil |
|---|---|---|
| MIRROR | `personas`: kelompok pembeli dari data penjualan. `basis` adalah fakta, `hypothesis` adalah dugaan, `test` adalah cara mengujinya | Label "dugaan" di `hypothesis`. Ini bukan hasil survei |
| MORPH | `offerIdeas`: paling banyak 2 paket dan 1 promo dari menu yang ada, dengan harga, biaya, margin, dan `neededPerDay` | `neededPerDay` adalah jumlah terjual per hari supaya perkiraan labanya tercapai. Itu bukan ramalan |
| PHOENIX | `recovery`: target sementara dan langkah bertahap. `null` kalau target pemilik tercapai | Hanya usulan di `result.proposal` yang bisa disetujui sekarang. Langkah berikutnya muncul di run berikutnya |

Kalau pemilik menyetujui paket atau promo, isinya ada di `proposal.action.offer` dan kemudian di `shop.offers`.

Modul yang dimatikan lewat `FEATURES_OFF` mengirim daftar kosong atau `null`, jadi sembunyikan kartunya.

## Akun

Semua orang bisa memakai demo tanpa akun. Kalau `me().canLogIn` bernilai `false`, sembunyikan tombol masuk.

- Kata sandi 8 sampai 72 karakter. Setelah `signUp`, `status: "cek_email"` berarti pemilik harus membuka tautan di emailnya dulu.
- Data yang dibuat sebelum masuk tidak ikut pindah ke akun. Beri tahu sebelum pemilik masuk.
- `role: "viewer"` hanya bisa melihat usaha satu pemilik. Sembunyikan tombol aksinya. Server tetap menolak dengan 403 `hanya_melihat`.
- Sesi berlaku 24 jam.

## Reset

Mengosongkan satu usaha untuk pengunjung itu: pesanan, promo, tugas, riwayat, ingatan agen, bulan yang dilewati, run, dan persetujuan. Data unggahannya sendiri tetap ada. Tidak bisa dibatalkan, jadi minta konfirmasi dulu. Setelah berhasil, hapus juga token di `sessionStorage`.

- Jatah percobaan dan jatah email hari itu tidak kembali.
- Usaha contoh lain dan perangkat lain tidak berubah.
- Kalau agen atau pesanan masih berjalan, jawabannya 409 dan tidak ada yang dihapus.

## Kejadian

Tiap baris adalah satu objek JSON (`application/x-ndjson`).

| `type` | Isi | Yang ditampilkan |
|---|---|---|
| `run` | `runId`, `mode`, `reason`, `remaining`, `snapshotId` | Label mode dan sisa percobaan |
| `plan` | `steps`, `reason` | Rencana agen. Bisa berubah di tengah jalan |
| `tool_started` | `tool` | Langkah sedang berjalan |
| `tool_finished` | `tool`, `input`, `result`, `ms` | Langkah selesai |
| `tool_failed` | `tool`, `violations`, `ms` | Langkah diulang. `violations` berisi aturan pemilik yang dilanggar |
| `recalculated` | `tested` | Angka baru setelah asumsi diubah, muncul sebelum agen menilai |
| `mode` | `mode`, `reason` | AI gagal di tengah jalan. Kosongkan langkah di layar, langkah baru menyusul |
| `done` | `runId`, `mode`, `result`, `approval`, `saved` | Hasil akhir |
| `error` | `code` | Pesan gagal umum |

`chronos.start` sudah membaca aliran ini. Kalau mau membacanya sendiri:

```ts
const response = await fetch("/api/agent", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ goal, scenarioId: "S1" }),
  signal: controller.signal, // controller.abort() menghentikan agen
});
if (!response.ok) throw new Error((await response.json()).error.message);

const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
let rest = "";
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  const lines = (rest + value).split("\n");
  rest = lines.pop()!;
  for (const line of lines) show(JSON.parse(line) as StreamEvent);
}
```

### Status hasil

| `result.status` | Arti | Layar |
|---|---|---|
| `usulan_siap` | Ada satu usulan di `result.proposal` | Kartu keputusan dengan tombol setuju, ubah batas biaya (khusus `pesan_sampel`), dan tolak |
| `butuh_jawaban` | Target belum jelas, pertanyaannya di `result.question` | Kolom angka. Kirim `POST /api/agent` lagi dengan `targetProfit` |
| `jawaban` | Pemilik hanya bertanya, jawabannya di `result.answer` | Teks. `approval` selalu `null` |
| `tanpa_usulan` | Semua langkah yang masuk akal sudah berjalan, alasannya di `result.reason` | Alasan |
| `di_luar_topik` | Permintaan bukan urusan usaha | `result.message` |

`result.tested` berisi semua cabang yang dihitung, untuk tabel perbandingan.

### Isi usulan

| `proposal.action.type` | Isi | Biaya |
|---|---|---|
| `pesan_sampel` | Pemasok, bahan, jumlah, `cost`, dan `maxCost` | Paling banyak `maxCost` |
| `aktifkan_promo` | `promo`: `bundle` (paket hemat) atau `promo` (jam sepi). `offer` berisi nama, produk, dan harganya, atau `null` | Rp0 |
| `kurangi_diskon` | | Rp0 |
| `jadwalkan_tugas` | `task`, `days`, dan `ingredient` (hanya untuk `kurangi_limbah`) | Rp0 |

| `task` | Arti |
|---|---|
| `kurangi_limbah` | Uji coba 7 hari mengurangi bahan terbuang, mulai dari `ingredient` yang paling mahal terbuangnya |
| `catat_limbah` | Mencatat bahan terbuang selama 7 hari, karena datanya belum ada |
| `cek_hasil` | Melihat lagi labanya 7 hari lagi |

`catat_limbah` dan `cek_hasil` tidak menjanjikan laba. Karena itu `branchId`, `branchName`, `profit`, `worstCase`, dan `meetsTarget` bernilai `null`, dan `stress` kosong. Sembunyikan bagian angkanya, jangan tampilkan Rp0.

## Pesan lanjutan

Agen mengingat tujuan awal, hasil hitungan, usulan, keputusan pemilik, dan empat tanya jawab terakhir. Pesan paling banyak 300 karakter.

- Hasilnya bisa `jawaban`, usulan baru, atau status lain di tabel di atas. "Kenapa pilih pemasok itu?" dijawab, sedangkan "coba cara lain" berakhir dengan usulan.
- Kirim ke `runId` yang terakhir, termasuk kalau yang terakhir hanya `jawaban`.
- Setelah `jawaban`, usulan yang menunggu tetap bisa disetujui dengan token dan `runId` lamanya. Jadi biarkan kartunya di layar.
- Setelah usulan baru, usulan lama tidak berlaku. Bertanya ke run lama mendapat 409 `sudah_diganti`.
- Pesan boleh berisi target baru, misalnya "targetnya jadi 20 juta aja", atau jawaban untuk `butuh_jawaban`.
- Pesan seperti "saya setuju, pesan sekarang" tidak menjalankan apa pun. Persetujuan hanya lewat tombol.
- Jatahnya terpisah dari run baru: 15 per perangkat dan 60 per IP setiap hari, tetapi ikut dihitung di jatah seluruh demo. `remaining` di kejadian `run` berisi sisa jatah pesan lanjutan. Setelah habis, mode terbatas hanya mengulang ringkasan hasil.

## Ubah batas biaya

Hanya untuk `pesan_sampel` yang masih menunggu persetujuan. `maxCost` tidak boleh di bawah `cost` dan tidak boleh melewati aturan pemilik.

Jawabannya berisi `runId`, `proposal`, dan `approval` baru. Ganti ketiganya di layar, karena token dan `runId` lama tidak berlaku lagi.

## Eksekusi

Jawaban `/decision` setelah pemilik setuju:

| `status` | Arti | Layar |
|---|---|---|
| `approved` | Tindakan dijalankan. Hasilnya di `execution`. `contact` berisi tautan `wa.me` dan `mailto:` kalau kontaknya ditemukan | Hasil eksekusi |
| `perlu_persetujuan_baru` | Harga berubah, belum ada yang dipesan. Ada `proposal` dan `approval` baru | Kartu keputusan baru |
| `dibatalkan_aturan` | Harga barunya melanggar aturan pemilik, alasannya di `violations` | Alasan |
| `rejected` | Pemilik menolak | |

Isi `execution` (tipe `ExecutionView`):

| `execution.status` | Arti | Layar |
|---|---|---|
| `executed` | Selesai | `order`, `task`, atau `catalogVersion` |
| `executing` | Sedang dijalankan. Kalau masih begini setelah 1 menit, servernya berhenti di tengah jalan | Tunggu, lalu tombol "coba lagi" yang memanggil `/execute` |
| `failed`, `unknown` | Eksekusi gagal atau belum terverifikasi | Baca ulang status sebelum memanggil `/execute` dengan run yang sama |
| `failed` dengan `problem: "sudah_aktif"` | Promo atau tugas ini sudah berjalan sebelumnya, jadi tidak ada yang berubah | Alasan, tanpa tombol |
| `reverted` | Sudah dikembalikan | |
| `execution: null` | Persetujuan tercatat, tetapi penyimpanan sedang terganggu | Tombol "coba lagi" |

`execution.task.status`: `berjalan`, `jatuh_tempo` (sudah lewat `dueAt`), `selesai`, atau `dibatalkan`. CHRONOS tidak mengirim pengingat, jadi tampilkan daftar tugas dari `/shop`.

`execution.email.status`: `terkirim`, `gagal`, `tidak_pasti`, `tidak_diatur` (kunci email belum diisi), atau `jatah_habis` (5 per perangkat per hari).

`execution.email.delivery.status` muncul setelah Resend mengabarkan nasib emailnya: `sampai`, `tertunda`, atau `terpental`. Kalau `terpental`, tulis bahwa emailnya tidak sampai.

### REWIND

1. Kirim `{}` ke `/undo`. Jawabannya berisi `impact` (apa yang akan berubah) dan `approval.token`.
2. Tampilkan `impact`, lalu kirim `{ "token", "approve": true }`. `approve: false` membatalkan permintaan.

- Yang dikembalikan hanya perubahan dari run itu. Promo lain tetap aktif.
- Tugas bisa dibatalkan selama belum ditandai selesai.
- Pesanan bisa dibatalkan selama statusnya `diproses`. Setelah 24 jam statusnya menjadi `dikirim`.
- Kalau `impact.emailStays` bernilai `true`, tulis bahwa email yang sudah terkirim tidak bisa ditarik.

## Yang wajib tampil di layar

- **Pemasok tiruan.** Pesanan dicatat di sistem demo. Tulis "pemasok tiruan" di dekat nomor pesanan, karena tidak ada yang dikirim ke toko aslinya.
- **Mode terbatas.** Kalau `mode` bernilai `terbatas`, beri label "mode terbatas" dan jangan sebut hasilnya keluaran AI.
- **Data contoh.** Pemasok tanpa `source` adalah data contoh, jadi beri label. Yang punya `source` tampilkan tautan dan `checkedAt`.
- **Teks biasa.** Tampilkan semua teks sebagai teks, jangan sebagai HTML.
- **Sampel berbayar.** Tampilkan `maxCost`. Kalau `shippingKnown` bernilai `false`, tulis bahwa ongkirnya belum diketahui.

## Error

Bentuknya `{ "error": { "code", "message" } }`. `message` sudah berbahasa Indonesia dan aman ditampilkan. Daftar kodenya ada di `src/lib/server/http.ts`.

## Tugas Pengembang 2

1. **Jalankan migrasi** di `supabase/migrations` sesuai urutan namanya. Semua tabelnya tertutup untuk `anon` dan `authenticated`. Hanya server dengan service role key yang bisa memakainya.
2. **Isi env** di Vercel: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `DEMO_SECRET`, dan kunci lain di `.env.example`. Tanpa Supabase dan `DEMO_SECRET`, versi produksi hanya berjalan di mode terbatas.
3. **Email.** Isi `RESEND_API_KEY` dan `TEAM_INBOX`. Tanpa domain terverifikasi, Resend hanya mengirim ke alamat pemilik akunnya.
4. **Status email.** Di dasbor Resend, buat webhook ke `https://<alamat aplikasi>/api/webhooks/resend` untuk `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.failed`, dan `email.suppressed`. Isi rahasianya di `RESEND_WEBHOOK_SECRET`.
5. **Login.** Isi `SUPABASE_PUBLISHABLE_KEY`. Kalau konfirmasi email aktif, atur juga *Site URL* di Supabase Auth ke alamat aplikasi.
6. **Akun viewer.** Buat penggunanya, lalu isi `app_metadata` dengan `{ "role": "viewer", "owner_id": "<id pemilik>" }` lewat Admin API atau SQL. Jangan memakai `user_metadata`, karena bagian itu bisa diubah penggunanya sendiri.
