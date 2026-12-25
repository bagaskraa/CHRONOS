import { z } from "zod";
import type { CsvName } from "@/lib/data/csv";
import { parseCsv } from "@/lib/data/parse-csv";
import { scaleAssumptions } from "@/lib/data/scenario";
import {
  costRowSchema, datasetSchema, nameSchema, purchaseRowSchema, recipeRowSchema, saleRowSchema, wasteRowSchema,
  type Assumptions, type Dataset, type Period, type Unit,
} from "@/lib/domain/types";
import { computePeriodResult } from "@/lib/engine/period-result";

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const MAX_ROWS = 10_000;
/** The agent reads these names, and a longer menu would not fit in its instructions. */
const MAX_NAMES = 100;
const MAX_MONEY = 100_000_000_000;
/** Rent and wages are paid per month, so a week of sales would look like a huge loss. */
const MIN_DAYS = 28;
const WINDOW_DAYS = 30;
/** With more bad rows than this, the profit would be wrong without anyone noticing. */
const MAX_REJECTED_SHARE = 0.2;
const MAX_SHOWN = 50;
/** The example effects belong to a shop with this much revenue per month. */
const REFERENCE_REVENUE = 100_000_000;
const PROMO_HOURS = 3;
const DAY_MS = 86_400_000;

export const uploadInfoSchema = z.strictObject({
  name: nameSchema,
  businessType: nameSchema,
  /** Portions the staff can make in an hour. Without it, the busiest hour so far counts as full. */
  capacityPerHour: z.int().min(1).max(10_000).optional(),
});
export type UploadInfo = z.infer<typeof uploadInfoSchema>;
export type UploadFiles = Partial<Record<CsvName, string>>;

export type RejectedRow = { file: CsvName; line: number; column: string | null; reason: string };
export type UploadReport = {
  files: { file: CsvName; rows: number; accepted: number; rejected: number; duplicates: number }[];
  /** At most 50 per file. The counts above are complete. */
  rejected: RejectedRow[];
  /** Nothing is stored while this is not empty. */
  problems: string[];
  /** What the owner should know, although the data can be used. */
  warnings: string[];
  /** Numbers that are not in the files and were filled in. */
  assumed: string[];
};
export type UploadResult = { dataset: Dataset | null; report: UploadReport };

const TITLES: Record<CsvName, string> = { penjualan: "penjualan", produk_bahan: "resep", pembelian: "pembelian", biaya: "biaya", limbah: "bahan terbuang" };

class CellError extends Error {}
type Reader = (cell: string, isIndonesian: boolean) => unknown;

const plain = (cell: string) => cell.normalize("NFKC").replace(/[\p{Cf}\p{Cc}]/gu, " ").replace(/\s+/g, " ").trim();

