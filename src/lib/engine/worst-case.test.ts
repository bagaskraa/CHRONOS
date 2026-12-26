import { describe, expect, it } from "vitest";
import { ALL_SCENARIOS } from "@/lib/data/all-scenarios";
import { generateDataset } from "@/lib/data/generate";
import { datasetSchema, type Dataset } from "@/lib/domain/types";
import { investigateMargin } from "@/lib/engine/investigate-margin";
import { breakEvenRevenue, computePeriodResult, unitCosts } from "@/lib/engine/period-result";
import { simulateBranches, type Lever } from "@/lib/engine/simulate-branches";

const s1 = generateDataset("S1", 1);
const switchTo = (supplierId: string): Lever => ({ type: "switch_supplier", supplierId });
const simulate = (dataset: Dataset, levers: Lever[], targetProfit = 25_000_000) =>
  simulateBranches({ dataset, targetProfit, branches: [{ id: "X", name: "X", levers }] }).branches[0];
const now = (dataset: Dataset) => computePeriodResult(dataset, dataset.current);

describe("everything goes wrong at once", () => {
  it("reports one worst case: weak sales effects, supplier gone, and milk up 40 percent", () => {
    const levers: Lever[] = [switchTo("B"), { type: "reduce_waste" }, { type: "bundle" }, { type: "promo" }];
    // 15 profit + (4 + 3 - 1) revenue - 6 cost + 1 waste saving - 4.8 dearer milk = 11.2 million.
    expect(simulate(s1, levers).worstCase).toBe(11_200_000);
  });

  it("can end in a loss, and says so", () => {
    expect(simulate(generateDataset("S11", 1), [{ type: "bundle" }]).worstCase).toBeLessThan(-6_000_000);
  });

  it("adds nothing when the staff is already full", () => {
    const branch = simulate({ ...s1, capacityPerHour: 1 }, [{ type: "bundle" }, { type: "promo" }]);
    expect(branch).toMatchObject({ revenueDelta: 0, costDelta: 0, profit: { base: 15_000_000 } });
    expect(branch.stress.every((s) => s.servedShare === 0)).toBe(true);
  });

  it("does not sell promo items while the shop is closed", () => {
    const promo = { ...s1.assumptions.promo, startHour: 20, endHour: 22 };
    const branch = simulate({ ...s1, assumptions: { ...s1.assumptions, promo } }, [{ type: "promo" }]);
    expect(branch.revenueDelta).toBe(3_000_000);
  });

  it("never claims an impossible target", () => {
    expect(simulate(s1, [{ type: "bundle" }], 1_000_000_000_000).meetsTarget).toBe(false);
  });
});

describe("no useful sales", () => {
  it.each<[string, Dataset["sales"]]>([
    ["no sales at all", []],
    ["only cancelled sales", s1.sales.map((s) => ({ ...s, status: "batal" as const }))],
  ])("%s: the loss equals fixed costs and waste", (_name, sales) => {
    const dataset = { ...s1, sales };
    expect(now(dataset)).toMatchObject({ units: 0, revenue: 0, ingredientCost: 0, profit: -46_760_000 });
    expect(unitCosts(dataset, dataset.current)).toEqual([]);
    expect(breakEvenRevenue(now(dataset))).toBeNull();
    expect(investigateMargin(dataset)).toMatchObject({ comparable: false, topCauses: [] });
  });

  it("handles sales that stop completely this month", () => {
    const result = investigateMargin({ ...s1, sales: s1.sales.filter((s) => s.date < s1.current.start) });
    expect(result.topCauses[0].kind).toBe("volume");
    expect(result.effects.reduce((sum, e) => sum + e.effect, 0)).toBe(result.change);
  });

  it("handles giving everything away for free", () => {
    const free = { ...s1, sales: s1.sales.map((s) => ({ ...s, unitPrice: 0 })) };
    expect(now(free).profit).toBe(-85_000_000);
    expect(breakEvenRevenue(now(free))).toBeNull();
  });
});

