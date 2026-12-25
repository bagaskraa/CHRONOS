# Rencana Implementasi 1: Data Sintetis dan Mesin Hitung

**Tujuan:** Generator data S1–S3 dan mesin hitung yang mengeluarkan angka persis seperti studi kasus PRD, tanpa LLM dan tanpa API key.

**Arsitektur:** Generator ber-seed menghasilkan `Dataset` bertipe. Mesin hitung berupa fungsi murni yang membaca `Dataset`: laba periode, penyebab perubahan laba, biaya sampai kedai, lalu simulasi cabang beserta uji gangguan. Agen nanti memanggil fungsi yang sama.

**Teknologi:** TypeScript, Zod 4, Vitest 5, Node ≥ 24, `tsx` untuk menjalankan skrip.

**Acuan:** [Desain agen](../AI-AGENT.md) bagian 6, [PRD](../PRD.md) §12 dan §15.

**Rencana berikutnya:** (2) loop agen dan alat, (3) pencarian pemasok, (4) ECHO dan proposal.

> Setelah rencana ini selesai, data ditambah menjadi 12 kedai kopi dan 11 jenis usaha lain, dan beberapa nama tipe dibuat umum (misalnya `capacityPerHour`). Kode adalah acuan terbaru. Angka S1–S3 tidak berubah. Daftarnya ada di [data/README.md](../../data/README.md).

## Aturan umum

- Uang selalu integer rupiah. Pembulatan hanya di biaya per bahan, dengan `Math.round`.
- Satuan dasar: `ml`, `g`, `pcs`. Konversi: 1 L = 1.000 ml, 1 kg = 1.000 g.
- Mesin hitung tidak mengakses jaringan, database, jam sistem, atau `Math.random`.
- Transaksi berstatus `batal` tidak dihitung.
- Satu periode adalah 30 hari dan dianggap satu bulan operasional.
- Data yang kosong dilaporkan di `dataGaps`, tidak pernah dianggap nol.
- Setiap task selesai setelah `npm test`, `npm run lint`, dan `npm run typecheck` lolos. Commit hanya atas permintaan.

## Fokus review

| Kondisi | Perilaku yang diharapkan | Task |
|---|---|---|
| Bahan ada di resep tetapi belum pernah dibeli | Masuk `dataGaps`, laba ditandai belum lengkap | 3 |
| Periode sebelumnya tanpa penjualan | Tidak ada pembagian nol, hasil menyatakan tidak bisa dibandingkan | 4 |
| Minimum order jauh di atas kebutuhan dan sisanya kedaluwarsa | Seluruh biaya pesanan dihitung, bukan hanya yang terpakai | 5 |
| Penghematan limbah melebihi limbah tercatat | Dibatasi sebesar limbah tercatat | 6 |
| Cabang berisi lever yang sama dua kali | Ditolak skema | 6 |

## Struktur berkas

| Berkas | Isi |
|---|---|
| `src/lib/domain/types.ts` | Tipe dan skema Zod bersama |
| `src/lib/data/scenarios.ts` | Parameter S1–S3 |
| `src/lib/data/generate.ts` | Generator ber-seed |
| `src/lib/data/csv.ts` | Ubah `Dataset` ke CSV |
| `scripts/generate-data.ts` | Tulis CSV dan data card ke `data/scenarios/<id>/` |
| `src/lib/engine/period-result.ts` | Laba periode, biaya per unit, titik impas |
| `src/lib/engine/investigate-margin.ts` | BLACKBOX |
| `src/lib/engine/landed-cost.ts` | Biaya sampai kedai |
| `src/lib/engine/simulate-branches.ts` | CHRONOS dan DOMINO |

`src/lib/engine/branch-profit.ts` sudah ada dan dipakai ulang di Task 6.

---

### Task 1: Tipe bersama

**Berkas:** buat `src/lib/domain/types.ts`, tes `src/lib/domain/types.test.ts`.

**Menghasilkan** (skema bernama `<nama>Schema`, semuanya `z.strictObject`):