const text: Reader = (cell) => {
  if (!cell) throw new CellError("masih kosong");
  const checked = nameSchema.safeParse(cell);
  if (!checked.success) throw new CellError("harus berupa nama biasa, paling banyak 60 huruf, tanpa rumus atau tanda khusus");
  return checked.data;
};
const note: Reader = (cell) => {
  if (cell && (cell.length > 100 || /^[=+\-@]|[<>]/.test(cell))) throw new CellError("terlalu panjang atau berisi rumus");
  return cell;
};
/** "25000", "25.000", "25,000", and "Rp25.000,00" are the same amount. */
const money: Reader = (cell) => {
  const digits = cell.replace(/^rp\.?\s*/i, "").replace(/[.,]00$/, "");
  if (!digits) throw new CellError("masih kosong");
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+)$/.test(digits)) throw new CellError("harus rupiah bulat, misalnya 25000");
  const value = Number(digits.replace(/[.,]/g, ""));
  if (value > MAX_MONEY) throw new CellError("terlalu besar");
  return value;
};
const moneyOrZero: Reader = (cell, isIndonesian) => (cell ? money(cell, isIndonesian) : 0);
const amount: Reader = (cell, isIndonesian) => {
  const normal = isIndonesian ? cell.replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", ".") : /^\d+,\d+$/.test(cell) ? cell.replace(",", ".") : cell.replace(/,(?=\d{3}(?:\D|$))/g, "");
  if (!/^\d+(?:\.\d+)?$/.test(normal) || Number(normal) <= 0 || Number(normal) > 1_000_000_000) throw new CellError("harus angka lebih dari 0");
  return Number(normal);
};
const count: Reader = (cell) => {
  if (!/^\d{1,6}$/.test(cell) || Number(cell) === 0) throw new CellError("harus bilangan bulat lebih dari 0");
  return Number(cell);
};
const hour: Reader = (cell) => {
  const found = /^(\d{1,2})(?:[:.]\d{2}(?::\d{2})?)?$/.exec(cell);
  if (!found || Number(found[1]) > 23) throw new CellError("harus jam 0 sampai 23");
  return Number(found[1]);
};
const status: Reader = (cell) => {
  const value = cell.toLowerCase();
  if (value !== "selesai" && value !== "batal") throw new CellError("harus selesai atau batal");
  return value;
};
const UNITS: Record<string, Unit> = {
  l: "L", liter: "L", ltr: "L", lt: "L", ml: "ml", mililiter: "ml", kg: "kg", kilo: "kg", kilogram: "kg",
  g: "g", gr: "g", gram: "g", pcs: "pcs", pc: "pcs", buah: "pcs", biji: "pcs", butir: "pcs", lembar: "pcs",
};
const unit: Reader = (cell) => {
  const known = Object.hasOwn(UNITS, cell.toLowerCase()) ? UNITS[cell.toLowerCase()] : null;
  if (!known) throw new CellError("harus L, ml, kg, g, atau pcs");
  return known;
};
const isDay = (value: string) => z.iso.date().safeParse(value).success;
/** Day first, as everyone in Indonesia writes it. */
const dayReader = (today: string): Reader => (cell) => {
  const found = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(cell);
  const value = found ? `${found[3]}-${found[2].padStart(2, "0")}-${found[1].padStart(2, "0")}` : cell;
  if (!isDay(value)) throw new CellError("harus tanggal, misalnya 2026-12-23 atau 23/12/2026");
  if (value > today) throw new CellError("belum terjadi");
  return value;
};
const month: Reader = (cell) => {
  const found = /^(\d{1,2})[/-](\d{4})$/.exec(cell);
  const value = found ? `${found[2]}-${found[1].padStart(2, "0")}` : isDay(cell) ? cell.slice(0, 7) : cell;
  if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(value)) throw new CellError("harus bulan, misalnya 2026-12");
  return value;
};

const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
const daysIn = ({ start, end }: Period) => (Date.parse(end) - Date.parse(start)) / DAY_MS + 1;

/** Whole calendar months when the data ends with one, and otherwise the last thirty days. */
function periodsOf(last: string): { previous: Period; current: Period } {
  if (addDays(last, 1).endsWith("-01")) {
    const current = { start: `${last.slice(0, 7)}-01`, end: last };
    const end = addDays(current.start, -1);
    return { previous: { start: `${end.slice(0, 7)}-01`, end }, current };
  }
  const start = addDays(last, 1 - WINDOW_DAYS);
  return { previous: { start: addDays(start, -WINDOW_DAYS), end: addDays(start, -1) }, current: { start, end: last } };
}

/** The first spelling wins, so "Susu" and "susu" are one ingredient. */
function speller() {
  const known = new Map<string, string>();
  return (name: string) => {
    const key = name.toLowerCase();
    if (!known.has(key)) known.set(key, name);
    return known.get(key)!;
  };
}

