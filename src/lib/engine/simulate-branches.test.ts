import { describe, expect, it } from "vitest";
import { generateDataset } from "@/lib/data/generate";
import type { Assumptions } from "@/lib/domain/types";
import { simulateBranches, type BranchInput } from "@/lib/engine/simulate-branches";

const s1 = generateDataset("S1", 1);
const targetProfit = 25_000_000;

const supplierB = { type: "switch_supplier", supplierId: "B" } as const;
const A: BranchInput = { id: "A", name: "Ganti pemasok", levers: [supplierB] };
const B: BranchInput = { id: "B", name: "Paket", levers: [{ type: "bundle" }] };
const C: BranchInput = { id: "C", name: "Promo", levers: [{ type: "promo" }] };
const D: BranchInput = {
  id: "D",
  name: "Gabungan",
  levers: [supplierB, { type: "reduce_waste" }, { type: "bundle" }, { type: "promo" }],
};

const run = (branches: BranchInput[], dataset = s1, assumptions?: Assumptions) =>
  simulateBranches({ dataset, targetProfit, branches, assumptions });
const withWasteSaving = (low: number, base: number, high: number): Assumptions => ({
  ...s1.assumptions,
  wasteSaving: { low, base, high },
});

describe("simulateBranches on S1", () => {
  it("reproduces the case study", () => {
    const { baselineProfit, branches } = run([A, B, C, D]);
    expect(baselineProfit).toBe(15_000_000);
    expect(branches.map((b) => [b.id, b.profit.base, b.meetsTarget, b.certain])).toEqual([
      ["A", 17_000_000, false, true],
      ["B", 19_000_000, false, true],
      ["C", 18_000_000, false, true],
      ["D", 26_000_000, true, true],
    ]);
    expect(branches[3]).toMatchObject({ revenueDelta: 12_000_000, costDelta: 1_000_000 });
  });

  it("gives a low and high profit from the assumptions", () => {
    expect(run([D]).branches[0].profit).toEqual({ low: 18_000_000, base: 26_000_000, high: 31_000_000 });
  });

  it("drops below the target when waste savings shrink to 1 million", () => {
    const [branch] = run([D], s1, withWasteSaving(500_000, 1_000_000, 1_500_000)).branches;
    expect(branch.profit.base).toBe(24_000_000);
    expect(branch.meetsTarget).toBe(false);
  });

  it("caps waste savings at the recorded waste", () => {
    const [branch] = run([{ ...D, levers: [{ type: "reduce_waste" }] }], s1, withWasteSaving(1_000_000, 9_000_000, 9_000_000)).branches;
    expect(branch.profit).toEqual({ low: 16_000_000, base: 20_000_000, high: 20_000_000 });
  });

  it("wins back discounts, but never more than were given", () => {
    const levers: BranchInput[] = [{ id: "A", name: "Diskon", levers: [{ type: "reduce_discount" }] }];
    const gain = (dataset: typeof s1, discountSaving: Assumptions["discountSaving"]) => {
      const { baselineProfit, branches } = run(levers, dataset, { ...dataset.assumptions, discountSaving });
      return branches[0].profit.base - baselineProfit;
    };
    const saving = { low: 1, base: 2_000_000, high: 900_000_000 };
    expect(gain(s1, saving)).toBe(0);
    const discounted = { ...s1, sales: s1.sales.map((sale) => ({ ...sale, discount: Math.round(sale.quantity * sale.unitPrice * 0.1) })) };
    const given = discounted.sales.filter((x) => x.status === "selesai" && x.date >= s1.current.start).reduce((sum, x) => sum + x.discount, 0);
    expect(gain(discounted, saving)).toBe(2_000_000);
    expect(gain(discounted, { low: 1, base: 900_000_000, high: 900_000_000 })).toBe(given);
  });

  it("runs three stress tests on the baseline and on every branch", () => {
    const { baselineStress, branches } = run([D]);
    expect(branches[0].stress).toEqual([
      { kind: "pemasok_mundur", profit: 24_000_000, meetsTarget: false, servedShare: 1 },
      { kind: "harga_bahan_naik", profit: 22_000_000, meetsTarget: false, servedShare: 1 },
      { kind: "permintaan_melonjak", profit: 26_000_000, meetsTarget: true, servedShare: 1 },
    ]);
    expect(baselineStress.map((s) => s.profit)).toEqual([15_000_000, 10_200_000, 15_000_000]);
  });
});