```ts
type Unit = "L" | "ml" | "kg" | "g" | "pcs";
type Period = { start: string; end: string }; // YYYY-MM-DD, inclusive
type SaleRow = { date: string; hour: number; product: string; quantity: number; unitPrice: number; discount: number; status: "selesai" | "batal" };
type RecipeRow = { product: string; ingredient: string; amountPerPortion: number; unit: Unit };
type PurchaseRow = { date: string; ingredient: string; supplier: string; quantity: number; unit: Unit; unitPrice: number; shipping: number };
type CostRow = { period: string; kind: string; amount: number }; // period = YYYY-MM
type WasteRow = { date: string; ingredient: string; quantity: number; unit: Unit; reason: string };
type SupplierOffer = { id: string; name: string; ingredient: string; unit: Unit; unitPrice: number; minOrder: number | null; shipping: number | null; shelfLifeDays: number | null; meetsSpec: boolean };
type Range = { low: number; base: number; high: number };
type Assumptions = {
  bundle: { revenue: Range; cost: Range; extraCupsPerDay: number };
  promo: { revenue: Range; cost: Range; extraCupsPerDay: number; startHour: number; endHour: number };
  bundlePromoOverlap: number;
  wasteSaving: Range;
};
type Dataset = {
  scenarioId: string; label: "sintetis" | "unggahan";
  previous: Period; current: Period;
  sales: SaleRow[]; recipes: RecipeRow[]; purchases: PurchaseRow[]; costs: CostRow[];
  waste: WasteRow[] | null; // null = not recorded
  suppliers: SupplierOffer[]; assumptions: Assumptions;
  capacityCupsPerHour: number; openHour: number; closeHour: number; // closeHour exclusive
};
function toBase(quantity: number, unit: Unit): { quantity: number; unit: "ml" | "g" | "pcs" };
```

- [x] **Tes dulu:** `toBase(500, "L")` menghasilkan `{ quantity: 500_000, unit: "ml" }`. `toBase(2, "pcs")` tidak berubah. `saleRowSchema` menolak `unitPrice: 0.5`, `hour: 24`, `quantity: -1`, dan field asing. `rangeSchema` menolak `low > base`.
- [x] **Implementasi** sampai tes lolos.

### Task 2: Generator skenario

**Berkas:** buat `scenarios.ts`, `generate.ts`, `csv.ts`, `scripts/generate-data.ts`, tes `src/lib/data/generate.test.ts`. Tambah dev dependency `tsx` dan skrip `"data": "tsx scripts/generate-data.ts"`.

**Menghasilkan:**

```ts
type ScenarioId = "S1" | "S2" | "S3";
type Overrides = { milkPriceIncreasePct?: number; withdrawnSupplierId?: string; omitWaste?: boolean };
const GENERATOR_VERSION: string; // "1.0.0"
function generateDataset(id: ScenarioId, seed: number, overrides?: Overrides): Dataset;
function datasetToCsv(dataset: Dataset): Partial<Record<"penjualan" | "produk_bahan" | "pembelian" | "biaya" | "limbah", string>>; // no limbah when not recorded
```

**Waktu.** Data 90 hari, 25 Sep–23 Des 2026. `previous` = 25 Okt–23 Nov, `current` = 24 Nov–23 Des. Periode pertama memakai jumlah yang sama dengan `previous`.

**Menu, resep, dan harga bahan (semua skenario):**

| Produk | Harga | Resep |
|---|---:|---|
| Kopi Susu | 20.000 | susu 120 ml, kopi 14 g, gula 20 ml, cup 1 |
| Latte | 25.000 | susu 180 ml, kopi 18 g, cup 1 |
| Cappuccino | 25.000 | susu 150 ml, kopi 18 g, cup 1 |
| Americano | 18.000 | kopi 18 g, cup 1 |
| Matcha Latte | 28.000 | susu 160 ml, matcha 8 g, gula 10 ml, cup 1 |
| Roti Bakar | 15.000 | roti 1 pcs |

Kopi 250.000/kg, gula cair 40.000/L, matcha 600.000/kg, cup 1.000, roti 6.500.

**Jumlah terjual per periode** (urutan sesuai tabel menu):

| Skenario | Sebelumnya | Sekarang | Harga susu/L | Biaya tetap | Kapasitas/jam |
|---|---|---|---|---:|---:|
| S1 | 1520, 1010, 410, 690, 480, 550 | 1500, 1000, 400, 700, 500, 560 | 21.000 → 24.000 | 41.760.000 | 40 |
| S2 | 1430, 715, 286, 715, 286, 429 | 1300, 650, 260, 650, 260, 390 | 24.000 tetap | 36.900.000 | 40 |
| S3 | 2025, 1350, 540, 945, 675, 756 | 2250, 1500, 600, 1050, 750, 840 | 24.000 tetap | 60.000.000 | 24 |

