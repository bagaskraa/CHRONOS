import { describe, expect, it } from "vitest";
import { BUSINESS_SCENARIOS, PROFILES, SITUATIONS } from "@/lib/data/businesses";
import { generateDataset } from "@/lib/data/generate";
import { datasetSchema } from "@/lib/domain/types";
import { investigateMargin } from "@/lib/engine/investigate-margin";
import { landedCost } from "@/lib/engine/landed-cost";
import { computePeriodResult } from "@/lib/engine/period-result";
import { simulateBranches } from "@/lib/engine/simulate-branches";

const ids = Object.keys(BUSINESS_SCENARIOS);
const datasets = new Map(ids.map((id) => [id, generateDataset(id, 1)]));

describe("other businesses", () => {
  it("covers at least ten kinds of business and a hundred cases", () => {
    expect(Object.keys(PROFILES).length).toBeGreaterThanOrEqual(10);
    expect(ids.length).toBeGreaterThanOrEqual(100);
  });

  it.each(ids)("%s is valid and its planted problem is found", (id) => {
    const dataset = datasets.get(id)!;
    expect(datasetSchema.safeParse(dataset).error).toBeUndefined();

    const situation = SITUATIONS.find((s) => id.endsWith(`-${s.id}`))!;
    const result = investigateMargin(dataset);
    expect(BUSINESS_SCENARIOS[id].targetProfit).toBeGreaterThan(result.currentProfit);

    if (situation.id === "baru-buka") {
      expect(result).toMatchObject({ comparable: false, topCauses: [], dataGaps: [] });
      return;
    }
    expect(result.effects.reduce((sum, e) => sum + e.effect, 0)).toBe(result.change);
    expect(result.dataGaps).toEqual(situation.id === "catatan-bolong" ? ["limbah"] : []);
    if (situation.id === "tumbuh") {
      expect(result.change).toBeGreaterThan(0);
      return;
    }
    expect(result.topCauses[0].kind).toBe(situation.expectedCause);
    if (situation.expectedCause === "harga_bahan") {
      expect(result.topCauses[0].ingredient).toBe(dataset.mainIngredient);
    }
  });

  it("offers a good, a bulk, an unclear, and a wrong supplier everywhere", () => {
    for (const [id, dataset] of datasets) {
      const main = computePeriodResult(dataset, dataset.current).ingredients.find((i) => i.ingredient === dataset.mainIngredient)!;
      const [now, good, bulk, unclear, wrong] = dataset.suppliers;
      const factor = main.unit === "pcs" ? 1 : 1000;
      const need = main.usage / factor;
      expect(landedCost(good, need).monthlyCost, id).toBeLessThan(landedCost(now, need).monthlyCost);
      expect(landedCost(bulk, need).leftover, id).toBeGreaterThan(0);
      expect(landedCost(unclear, need).unverified, id).toEqual(["ongkir"]);
      expect(wrong.meetsSpec, id).toBe(false);
    }
  });

  it("makes bulk flowers a trap and bulk rice a real saving", () => {
    const saving = (id: string) => {
      const dataset = datasets.get(id)!;
      return simulateBranches({
        dataset, targetProfit: 0, branches: [{ id: "X", name: "X", levers: [{ type: "switch_supplier", supplierId: "P3" }] }],
      }).branches[0].costDelta;
    };
    expect(saving("bunga-sepi")).toBeGreaterThan(0);
    expect(saving("kelontong-sepi")).toBeLessThan(0);
  });

  it("stresses the main ingredient of the business, not milk", () => {
    const dataset = datasets.get("bengkel-sepi")!;
    const main = computePeriodResult(dataset, dataset.current).ingredients.find((i) => i.ingredient === "oli")!;
    const { baselineProfit, baselineStress } = simulateBranches({
      dataset, targetProfit: 0, branches: [{ id: "X", name: "X", levers: [{ type: "bundle" }] }],
    });
    expect(baselineStress.find((s) => s.kind === "harga_bahan_naik")!.profit).toBe(baselineProfit - Math.round(main.cost * 0.4));
  });

  it("rejects an unknown business", () => {
    expect(() => generateDataset("tidak-ada", 1)).toThrow();
  });
});