describe("simulateBranches with incomplete data", () => {
  it("counts no waste saving and judges by the low estimate when waste was not recorded", () => {
    const { baselineProfit, branches } = run([A, D], generateDataset("S1", 1, { omitWaste: true }));
    expect(baselineProfit).toBe(20_000_000);
    // The baseline has no waste cost, so a waste saving on top of it would be invented profit.
    expect(branches[1]).toMatchObject({
      certain: false,
      dataGaps: ["limbah"],
      profit: { low: 22_000_000, base: 28_000_000, high: 32_000_000 },
      meetsTarget: false,
    });
    // The overstated baseline affects every branch, not only the one that reduces waste.
    expect(branches[0]).toMatchObject({ certain: false, dataGaps: ["limbah"] });
  });

  it("treats a supplier without a minimum order as fully known", () => {
    const stay: BranchInput = { ...A, levers: [{ type: "switch_supplier", supplierId: "A" }] };
    expect(run([stay]).branches[0]).toMatchObject({ certain: true, dataGaps: [], profit: { base: 15_000_000 } });
  });

  it("flags unverified supplier fields", () => {
    const suppliers = s1.suppliers.map((s) => ({ ...s, shipping: null }));
    expect(run([A, B], { ...s1, suppliers }).branches.map((b) => [b.certain, b.dataGaps])).toEqual([
      [false, ["ongkir:B"]],
      [true, []],
    ]);
  });
});

describe("simulateBranches capacity", () => {
  it("serves only part of the extra demand when S3 is busy", () => {
    const [branch] = run([B], generateDataset("S3", 1)).branches;
    expect(branch.profit.base).toBe(27_640_000 + 4_000_000);

    const surge = branch.stress.find((s) => s.kind === "permintaan_melonjak")!;
    expect(surge.servedShare).toBeCloseTo(5 / 13, 10);
    expect(surge.profit).toBe(27_640_000 + Math.round((7_000_000 * 5) / 13) - Math.round((3_000_000 * 5) / 13));
  });

  it("does not let bundle and promo use the same free capacity twice", () => {
    // 10 promo cups over 3 hours plus 10 bundle cups over 13 hours, with room for 1 extra cup per hour.
    const promoHour = (4100 / 30) * 0.04;
    const dataset = { ...s1, capacityPerHour: promoHour + 1 };
    const alone = stressShare(run([C], dataset));
    const both = stressShare(run([{ ...D, levers: [{ type: "bundle" }, { type: "promo" }] }], dataset));
    expect(alone).toBeCloseTo(3 / 10, 2);
    expect(both).toBeCloseTo(3 / 20, 2);
  });
});

function stressShare(result: ReturnType<typeof simulateBranches>) {
  return result.branches[0].stress.find((s) => s.kind === "pemasok_mundur")!.servedShare;
}

describe("simulateBranches validation", () => {
  it.each<[string, BranchInput[]]>([
    ["no branches", []],
    ["five branches", [A, B, C, D, { ...A, id: "E" }]],
    ["duplicate branch ids", [A, A]],
    ["the same lever twice", [{ ...B, levers: [{ type: "bundle" }, { type: "bundle" }] }]],
    ["an unknown supplier", [{ ...A, levers: [{ type: "switch_supplier", supplierId: "Z" }] }]],
  ])("rejects %s", (_name, branches) => {
    expect(() => run(branches)).toThrow();
  });

  it("rejects a supplier that does not meet the specification", () => {
    const suppliers = s1.suppliers.map((s) => ({ ...s, meetsSpec: false }));
    expect(() => run([A], { ...s1, suppliers })).toThrow();
  });
});