- **Limbah per periode:** S1 dan S3: kopi 8 kg, roti 200 pcs, matcha 1,5 kg, gula 20 L (Rp5.000.000). S2: kopi 7 kg, roti 100 pcs, matcha 1 kg, gula 10 L (Rp3.400.000). Susu tidak dicatat sebagai limbah agar penghematan tidak terhitung dua kali. Porsi limbah menjadi 8–12% biaya bahan, di atas rentang 0–8% di PRD §12.1. Dengan batas 8%, limbah S1 hanya sekitar Rp3,3 juta, sehingga penghematan Rp3 juta di studi kasus berarti memangkas hampir seluruh limbah.
- **Biaya tetap S1:** gaji 26.000.000, sewa 10.000.000, listrik dan air 4.000.000, lainnya 1.760.000. S2 (urutan sama): 22.000.000, 9.000.000, 4.000.000, 1.900.000. S3: 38.000.000, 14.000.000, 6.000.000, 2.000.000. Nilainya sama setiap bulan.
- **Jam buka** 8–21. Bobot jam 8–20: 6, 9, 9, 8, 10, 4, 4, 4, 9, 11, 10, 9, 7. Akhir pekan berbobot 1,3 kali hari kerja, dengan variasi acak ±10% per hari.
- **Pembagian jumlah** ke hari dan jam memakai metode sisa terbesar, sehingga totalnya selalu persis. Pasangan hari dan jam diacak dengan seed, jadi seed hanya mengubah sebarannya. Tambahkan 1% transaksi `batal` di luar total.
- **Pemasok susu:** A 24.000, tanpa minimum. B 20.000, minimum 100 L. C 18.500, minimum 700 L. Ketiganya ongkir 0 untuk pesanan rutin, masa simpan 180 hari, dan memenuhi spesifikasi.
- **Asumsi (rendah/dasar/tinggi, juta rupiah):** paket omzet 4/7/9 dan biaya 3/3/3. Promo omzet 3/6/8 dan biaya 3/3/3, jam 13–16. Tumpang tindih 1. Penghematan limbah 1/3/4. Tambahan 10 cup per hari untuk paket dan promo.

**Data card** (`data-card.json`): nama skenario, seed, versi generator, rentang tanggal, satuan, asal setiap parameter (`asumsi`), batas keberlakuan, dan label `sintetis — bukan data bisnis nyata`.

- [x] **Tes dulu:** seed sama menghasilkan dataset identik. Seed berbeda mengubah `sales`, tetapi total per produk tetap. Total Kopi Susu `selesai` S1 periode sekarang = 1500. `omitWaste` menghasilkan `waste: null`. `milkPriceIncreasePct: 40` menjadikan harga susu periode sekarang 33.600. Header `penjualan.csv` persis `tanggal,jam,produk,jumlah,harga_satuan,diskon,status`.
- [x] **Implementasi** sampai tes lolos.
- [x] **Jalankan** `npm run data` dua kali. Berkas yang dihasilkan harus identik.

### Task 3: Laba periode

**Berkas:** buat `src/lib/engine/period-result.ts` dan tesnya.

**Menghasilkan:**

```ts
type IngredientCost = { ingredient: string; usage: number; unit: "ml" | "g" | "pcs"; cost: number };
type PeriodResult = {
  period: Period; units: number; revenue: number;
  ingredientCost: number; wasteCost: number | null; fixedCost: number; profit: number;
  ingredients: IngredientCost[]; dataGaps: string[];
};
function computePeriodResult(dataset: Dataset, period: Period): PeriodResult;
function averagePrice(dataset: Dataset, ingredient: string, period: Period): { value: number; quantity: number } | null;
function unitCosts(dataset: Dataset, period: Period): { product: string; price: number; cost: number; margin: number }[];
function breakEvenRevenue(result: PeriodResult): number | null; // null when contribution <= 0
```

