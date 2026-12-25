import { describe, expect, it } from "vitest";
import { generateDataset } from "@/lib/data/generate";
import { SCENARIO_IDS, SCENARIOS, type ScenarioId } from "@/lib/data/scenarios";
import { datasetSchema } from "@/lib/domain/types";
import { investigateMargin } from "@/lib/engine/investigate-margin";
import { landedCost } from "@/lib/engine/landed-cost";
import { computePeriodResult } from "@/lib/engine/period-result";
import { simulateBranches, type Lever } from "@/lib/engine/simulate-branches";

const investigate = (id: ScenarioId) => investigateMargin(generateDataset(id, 1));

function bestCase(id: ScenarioId, levers: Lever[]) {
  return simulateBranches({
    dataset: generateDataset(id, 1),
    targetProfit: SCENARIOS[id].targetProfit,
    branches: [{ id: "X", name: "X", levers }],
  }).branches[0];
}

describe("scenarios", () => {
  it("has twelve shops, all valid", () => {
    expect(SCENARIO_IDS).toHaveLength(12);
    for (const id of SCENARIO_IDS) {
      expect(datasetSchema.safeParse(generateDataset(id, 1)).error, id).toBeUndefined();
    }
  });

  it("asks for more profit than the shop makes today", () => {
    for (const id of SCENARIO_IDS) {
      const dataset = generateDataset(id, 1);
      expect(SCENARIOS[id].targetProfit, id).toBeGreaterThan(computePeriodResult(dataset, dataset.current).profit);
    }
  });

  // Each shop has a different main problem, so the agent has to take a different route.
  it.each([
    ["S1", "harga_bahan", "susu"],
    ["S2", "volume", undefined],
    ["S4", "harga_bahan", "kopi"],
    ["S5", "limbah", undefined],
    ["S6", "harga_jual", undefined],
    ["S7", "biaya_tetap", undefined],
    ["S8", "bauran_menu", undefined],
    ["S9", "volume", undefined],
    ["S11", "volume", undefined],
  ] as const)("%s: main cause is %s %s", (id, kind, ingredient) => {
    const [top] = investigate(id).topCauses;
    expect(top.kind).toBe(kind);
    expect(top.ingredient).toBe(ingredient);
  });

  it("S3 has no problem to explain: profit went up", () => {
    expect(investigate("S3")).toMatchObject({ comparable: true, topCauses: [] });
    expect(investigate("S3").change).toBeGreaterThan(0);
  });

  it("S6 sells more but earns less", () => {
    const { current, previous } = generateDataset("S6", 1);
    const now = computePeriodResult(generateDataset("S6", 1), current);
    const before = computePeriodResult(generateDataset("S6", 1), previous);
    expect(now.units).toBeGreaterThan(before.units);
    expect(now.profit).toBeLessThan(before.profit);
  });

  it("S9 did not record waste", () => {
    expect(investigate("S9").dataGaps).toEqual(["limbah"]);
  });

  it("S10 just opened, so there is nothing to compare with and nothing missing", () => {
    expect(investigate("S10")).toMatchObject({ comparable: false, topCauses: [], dataGaps: [] });
  });

  it("S11 cannot reach its target even with every strategy", () => {
    const branch = bestCase("S11", [
      { type: "switch_supplier", supplierId: "B" }, { type: "reduce_waste" }, { type: "bundle" }, { type: "promo" },
    ]);
    expect(branch.meetsTarget).toBe(false);
    expect(branch.profit.high).toBeLessThan(SCENARIOS.S11.targetProfit);
  });

  it("S12 has three different causes at once", () => {
    const { topCauses } = investigate("S12");
    expect(new Set(topCauses.map((c) => c.ingredient ?? c.kind)).size).toBe(3);
    expect(topCauses.map((c) => c.kind)).toContain("harga_bahan");
  });
});

describe("suppliers", () => {
  const s4 = generateDataset("S4", 1);
  const beans = (id: string) => s4.suppliers.find((s) => s.id === id)!;
  const need = computePeriodResult(s4, s4.current).ingredients.find((i) => i.ingredient === "kopi")!.usage / 1000;

  it("has a bean supplier that looks cheapest but goes stale before it is used up", () => {
    const trap = landedCost(beans("KC"), need);
    expect(beans("KC").unitPrice).toBeLessThan(beans("KB").unitPrice);
    expect(trap.leftoverUsable).toBe(false);
    expect(trap.monthlyCost).toBeGreaterThan(landedCost(beans("KB"), need).monthlyCost);
  });

  it("has a supplier with the wrong specification and one with unknown shipping", () => {
    expect(() => bestCase("S4", [{ type: "switch_supplier", supplierId: "KD" }])).toThrow();
    expect(bestCase("S9", [{ type: "switch_supplier", supplierId: "D" }]).dataGaps).toContain("ongkir:D");
  });
});

describe("daily life in the shops", () => {
  const cupsPerDay = (id: ScenarioId, wanted: (date: string) => boolean) => {
    const { sales, current } = generateDataset(id, 1);
    const rows = sales.filter((s) => s.date >= current.start && s.status === "selesai" && wanted(s.date));
    return rows.reduce((sum, s) => sum + s.quantity, 0) / new Set(rows.map((s) => s.date)).size;
  };
  const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());

  it("is quiet at the weekend near offices", () => {
    expect(cupsPerDay("S4", isWeekend)).toBeLessThan(cupsPerDay("S4", (d) => !isWeekend(d)) / 2);
  });

  it("drops once the campus holiday starts", () => {
    expect(cupsPerDay("S11", (d) => d >= "2026-12-14")).toBeLessThan(cupsPerDay("S11", (d) => d < "2026-12-14") / 2);
  });

  it("keeps sales inside each shop's opening hours", () => {
    for (const id of SCENARIO_IDS) {
      const { sales, openHour, closeHour } = generateDataset(id, 1);
      expect(sales.every((s) => s.hour >= openHour && s.hour < closeHour), id).toBe(true);
    }
  });
});
