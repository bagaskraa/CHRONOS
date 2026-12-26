import { describe, expect, it } from "vitest";
import { calculateBranchProfit } from "@/lib/engine/branch-profit";

const baselineProfit = 15_000_000;

// Reference numbers: docs/OVERVIEW.md 3.4 and docs/PRD.md 15.
describe("calculateBranchProfit", () => {
  it.each([
    ["baseline", 0, 0, 15_000_000],
    ["A: supplier B", 0, -2_000_000, 17_000_000],
    ["B: bundles", 7_000_000, 3_000_000, 19_000_000],
    ["C: off-peak promo", 6_000_000, 3_000_000, 18_000_000],
    ["D: combined", 12_000_000, 1_000_000, 26_000_000],
    ["D with waste saving cut to 1M", 12_000_000, 3_000_000, 24_000_000],
  ])("%s", (_name, revenueDelta, costDelta, expected) => {
    expect(
      calculateBranchProfit({ baselineProfit, revenueDelta, costDelta }),
    ).toBe(expected);
  });

  it("rejects fractional rupiah", () => {
    expect(() =>
      calculateBranchProfit({ baselineProfit, revenueDelta: 0.5, costDelta: 0 }),
    ).toThrow();
  });

  it("rejects unknown fields", () => {
    const input = { baselineProfit, revenueDelta: 0, costDelta: 0, extra: 1 };
    expect(() => calculateBranchProfit(input)).toThrow();
  });
});