/** Turns the owner's files into the same shape as the examples, and tells what could not be used. */
export function readUpload(files: UploadFiles, info: UploadInfo, options: { today: string; dropDuplicates?: boolean }): UploadResult {
  const report: UploadReport = { files: [], rejected: [], problems: [], warnings: [], assumed: [] };
  const product = speller();
  const ingredient = speller();
  const day = dayReader(options.today);

  function read<T extends object>(file: CsvName, schema: z.ZodType<T>, columns: Record<string, [column: string, reader: Reader]>, isOnce?: (row: T) => string): T[] {
    const parsed = parseCsv(files[file] ?? "");
    if (!parsed) {
      report.problems.push(`File ${file} rusak: ada tanda kutip yang tidak ditutup.`);
      return [];
    }
    const [header, ...lines] = parsed.lines;
    const names = (header?.cells ?? []).map((c) => plain(c).toLowerCase().replaceAll(" ", "_"));
    const missing = Object.values(columns).map(([column]) => column).filter((column) => !names.includes(column));
    if (missing.length > 0) {
      report.problems.push(`File ${file} tidak punya kolom ${missing.join(", ")}.`);
      return [];
    }
    if (lines.length > MAX_ROWS) {
      report.problems.push(`File ${file} berisi ${lines.length} baris. Paling banyak ${MAX_ROWS} baris.`);
      return [];
    }

    const rows: T[] = [];
    const seen = new Set<string>();
    let rejected = 0;
    let duplicates = 0;
    const reject = (line: number, column: string | null, reason: string) => {
      rejected += 1;
      if (rejected <= MAX_SHOWN) report.rejected.push({ file, line, column, reason });
    };
    for (const { line, cells } of lines) {
      let column = "";
      try {
        const row: Record<string, unknown> = {};
        for (const [field, [name, reader]] of Object.entries(columns)) {
          column = name;
          const value = reader(plain(cells[names.indexOf(name)] ?? ""), parsed.separator === ";");
          row[field] = field === "product" ? product(value as string) : field === "ingredient" ? ingredient(value as string) : value;
        }
        const checked = schema.safeParse(row);
        if (!checked.success) {
          reject(line, null, file === "penjualan" ? "diskonnya lebih besar dari harganya" : "isinya tidak cocok");
          continue;
        }
        const key = isOnce?.(checked.data);
        if (key !== undefined && seen.has(key)) {
          reject(line, null, "sudah ada di baris lain");
          continue;
        }
        const whole = key ?? JSON.stringify(checked.data);
        if (key === undefined && seen.has(whole)) {
          duplicates += 1;
          if (options.dropDuplicates) continue;
        }
        seen.add(whole);
        rows.push(checked.data);
      } catch (error) {
        if (!(error instanceof CellError)) throw error;
        reject(line, column, error.message);
      }
    }
    report.files.push({ file, rows: lines.length, accepted: rows.length, rejected, duplicates });
    if (lines.length > 0 && rejected / lines.length > MAX_REJECTED_SHARE) {
      report.problems.push(`${rejected} dari ${lines.length} baris ${TITLES[file]} tidak bisa dibaca. Perbaiki dulu filenya.`);
    }
    if (duplicates > 0) {
      report.warnings.push(`Ada ${duplicates} baris ${TITLES[file]} yang isinya sama persis. ${options.dropDuplicates ? "Baris kembarnya tidak dihitung." : "Semuanya tetap dihitung, karena bisa saja memang terjadi dua kali."}`);
    }
    return rows;
  }

  const sales = read("penjualan", saleRowSchema, {
    date: ["tanggal", day], hour: ["jam", hour], product: ["produk", text], quantity: ["jumlah", count],
    unitPrice: ["harga_satuan", money], discount: ["diskon", moneyOrZero], status: ["status", status],
  });
  const recipes = read("produk_bahan", recipeRowSchema, {
    product: ["produk", text], ingredient: ["bahan", text], amountPerPortion: ["jumlah_per_porsi", amount], unit: ["satuan", unit],
  }, (r) => `${r.product}\n${r.ingredient}`);
  const purchases = read("pembelian", purchaseRowSchema, {
    date: ["tanggal", day], ingredient: ["bahan", text], supplier: ["pemasok", text], quantity: ["jumlah", amount],
    unit: ["satuan", unit], unitPrice: ["harga_satuan", money], shipping: ["ongkir", moneyOrZero],
  });
  const costs = read("biaya", costRowSchema, { period: ["periode", month], kind: ["jenis_biaya", text], amount: ["nilai", money] }, (c) => JSON.stringify(c));
  const waste = files.limbah === undefined ? null : read("limbah", wasteRowSchema, {
    date: ["tanggal", day], ingredient: ["bahan", text], quantity: ["jumlah", amount], unit: ["satuan", unit], reason: ["alasan", note],
  });

  const fail = (...problems: string[]): UploadResult => ({ dataset: null, report: { ...report, problems: [...report.problems, ...problems] } });
  if (report.problems.length > 0) return fail();
  const sold = sales.filter((s) => s.status === "selesai");
  if (sold.length === 0) return fail("Belum ada penjualan yang selesai di file penjualan.");
  if (recipes.length === 0) return fail("File resep masih kosong.");
  for (const [what, names] of [["produk", new Set([...sales, ...recipes].map((r) => r.product))], ["bahan", new Set([...recipes, ...purchases].map((r) => r.ingredient))]] as const) {
    if (names.size > MAX_NAMES) return fail(`Ada ${names.size} ${what}. Paling banyak ${MAX_NAMES}.`);
  }

  const days = sold.map((s) => s.date).sort();
  const [first, last] = [days[0], days.at(-1)!];
  if (daysIn({ start: first, end: last }) < MIN_DAYS) return fail(`Penjualannya baru ${daysIn({ start: first, end: last })} hari. Perlu paling sedikit ${MIN_DAYS} hari supaya bisa dibandingkan dengan biaya sebulan.`);
  const { previous, current } = periodsOf(last);
  // Half a month against a whole one would look like growth.
  const hasPrevious = first <= addDays(previous.start, WINDOW_DAYS - MIN_DAYS);
  if (!hasPrevious) report.warnings.push("Data bulan sebelumnya tidak lengkap, jadi penyebab perubahan laba belum bisa dibandingkan.");

  const costMonth = (period: Period) => {
    const wanted = period.end.slice(0, 7);
    if (costs.some((c) => c.period === wanted)) return;
    const known = costs.map((c) => c.period).filter((p) => p < wanted).sort().at(-1);
    if (!known) return;
    costs.push(...costs.filter((c) => c.period === known).map((c) => ({ ...c, period: wanted })));
    report.assumed.push(`Biaya bulan ${wanted} belum ada, jadi dipakai biaya bulan ${known}.`);
  };
  if (hasPrevious) costMonth(previous);
  costMonth(current);

  const soldNow = sold.filter((s) => s.date >= current.start);
  const perHour = new Map<string, number>();
  for (const s of soldNow) perHour.set(`${s.date} ${s.hour}`, (perHour.get(`${s.date} ${s.hour}`) ?? 0) + s.quantity);
  const busiest = Math.max(...perHour.values());
  if (!info.capacityPerHour) report.assumed.push(`Kapasitas per jam belum diisi, jadi dipakai jam tersibuk sejauh ini: ${busiest} porsi.`);
  report.assumed.push("Dampak promo, paket, diskon, dan bahan terbuang memakai angka acuan yang disesuaikan dengan omzet. Ubah kalau kamu punya angka sendiri.");

  const openHour = Math.min(...soldNow.map((s) => s.hour));
  const closeHour = Math.max(...soldNow.map((s) => s.hour)) + 1;
  const draft: Dataset = {
    scenarioId: "unggahan",
    businessType: info.businessType,
    label: "unggahan",
    previous,
    current,
    sales: hasPrevious ? sales : sales.filter((s) => s.date >= current.start),
    recipes,
    purchases,
    costs,
    waste,
    suppliers: [],
    assumptions: scaleAssumptions(1),
    mainIngredient: recipes[0].ingredient,
    capacityProducts: [...new Set(sales.map((s) => s.product))],
    capacityPerHour: info.capacityPerHour ?? busiest,
    openHour,
    closeHour,
  };
  const now = computePeriodResult(draft, current);
  if (now.revenue <= 0) return fail("Omzetnya nol, jadi belum ada yang bisa dihitung.");
  draft.mainIngredient = now.ingredients.toSorted((a, b) => b.cost - a.cost)[0]?.ingredient ?? draft.mainIngredient;
  draft.assumptions = quietHours(scaleAssumptions(now.revenue / REFERENCE_REVENUE), soldNow, openHour, closeHour);
  return { dataset: datasetSchema.parse(draft), report };
}