- Harga bahan adalah rata-rata tertimbang pembelian di periode itu, termasuk ongkir. Jika tidak ada pembelian, pakai pembelian terakhir sebelumnya. Jika tidak pernah ada, masukkan ke `dataGaps`.
- Biaya tetap diambil dari `costs` pada bulan tempat periode berakhir.
- Jika `waste` null: `wasteCost` null, laba dihitung tanpa limbah, dan `limbah` masuk `dataGaps`. Laba ini batas atas, jadi pemanggil wajib menampilkan catatan datanya.
- Titik impas = ⌈(biaya tetap + limbah) × omzet ÷ (omzet − biaya bahan)⌉.

- [x] **Tes dulu**, S1 periode sekarang: omzet 100.000.000, susu 500.000 ml seharga 12.000.000, biaya bahan 38.240.000, limbah 5.000.000, laba **15.000.000**, titik impas 75.712.436, biaya Kopi Susu 8.180.
- [x] **Tes dulu**, lainnya: laba S1 sebelumnya 16.485.500, S2 sekarang 5.176.600, S3 sekarang 27.640.000. Transaksi `batal` tidak mengubah hasil. Bahan tanpa pembelian masuk `dataGaps`.
- [x] **Implementasi** sampai tes lolos.

### Task 4: BLACKBOX

**Berkas:** buat `src/lib/engine/investigate-margin.ts` dan tesnya.

**Menghasilkan:**

```ts
type CauseKind = "volume" | "bauran_menu" | "harga_jual" | "harga_bahan" | "limbah" | "biaya_tetap";
type Cause = { kind: CauseKind; ingredient?: string; effect: number }; // negative = lowers profit
type MarginInvestigation = {
  comparable: boolean; previousProfit: number; currentProfit: number; change: number;
  effects: Cause[]; topCauses: Cause[]; dataGaps: string[];
};
function investigateMargin(dataset: Dataset): MarginInvestigation;
```

**Algoritma.** Mulai dari kondisi periode sebelumnya, lalu ganti satu faktor per langkah ke nilai sekarang dengan urutan: volume (bauran lama), bauran menu, harga jual bersih, harga tiap bahan, limbah, biaya tetap. Efek tiap langkah adalah selisih laba sebelum dan sesudahnya, sehingga jumlahnya selalu sama dengan total perubahan. `topCauses` berisi maksimal 3 efek negatif terbesar.

- [x] **Tes dulu**, S1: perubahan −1.485.500. Penyebab pertama `harga_bahan` susu, −1.500.000. Efek bauran +14.500, efek volume 0.
- [x] **Tes dulu**, lainnya: S2 perubahan −4.547.660 dengan penyebab pertama `volume`, bukan bahan. Untuk S1–S3, jumlah `effects` sama dengan `change`. Periode sebelumnya tanpa penjualan menghasilkan `comparable: false` dan `topCauses` kosong. Limbah kosong menghasilkan `dataGaps` berisi `limbah` tanpa efek limbah.
- [x] **Implementasi** sampai tes lolos.

### Task 5: Biaya sampai kedai

**Berkas:** buat `src/lib/engine/landed-cost.ts` dan tesnya.

**Menghasilkan:**

```ts
type LandedCost = {
  orderQuantity: number; goodsCost: number; shipping: number | null;
  cashOut: number; leftover: number; leftoverUsable: boolean;
  monthlyCost: number; isLowerBound: boolean; unverified: ("ongkir" | "minimum_order" | "masa_simpan")[];
};
function landedCost(offer: SupplierOffer, monthlyNeed: number): LandedCost; // need in offer.unit
```

- `orderQuantity` = nilai terbesar antara kebutuhan dan minimum order.
- Sisa dianggap terpakai jika 30 hari + (sisa ÷ kebutuhan × 30) tidak melebihi masa simpan. Jika tidak terpakai atau masa simpan tidak diketahui, `monthlyCost` memakai seluruh `cashOut`.
- Field null masuk `unverified`. Ongkir null membuat `isLowerBound: true`. Minimum order 0 berarti memang tanpa minimum.

- [x] **Tes dulu**, kebutuhan 500 L: B menghasilkan 10.000.000. C menghasilkan `cashOut` 12.950.000, sisa 200, `monthlyCost` 9.250.000. C dengan masa simpan 30 hari menghasilkan `monthlyCost` 12.950.000. Ongkir null menghasilkan `isLowerBound: true` dan `unverified` berisi `ongkir`.
- [x] **Implementasi** sampai tes lolos.