describe("units that do not match", () => {
  const inCartons = (rows: Dataset["purchases"]) =>
    rows.map((p) => (p.ingredient === "susu" ? { ...p, unit: "pcs" as const } : p));

  it("flags milk bought per carton but used per ml, instead of guessing", () => {
    const dataset = { ...s1, purchases: inCartons(s1.purchases) };
    expect(now(dataset).dataGaps).toEqual(["satuan:susu"]);
    expect(investigateMargin(dataset)).toMatchObject({ comparable: false, dataGaps: ["satuan:susu"] });
    expect(unitCosts(dataset, dataset.current).map((u) => u.product)).toEqual(["Americano", "Roti Bakar"]);
  });

  it("flags waste recorded in another unit", () => {
    const waste = s1.waste!.map((w) => (w.ingredient === "kopi" ? { ...w, unit: "L" as const } : w));
    expect(now({ ...s1, waste }).dataGaps).toEqual(["satuan:kopi"]);
  });

  it("rejects a supplier who sells in another unit", () => {
    const suppliers = s1.suppliers.map((s) => ({ ...s, unit: "pcs" as const }));
    expect(() => simulate({ ...s1, suppliers }, [switchTo("B")])).toThrow(/unit/);
  });
});

describe("broken input is rejected at the door", () => {
  const { sales, purchases } = s1;
  it.each<[string, Partial<Record<keyof Dataset, unknown>>]>([
    ["discount above the price", { sales: [{ ...sales[0], discount: 10_000_000 }] }],
    ["price as text", { sales: [{ ...sales[0], unitPrice: "20.000" }] }],
    ["infinite quantity", { purchases: [{ ...purchases[0], quantity: Infinity }] }],
    ["not a number", { capacityPerHour: NaN }],
    ["money beyond safe integers", { costs: [{ period: "2026-12", kind: "sewa", amount: 1e20 }] }],
    ["day-first date", { sales: [{ ...sales[0], date: "24-12-2026" }] }],
    ["period that ends before it starts", { current: { start: "2026-12-23", end: "2026-11-24" } }],
    ["overlapping periods", { previous: { start: "2026-11-01", end: "2026-11-30" } }],
    ["shop that closes before it opens", { openHour: 21, closeHour: 8 }],
    ["promo that ends before it starts", { assumptions: { ...s1.assumptions, promo: { ...s1.assumptions.promo, startHour: 16, endHour: 13 } } }],
  ])("%s", (_name, change) => {
    expect(datasetSchema.safeParse(s1).success).toBe(true);
    expect(datasetSchema.safeParse({ ...s1, ...change }).success).toBe(false);
  });
});

describe("every business, every strategy", () => {
  it.each(Object.keys(ALL_SCENARIOS))("%s keeps the numbers consistent", (id) => {
    const dataset = generateDataset(id, 7);
    const valid = dataset.suppliers.filter((s) => s.meetsSpec);
    const extras: Lever[][] = [[], [{ type: "reduce_waste" }], [{ type: "bundle" }], [{ type: "reduce_waste" }, { type: "bundle" }, { type: "promo" }]];
    for (const supplier of valid) {
      for (const extra of extras) {
        const branch = simulate(dataset, [switchTo(supplier.id), ...extra], 0);
        const { low, base, high } = branch.profit;
        const numbers = [low, base, high, branch.worstCase, branch.revenueDelta, branch.costDelta, ...branch.stress.map((s) => s.profit)];
        expect(numbers.every(Number.isSafeInteger)).toBe(true);
        expect(low).toBeLessThanOrEqual(base);
        expect(base).toBeLessThanOrEqual(high);
        expect(branch.worstCase).toBeLessThanOrEqual(low);
        expect(branch.certain).toBe(branch.dataGaps.length === 0);
        for (const s of branch.stress) {
          expect(s.servedShare).toBeGreaterThanOrEqual(0);
          expect(s.servedShare).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});
