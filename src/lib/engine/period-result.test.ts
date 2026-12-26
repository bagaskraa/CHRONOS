import { describe, expect, it } from "vitest";
import { generateDataset } from "@/lib/data/generate";
import { averagePrice, breakEvenRevenue, computePeriodResult, unitCosts } from "@/lib/engine/period-result";

const s1 = generateDataset("S1", 1);

describe("computePeriodResult", () => {
  it("reproduces the S1 case study", () => {
    const result = computePeriodResult(s1, s1.current);
    expect(result).toMatchObject({
      units: 4660,
      revenue: 100_000_000,
      ingredientCost: 38_240_000,
      wasteCost: 5_000_000,
      fixedCost: 41_760_000,
      profit: 15_000_000,
      dataGaps: [],
    });
    expect(result.ingredients).toContainEqual({ ingredient: "susu", usage: 500_000, unit: "ml", cost: 12_000_000 });
  });

  it("matches the other hand-calculated periods", () => {
    const s2 = generateDataset("S2", 1);
    const s3 = generateDataset("S3", 1);
    expect(computePeriodResult(s1, s1.previous).profit).toBe(16_485_500);
    expect(computePeriodResult(s2, s2.current).profit).toBe(5_176_600);
    expect(computePeriodResult(s3, s3.current).profit).toBe(27_640_000);
  });

  it("does not depend on the seed", () => {
    const other = generateDataset("S1", 99);
    expect(computePeriodResult(other, other.current)).toEqual(computePeriodResult(s1, s1.current));
  });

  it("ignores cancelled sales", () => {
    const sales = s1.sales.filter((s) => s.status === "selesai");
    expect(sales.length).toBeLessThan(s1.sales.length);
    expect(computePeriodResult({ ...s1, sales }, s1.current)).toEqual(computePeriodResult(s1, s1.current));
  });

  it("subtracts discounts from revenue", () => {
    const sale = s1.sales.find((s) => s.date >= s1.current.start && s.status === "selesai")!;
    const sales = s1.sales.map((s) => (s === sale ? { ...s, discount: 1_000 } : s));
    expect(computePeriodResult({ ...s1, sales }, s1.current).profit).toBe(14_999_000);
  });

  it("reports missing data instead of treating it as zero", () => {
    const noMilk = { ...s1, purchases: s1.purchases.filter((p) => p.ingredient !== "susu") };
    expect(computePeriodResult(noMilk, s1.current).dataGaps).toEqual(["harga_bahan:susu"]);

    const noRecipe = { ...s1, recipes: s1.recipes.filter((r) => r.product !== "Latte") };
    expect(computePeriodResult(noRecipe, s1.current).dataGaps).toEqual(["resep:Latte"]);

    expect(computePeriodResult({ ...s1, costs: [] }, s1.current).dataGaps).toEqual(["biaya_tetap"]);
  });

  it("leaves unrecorded waste out and says so", () => {
    const result = computePeriodResult({ ...s1, waste: null }, s1.current);
    expect(result).toMatchObject({ wasteCost: null, profit: 20_000_000, dataGaps: ["limbah"] });
  });
});

describe("averagePrice", () => {
  const purchase = { ingredient: "susu", supplier: "X", unit: "L", unitPrice: 20_000 } as const;

  it("weights by quantity and includes shipping", () => {
    const purchases = [
      { ...purchase, date: "2026-12-01", quantity: 1, shipping: 4_000 },
      { ...purchase, date: "2026-12-02", quantity: 3, shipping: 0 },
    ];
    expect(averagePrice({ ...s1, purchases }, "susu", s1.current)).toEqual({ value: 21, quantity: 4_000, unit: "ml" });
  });

  it("falls back to the latest earlier purchase, never a later one", () => {
    const purchases = [
      { ...purchase, date: "2026-10-01", quantity: 1, shipping: 0, unitPrice: 10_000 },
      { ...purchase, date: "2026-11-01", quantity: 1, shipping: 0, unitPrice: 15_000 },
    ];
    expect(averagePrice({ ...s1, purchases }, "susu", s1.current)?.value).toBe(15);
    expect(averagePrice({ ...s1, purchases: [purchases[1]] }, "susu", { start: "2026-10-01", end: "2026-10-31" })).toBeNull();
  });
});

describe("unitCosts and breakEvenRevenue", () => {
  it("matches the S1 case study", () => {
    const kopiSusu = unitCosts(s1, s1.current).find((u) => u.product === "Kopi Susu");
    expect(kopiSusu).toEqual({ product: "Kopi Susu", price: 20_000, cost: 8_180, margin: 11_820 });
    expect(breakEvenRevenue(computePeriodResult(s1, s1.current))).toBe(75_712_436);
  });

  it("has no break-even point when ingredients cost more than revenue", () => {
    const result = computePeriodResult(s1, s1.current);
    expect(breakEvenRevenue({ ...result, ingredientCost: result.revenue })).toBeNull();
  });
});