### Task 6: Cabang dan uji gangguan

**Berkas:** buat `src/lib/engine/simulate-branches.ts` dan tesnya. Pakai `calculateBranchProfit` yang sudah ada.

**Menghasilkan:**

```ts
type Lever =
  | { type: "switch_supplier"; supplierId: string }
  | { type: "reduce_waste" } | { type: "bundle" } | { type: "promo" };
type BranchInput = { id: string; name: string; levers: Lever[] }; // 1–4 branches, unique lever types
type StressKind = "pemasok_mundur" | "harga_bahan_naik" | "permintaan_melonjak";
type StressResult = { kind: StressKind; profit: number; meetsTarget: boolean; servedShare: number };
type BranchResult = {
  id: string; name: string; revenueDelta: number; costDelta: number;
  profit: Range; meetsTarget: boolean; certain: boolean;
  assumptionsUsed: string[]; dataGaps: string[]; stress: StressResult[];
};
function simulateBranches(input: {
  dataset: Dataset; targetProfit: number; branches: BranchInput[]; assumptions?: Assumptions;
}): { baselineProfit: number; baselineStress: StressResult[]; branches: BranchResult[] };
```

- `assumptions` menggantikan bawaan dataset. Ini jalur untuk FR-16.
- Ganti pemasok: selisih `landedCost` terhadap biaya bahan sekarang. Pemasok dengan `meetsSpec: false` menghasilkan error.
- Paket bersama promo mengurangi omzet sebesar `bundlePromoOverlap`.
- Limbah tercatat membatasi penghematan maksimum. Jika limbah tidak tercatat, penghematannya 0 karena laba awal juga belum memuat biaya limbah. Semua cabang menjadi `certain: false` dengan `limbah` di `dataGaps`, sebab laba awalnya terlalu tinggi.
- `meetsTarget` memakai nilai dasar, atau nilai rendah jika `certain: false`.
- **Kapasitas:** tambahan cup dibagi rata ke jam berlakunya. Porsi terlayani = Σ min(tambahan, maks(0, kapasitas − cup rata-rata jam itu)) ÷ total tambahan. Omzet dan biaya paket atau promo dikali porsi ini. Jika keduanya aktif di jam yang sama, sisa kapasitas dibagi proporsional. Produk dianggap cup jika resepnya memakai bahan `cup`.
- **Gangguan:** pemasok mundur menghapus lever ganti pemasok. Harga bahan naik 40% berlaku untuk susu dengan harga pemasok yang dipakai cabang. Permintaan melonjak mengalikan cup rata-rata per jam dengan 1,5.

- [x] **Tes dulu**, S1 dengan target 25.000.000:

| Cabang | Lever | Laba dasar | Capai target |
|---|---|---:|---|
| A | pemasok B | 17.000.000 | tidak |
| B | paket | 19.000.000 | tidak |
| C | promo | 18.000.000 | tidak |
| D | semua | 26.000.000 | ya |

- [x] **Tes dulu**, asumsi dan gangguan S1: penghematan limbah dasar 1.000.000 membuat D = 24.000.000 dan tidak mencapai target. Gangguan D: pemasok mundur 24.000.000, harga bahan naik 22.000.000. Gangguan kondisi awal: harga bahan naik 10.200.000.
- [x] **Tes dulu**, batas: S1 `omitWaste` membuat D `certain: false`. Paket S3 saat permintaan melonjak punya `servedShare` 5/13, sedangkan S1 bernilai 1. Penghematan limbah 9.000.000 pada S1 dibatasi 5.000.000. Lima cabang, lever ganda, dan pemasok tak dikenal ditolak.
- [x] **Implementasi** sampai tes lolos.

### Task 7: Pemeriksaan akhir

- [x] Jalankan `npm test`, `npm run lint`, `npm run typecheck`, dan `npm run build`. Semua harus lolos.
- [x] Buka `data/scenarios/S1/penjualan.csv`, jumlahkan omzet dengan alat di luar kode ini, dan pastikan hasilnya Rp100.000.000 untuk 24 Nov–23 Des.
- [x] Tambahkan `npm run data` dan folder baru ke README.
