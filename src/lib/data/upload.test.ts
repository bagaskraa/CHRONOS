import { describe, expect, it } from "vitest";
import { ALL_SCENARIOS } from "@/lib/data/all-scenarios";
import { datasetToCsv } from "@/lib/data/csv";
import { DATA_SEED } from "@/lib/data/data-card";
import { generateDataset } from "@/lib/data/generate";
import { parseCsv } from "@/lib/data/parse-csv";
import { CSV_NAMES, MAX_ROWS, readUpload, templateOf, type UploadFiles } from "@/lib/data/upload";
import { datasetSchema } from "@/lib/domain/types";
import { computePeriodResult } from "@/lib/engine/period-result";
import { investigateMargin } from "@/lib/engine/investigate-margin";
import { simulateBranches } from "@/lib/engine/simulate-branches";

const INFO = { name: "Kedai Saya", businessType: "kedai kopi" };
const today = "2027-03-01";
const S1 = datasetToCsv(generateDataset("S1", DATA_SEED)) as Required<UploadFiles>;
const read = (files: UploadFiles, info: object = {}, options: object = {}) => readUpload(files, { ...INFO, ...info }, { today, ...options });

const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(from) + i * 86_400_000).toISOString().slice(0, 10));
const SALES = "tanggal,jam,produk,jumlah,harga_satuan,diskon,status";
/** Two months of a tiny shop: ten cups a day. */
const small = (changes: Partial<UploadFiles> = {}): UploadFiles => ({
  penjualan: [SALES, ...days("2026-11-01", 61).map((d) => `${d},9,Kopi Susu,10,25000,0,selesai`)].join("\n"),
  produk_bahan: "produk,bahan,jumlah_per_porsi,satuan\nKopi Susu,susu,100,ml",
  pembelian: "tanggal,bahan,pemasok,jumlah,satuan,harga_satuan,ongkir\n2026-11-01,susu,Toko A,30,L,20000,0\n2026-12-01,susu,Toko A,31,L,22000,0",
  biaya: "periode,jenis_biaya,nilai\n2026-11,sewa,2000000\n2026-12,sewa,2000000",
  limbah: "tanggal,bahan,jumlah,satuan,alasan\n2026-12-05,susu,2,L,basi",
  ...changes,
});
const addSale = (row: string) => small({ penjualan: `${small().penjualan}\n${row}` });

