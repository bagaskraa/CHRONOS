import { describe, expect, it } from "vitest";
import { datasetToCsv } from "@/lib/data/csv";
import { generateDataset } from "@/lib/data/generate";
import { datasetSchema, type Dataset } from "@/lib/domain/types";

function unitsSold(dataset: Dataset, product: string) {
  const { start, end } = dataset.current;
  return dataset.sales
    .filter((s) => s.product === product && s.status === "selesai")
    .filter((s) => s.date >= start && s.date <= end)
    .reduce((sum, s) => sum + s.quantity, 0);
}

describe("generateDataset", () => {
  const s1 = generateDataset("S1", 1);

  it.each(["S1", "S2", "S3"] as const)("%s matches the shared schema", (id) => {
    expect(datasetSchema.safeParse(generateDataset(id, 1)).error).toBeUndefined();
  });

  it("is identical for the same seed", () => {
    expect(generateDataset("S1", 1)).toEqual(s1);
  });

  it("changes the spread but not the totals for another seed", () => {
    const other = generateDataset("S1", 2);
    expect(other.sales).not.toEqual(s1.sales);
    for (const product of new Set(s1.recipes.map((r) => r.product))) {
      expect(unitsSold(other, product)).toBe(unitsSold(s1, product));
    }
  });

  it("sells exactly 1500 Kopi Susu in the current S1 period", () => {
    expect(unitsSold(s1, "Kopi Susu")).toBe(1500);
  });

  it("covers 90 days within opening hours, with cancelled rows", () => {
    expect(new Set(s1.sales.map((s) => s.date)).size).toBe(90);
    expect(s1.sales.every((s) => s.hour >= 8 && s.hour < 21)).toBe(true);
    expect(s1.sales.some((s) => s.status === "batal")).toBe(true);
  });

  it("applies overrides", () => {
    expect(generateDataset("S1", 1, { omitWaste: true }).waste).toBeNull();

    const milk = generateDataset("S1", 1, { mainPriceIncreasePct: 40 }).purchases
      .filter((p) => p.ingredient === "susu" && p.date >= s1.current.start);
    expect(new Set(milk.map((p) => p.unitPrice))).toEqual(new Set([33_600]));

    const { suppliers } = generateDataset("S1", 1, { withdrawnSupplierId: "B" });
    expect(suppliers.map((s) => s.id)).toEqual(["A", "C"]);
  });
});

describe("datasetToCsv", () => {
  it("uses the column names from PRD section 12", () => {
    const csv = datasetToCsv(generateDataset("S1", 1));
    const headers = Object.fromEntries(
      Object.entries(csv).map(([name, text]) => [name, text.split("\n")[0]]),
    );
    expect(headers).toEqual({
      penjualan: "tanggal,jam,produk,jumlah,harga_satuan,diskon,status",
      produk_bahan: "produk,bahan,jumlah_per_porsi,satuan",
      pembelian: "tanggal,bahan,pemasok,jumlah,satuan,harga_satuan,ongkir",
      biaya: "periode,jenis_biaya,nilai",
      limbah: "tanggal,bahan,jumlah,satuan,alasan",
    });
  });

  it("leaves the waste file out when waste was not recorded", () => {
    const csv = datasetToCsv(generateDataset("S1", 1, { omitWaste: true }));
    expect(csv).not.toHaveProperty("limbah");
  });
});