/** A promo for quiet hours belongs in the hours that are quiet in this shop. */
function quietHours(assumptions: Assumptions, sold: Dataset["sales"], openHour: number, closeHour: number): Assumptions {
  const length = Math.min(PROMO_HOURS, closeHour - openHour);
  const units = Array<number>(24).fill(0);
  for (const s of sold) units[s.hour] += s.quantity;
  const starts = Array.from({ length: closeHour - openHour - length + 1 }, (_, i) => openHour + i);
  const busy = (start: number) => units.slice(start, start + length).reduce((a, b) => a + b, 0);
  const startHour = starts.reduce((best, start) => (busy(start) < busy(best) ? start : best));
  return { ...assumptions, promo: { ...assumptions.promo, startHour, endHour: startHour + length } };
}

const TEMPLATES: Record<CsvName, string[]> = {
  penjualan: ["tanggal,jam,produk,jumlah,harga_satuan,diskon,status", "2026-12-01,9,Kopi Susu,2,25000,0,selesai", "2026-12-01,14,Kopi Susu,1,25000,2500,selesai"],
  produk_bahan: ["produk,bahan,jumlah_per_porsi,satuan", "Kopi Susu,susu,120,ml", "Kopi Susu,kopi,14,g"],
  pembelian: ["tanggal,bahan,pemasok,jumlah,satuan,harga_satuan,ongkir", "2026-12-01,susu,Toko Langganan,20,L,20000,0", "2026-12-01,kopi,Toko Langganan,3,kg,250000,15000"],
  biaya: ["periode,jenis_biaya,nilai", "2026-12,gaji,8000000", "2026-12,sewa,3000000"],
  limbah: ["tanggal,bahan,jumlah,satuan,alasan", "2026-12-07,susu,2,L,basi"],
};
export const CSV_NAMES = Object.keys(TEMPLATES) as CsvName[];
export const templateOf = (name: CsvName) => `${TEMPLATES[name].join("\n")}\n`;
