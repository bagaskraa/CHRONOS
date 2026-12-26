import { describe, expect, it } from "vitest";
import { generateDataset } from "@/lib/data/generate";
import { investigateMargin, type MarginInvestigation } from "@/lib/engine/investigate-margin";

const s1 = generateDataset("S1", 1);
const total = (result: MarginInvestigation) => result.effects.reduce((sum, e) => sum + e.effect, 0);

describe("investigateMargin", () => {
  it("blames the milk price in S1", () => {
    const result = investigateMargin(s1);
    expect(result).toMatchObject({ comparable: true, previousProfit: 16_485_500, currentProfit: 15_000_000, change: -1_485_500 });
    expect(result.topCauses).toEqual([{ kind: "harga_bahan", ingredient: "susu", effect: -1_500_000 }]);
    expect(result.effects).toContainEqual({ kind: "volume", effect: 0 });
    expect(result.effects).toContainEqual({ kind: "bauran_menu", effect: 14_500 });
  });

  it("blames fewer sales, not ingredients, in S2", () => {
    const result = investigateMargin(generateDataset("S2", 1));
    expect(result.change).toBe(-4_547_660);
    expect(result.topCauses[0].kind).toBe("volume");
    expect(result.topCauses.some((c) => c.kind === "harga_bahan")).toBe(false);
  });

  it.each(["S1", "S2", "S3"] as const)("%s effects add up to the profit change", (id) => {
    const result = investigateMargin(generateDataset(id, 1));
    expect(total(result)).toBe(result.change);
  });

  it("isolates selling price, waste, and fixed costs", () => {
    const { start } = s1.current;
    const result = investigateMargin({
      ...s1,
      sales: s1.sales.map((s) => (s.date >= start && s.product === "Latte" ? { ...s, unitPrice: 24_000 } : s)),
      waste: s1.waste!.filter((w) => w.date < start),
      costs: s1.costs.map((c) => (c.period === "2026-12" && c.kind === "sewa" ? { ...c, amount: c.amount + 500_000 } : c)),
    });
    expect(result.effects).toContainEqual({ kind: "harga_jual", effect: -1_000_000 });
    expect(result.effects).toContainEqual({ kind: "limbah", effect: 5_000_000 });
    expect(result.effects).toContainEqual({ kind: "biaya_tetap", effect: -500_000 });
    expect(result.topCauses.map((c) => c.kind)).toEqual(["harga_bahan", "harga_jual", "biaya_tetap"]);
    expect(total(result)).toBe(result.change);
  });

  it("handles a product that only exists in one period", () => {
    const { start } = s1.current;
    const result = investigateMargin({ ...s1, sales: s1.sales.filter((s) => s.product !== "Matcha Latte" || s.date >= start) });
    expect(result.effects).toContainEqual({ kind: "harga_jual", effect: 0 });
    expect(total(result)).toBe(result.change);
  });

  it("does not compare against a period without sales or with missing prices", () => {
    const noSales = investigateMargin({ ...s1, sales: s1.sales.filter((s) => s.date >= s1.current.start) });
    const noMilk = investigateMargin({ ...s1, purchases: s1.purchases.filter((p) => p.ingredient !== "susu" || p.date >= s1.current.start) });
    expect(noSales).toMatchObject({ comparable: false, effects: [], topCauses: [] });
    expect(noMilk).toMatchObject({ comparable: false, topCauses: [], dataGaps: ["harga_bahan:susu"] });
  });

  it("skips the waste effect when waste was not recorded", () => {
    const result = investigateMargin({ ...s1, waste: null });
    expect(result.comparable).toBe(true);
    expect(result.dataGaps).toEqual(["limbah"]);
    expect(result.effects.some((e) => e.kind === "limbah")).toBe(false);
    expect(total(result)).toBe(result.change);
  });
});
