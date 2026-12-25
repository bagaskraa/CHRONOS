import type { Dataset } from "@/lib/domain/types";

export type CsvName = "penjualan" | "produk_bahan" | "pembelian" | "biaya" | "limbah";
type Cell = string | number;

function toCsv(header: string, rows: Cell[][]): string {
  const escape = (cell: Cell) =>
    /[",\r\n]/.test(String(cell)) ? `"${String(cell).replaceAll('"', '""')}"` : String(cell);
  return [header, ...rows.map((row) => row.map(escape).join(","))].join("\n") + "\n";
}

/** Column names follow PRD section 12. `limbah` is missing when waste was not recorded. */
export function datasetToCsv(dataset: Dataset): Partial<Record<CsvName, string>> {
  return {
    penjualan: toCsv(
      "tanggal,jam,produk,jumlah,harga_satuan,diskon,status",
      dataset.sales.map((s) => [s.date, s.hour, s.product, s.quantity, s.unitPrice, s.discount, s.status]),
    ),
    produk_bahan: toCsv(
      "produk,bahan,jumlah_per_porsi,satuan",
      dataset.recipes.map((r) => [r.product, r.ingredient, r.amountPerPortion, r.unit]),
    ),
    pembelian: toCsv(
      "tanggal,bahan,pemasok,jumlah,satuan,harga_satuan,ongkir",
      dataset.purchases.map((p) => [p.date, p.ingredient, p.supplier, p.quantity, p.unit, p.unitPrice, p.shipping]),
    ),
    biaya: toCsv(
      "periode,jenis_biaya,nilai",
      dataset.costs.map((c) => [c.period, c.kind, c.amount]),
    ),
    ...(dataset.waste && {
      limbah: toCsv(
        "tanggal,bahan,jumlah,satuan,alasan",
        dataset.waste.map((w) => [w.date, w.ingredient, w.quantity, w.unit, w.reason]),
      ),
    }),
  };
}
