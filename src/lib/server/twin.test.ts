import { describe, expect, it } from "vitest";
import { ALL_SCENARIOS } from "@/lib/data/all-scenarios";
import { DATA_SEED } from "@/lib/data/data-card";
import { generateDataset } from "@/lib/data/generate";
import type { Dataset } from "@/lib/domain/types";
import { computePeriodResult } from "@/lib/engine/period-result";
import { scenarioItem, scenarioList, twinView } from "@/lib/server/twin";

const twin = (id: string, change: Partial<Dataset> = {}) => twinView({ ...generateDataset(id, DATA_SEED), ...change }, scenarioItem(id));

describe("the list of example businesses", () => {
  it("names every business once", () => {
    const list = scenarioList();
    expect(list.map((s) => s.id)).toEqual(Object.keys(ALL_SCENARIOS));
    expect(new Set(list.map((s) => s.name)).size).toBe(list.length);
    expect(list[0]).toEqual({ id: "S1", name: "S1 Kedai Kopi Sehat", businessType: "kedai kopi", owner: "Bu Rina", location: "Permukiman", targetProfit: 25_000_000 });
  });
});

describe("the twin", () => {
  it("shows the numbers of the PRD case", () => {
    const { current, previous, snapshotId, defaultRules, dataCard } = twin("S1");
    expect(current).toMatchObject({ revenue: 100_000_000, profit: 15_000_000, dataGaps: [] });
    expect(previous!.profit).toBeGreaterThan(current.profit);
    expect(snapshotId).toMatch(/^[0-9a-f]{16}$/);
    expect(defaultRules).toMatchObject({ keepPrices: true, maxSpendPerAction: 500_000 });
    expect(dataCard).toMatchObject({ label: expect.stringContaining("sintetis"), seed: 2026 });
  });

  it.each(Object.keys(ALL_SCENARIOS))("adds up and hides the cause for %s", (id) => {
    const view = twin(id);
    for (const period of [view.current, ...(view.previous ? [view.previous] : [])]) {
      expect(period.profit).toBe(period.revenue - period.ingredientCost - (period.wasteCost ?? 0) - period.fixedCost);
      expect(period.ingredients.reduce((sum, i) => sum + i.cost, 0)).toBe(period.ingredientCost);
      expect(period.ingredients.map((i) => i.cost)).toEqual(period.ingredients.map((i) => i.cost).sort((a, b) => b - a));
      expect(period.wasteCost === null).toBe(period.dataGaps.some((g) => g.code === "limbah"));
    }
    expect(view.previous === null).toBe(ALL_SCENARIOS[id].unitsBefore === null);
    expect(view.products.length).toBeGreaterThan(0);
    for (const { price, cost, margin } of view.products) expect(margin).toBe(price - cost);
    expect(JSON.stringify(view)).not.toContain(ALL_SCENARIOS[id].story);
    expect(JSON.stringify(view)).not.toMatch(/NaN|Infinity/);
  });

  it("explains every gap in plain words", () => {
    const { recipes, purchases } = generateDataset("S1", DATA_SEED);
    const { current } = twin("S1", {
      waste: null, costs: [],
      recipes: recipes.filter((r) => r.product !== "Latte"),
      purchases: purchases.filter((p) => p.ingredient !== "kopi").map((p) => (p.ingredient === "susu" ? { ...p, unit: "pcs" as const } : p)),
    });
    expect(Object.fromEntries(current.dataGaps.map((g) => [g.code, g.message]))).toEqual({
      "resep:Latte": "Resep Latte belum diisi.",
      "harga_bahan:kopi": "Harga beli kopi belum ada.",
      "satuan:susu": "Satuan beli susu berbeda dengan satuan di resep.",
      limbah: "Bahan terbuang belum dicatat.",
      biaya_tetap: "Biaya tetap bulan ini belum diisi.",
    });
  });

  it("changes its snapshot id with the data", () => {
    const { sales } = generateDataset("S1", DATA_SEED);
    expect(twin("S1").snapshotId).toBe(twin("S1").snapshotId);
    expect(twin("S1", { sales: sales.slice(1) }).snapshotId).not.toBe(twin("S1").snapshotId);
  });

  it("uses the engine's own numbers", () => {
    const dataset = generateDataset("laundry-sepi", DATA_SEED);
    expect(twin("laundry-sepi").current.profit).toBe(computePeriodResult(dataset, dataset.current).profit);
  });
});