describe("reading CSV text", () => {
  it("handles quotes, line ends, empty lines, and the mark Excel puts in front", () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, ""y""",2\r\n\r\n3,"4\n5"')).toEqual({
      separator: ",", lines: [{ line: 1, cells: ["a", "b"] }, { line: 2, cells: ['x, "y"', "2"] }, { line: 4, cells: ["3", "4\n5"] }],
    });
  });
  it("sees the semicolons of an Indonesian Excel", () => expect(parseCsv("a;b\n1,5;2")).toMatchObject({ separator: ";", lines: [{}, { cells: ["1,5", "2"] }] }));
  it("refuses a quote that never closes", () => expect(parseCsv('a,b\n"1,2')).toBeNull());
  it("reads an empty text", () => expect(parseCsv("")?.lines).toEqual([]));
});

describe("uploading the example files", () => {
  // The files of the examples are the best test there is: the numbers are known.
  it.each(Object.keys(ALL_SCENARIOS).filter((id) => ALL_SCENARIOS[id].unitsBefore !== null))("%s gives the same profit and the same causes", (id) => {
    const original = generateDataset(id, DATA_SEED);
    const { dataset, report } = read(datasetToCsv(original));
    expect(report.problems).toEqual([]);
    expect(report.files.every((f) => f.rejected === 0)).toBe(true);
    expect(computePeriodResult(dataset!, dataset!.current)).toEqual(computePeriodResult(original, original.current));
    expect(investigateMargin(dataset!)).toEqual(investigateMargin(original));
    expect(datasetSchema.safeParse(dataset).success).toBe(true);
  });

  it("works for a shop that has just opened", () => {
    const original = generateDataset("baju-baru-buka", DATA_SEED);
    const { dataset, report } = read(datasetToCsv(original));
    expect(report.warnings.join()).toContain("bulan sebelumnya tidak lengkap");
    expect(investigateMargin(dataset!).comparable).toBe(false);
    expect(computePeriodResult(dataset!, dataset!.current).profit).toBe(computePeriodResult(original, original.current).profit);
  });

  it("keeps S1 at 15 million, also when Excel saved it the Indonesian way", () => {
    const excel = Object.fromEntries(Object.entries(S1).map(([name, csv]) => [name, "\uFEFF" + csv.split("\n").map((line, i) =>
      i === 0 ? line.replaceAll(",", ";") : line.split(",").map((c) => c.replace(/^(\d{4})-(\d\d)-(\d\d)$/, "$3/$2/$1").replace(/^(\d+)\.(\d+)$/, "$1,$2").replace(/^(\d{1,3})(\d{3})$/, "$1.$2")).join(";")).join("\r\n")]));
    const { dataset, report } = read(excel);
    expect(report.rejected).toEqual([]);
    expect(computePeriodResult(dataset!, dataset!.current).profit).toBe(15_000_000);
  });
});

describe("rows that cannot be used", () => {
  it.each([
    ["31/02/2026,9,Kopi Susu,1,25000,0,selesai", "tanggal"], ["2028-01-01,9,Kopi Susu,1,25000,0,selesai", "tanggal"], [",9,Kopi Susu,1,25000,0,selesai", "tanggal"],
    ["2026-12-03,25,Kopi Susu,1,25000,0,selesai", "jam"], ["2026-12-03,9,=SUM(A1),1,25000,0,selesai", "produk"], ["2026-12-03,9,<b>Kopi</b>,1,25000,0,selesai", "produk"],
    ["2026-12-03,9,,1,25000,0,selesai", "produk"], ["2026-12-03,9,Kopi Susu,0,25000,0,selesai", "jumlah"], ["2026-12-03,9,Kopi Susu,-1,25000,0,selesai", "jumlah"],
    ["2026-12-03,9,Kopi Susu,1.5,25000,0,selesai", "jumlah"], ["2026-12-03,9,Kopi Susu,1,25000.5,0,selesai", "harga_satuan"], ["2026-12-03,9,Kopi Susu,1,-5,0,selesai", "harga_satuan"],
    ["2026-12-03,9,Kopi Susu,1,,0,selesai", "harga_satuan"], ["2026-12-03,9,Kopi Susu,1,25000,0,lunas", "status"], ["2026-12-03,9,Kopi Susu,1,25000,30000,selesai", null], ["2026-12-03", "jam"],
  ])("%s is shown with its line and column", (row, column) => {
    const { dataset, report } = read(addSale(row));
    expect(report.rejected).toEqual([{ file: "penjualan", line: 63, column, reason: expect.any(String) }]);
    // The rest still counts.
    expect(computePeriodResult(dataset!, dataset!.current).revenue).toBe(31 * 250_000);
  });

  it("keeps equal sales unless the owner says they are copies", () => {
    const twice = addSale("2026-12-05,9,Kopi Susu,10,25000,0,selesai");
    const kept = read(twice);
    expect(kept.report.files[0]).toMatchObject({ duplicates: 1, accepted: 62 });
    expect(kept.report.warnings.join()).toContain("sama persis");
    expect(read(twice, {}, { dropDuplicates: true }).report.files[0]).toMatchObject({ duplicates: 1, accepted: 61 });
  });

  it("refuses a second recipe line for the same ingredient, and the same cost twice", () => {
    const { report } = read(small({ produk_bahan: `${small().produk_bahan}\nkopi susu,Susu,200,ml`, biaya: `${small().biaya}\n2026-12,sewa,2.000.000\n2026-12,gaji,100000\n2026-12,listrik,1\n2026-11,listrik,1\n2026-11,air,1` }));
    expect(report.problems).toEqual(["1 dari 2 baris resep tidak bisa dibaca. Perbaiki dulu filenya."]);
    expect(report.rejected.map((r) => [r.file, r.line, r.reason])).toEqual([["produk_bahan", 3, "sudah ada di baris lain"], ["biaya", 4, "sudah ada di baris lain"]]);
  });

  it("stores nothing when too many rows are wrong", () => {
    const { dataset, report } = read(small({ penjualan: small().penjualan!.replaceAll("2026-12-", "2026-13-") }));
    expect(dataset).toBeNull();
    expect(report.problems[0]).toMatch(/^31 dari 61 baris penjualan/);
    expect(report.rejected).toHaveLength(31);
  });

  it.each<[string, Partial<UploadFiles>, string]>([
    ["a missing file", { biaya: undefined }, "biaya tidak punya kolom"], ["a missing column", { penjualan: "tanggal,produk\n" }, "kolom jam, jumlah"],
    ["no sales", { penjualan: SALES }, "Belum ada penjualan"], ["no recipes", { produk_bahan: "produk,bahan,jumlah_per_porsi,satuan" }, "resep masih kosong"],
    ["one week", { penjualan: [SALES, ...days("2026-12-01", 7).map((d) => `${d},9,Kopi Susu,1,25000,0,selesai`)].join("\n") }, "baru 7 hari"],
    ["free sales", { penjualan: small().penjualan!.replaceAll("25000", "0") }, "Omzetnya nol"], ["an open quote", { biaya: '"periode' }, "tanda kutip"],
    ["too many rows", { penjualan: `${SALES}\n${"2026-12-01,9,Kopi Susu,1,25000,0,selesai\n".repeat(MAX_ROWS + 1)}` }, "Paling banyak 10000"],
    ["too many products", { produk_bahan: `produk,bahan,jumlah_per_porsi,satuan\n${Array.from({ length: 101 }, (_, i) => `Menu ${i} ab,susu,1,ml`).join("\n")}` }, "Paling banyak 100"],
  ])("refuses %s with a reason", (_name, change, reason) => {
    const { dataset, report } = read(small(change));
    expect(dataset).toBeNull();
    expect(report.problems.join()).toContain(reason);
  });
});

describe("filling in what the files do not say", () => {
  it("compares whole months when the data ends with one", () => {
    expect(read(small()).dataset).toMatchObject({ previous: { start: "2026-11-01", end: "2026-11-30" }, current: { start: "2026-12-01", end: "2026-12-31" } });
  });
  it("uses last month's costs and says so", () => {
    const { dataset, report } = read(small({ biaya: "periode,jenis_biaya,nilai\n11/2026,sewa,2000000" }));
    expect(computePeriodResult(dataset!, dataset!.current).fixedCost).toBe(2_000_000);
    expect(report.assumed.join()).toContain("dipakai biaya bulan 2026-11");
  });
  it("shows a range when waste is not recorded", () => {
    const { dataset } = read(small({ limbah: undefined }));
    expect(dataset!.waste).toBeNull();
    expect(computePeriodResult(dataset!, dataset!.current).dataGaps).toEqual(["limbah"]);
  });
  it("takes the capacity from the owner, or from the busiest hour", () => {
    expect(read(small(), { capacityPerHour: 40 }).dataset!.capacityPerHour).toBe(40);
    const { dataset, report } = read(small());
    expect(dataset!.capacityPerHour).toBe(10);
    expect(report.assumed.join()).toContain("10 porsi");
  });
  it("puts the promo in the quiet hours", () => {
    const { startHour, endHour } = read(S1).dataset!.assumptions.promo;
    expect(endHour - startHour).toBe(3);
  });
  it("has numbers the engine can work with, however small the shop", () => {
    const { dataset } = read(small());
    const { branches } = simulateBranches({ dataset: dataset!, targetProfit: 9_000_000, branches: [{ id: "A", name: "x", levers: [{ type: "bundle" }, { type: "promo" }, { type: "reduce_waste" }] }] });
    expect(Number.isSafeInteger(branches[0].profit.base)).toBe(true);
  });
});

it("offers templates that it can read itself", () => {
  for (const name of CSV_NAMES) expect(read({ ...small(), [name]: templateOf(name) }).report.rejected).toEqual([]);
});
