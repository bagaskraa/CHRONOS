import { describe, expect, it } from "vitest";
import { MILK_SUPPLIERS } from "@/lib/data/scenarios";
import { landedCost } from "@/lib/engine/landed-cost";

const [, B, C] = MILK_SUPPLIERS;

describe("landedCost", () => {
  it("costs only the need when it is above the minimum order", () => {
    expect(landedCost(B, 500)).toEqual({
      orderQuantity: 500, goodsCost: 10_000_000, shipping: 0, cashOut: 10_000_000,
      leftover: 0, leftoverUsable: true, monthlyCost: 10_000_000, isLowerBound: false, unverified: [],
    });
  });

  it("spreads a large minimum order when the leftover keeps", () => {
    expect(landedCost(C, 500)).toMatchObject({ cashOut: 12_950_000, leftover: 200, leftoverUsable: true, monthlyCost: 9_250_000 });
  });

  it.each([30, 41, null])("charges the whole order when shelf life is %s days", (shelfLifeDays) => {
    expect(landedCost({ ...C, shelfLifeDays }, 500)).toMatchObject({ leftoverUsable: false, monthlyCost: 12_950_000 });
  });

  it("keeps the leftover when it is used up exactly within the shelf life", () => {
    expect(landedCost({ ...C, shelfLifeDays: 42 }, 500).leftoverUsable).toBe(true);
  });

  it("adds shipping", () => {
    expect(landedCost({ ...B, shipping: 250_000 }, 500)).toMatchObject({ cashOut: 10_250_000, monthlyCost: 10_250_000 });
  });

  it("marks unknown fields instead of treating them as zero", () => {
    expect(landedCost({ ...B, shipping: null }, 500)).toMatchObject({ shipping: null, isLowerBound: true, unverified: ["ongkir"] });
    expect(landedCost({ ...B, minOrder: null, shelfLifeDays: null }, 500).unverified).toEqual(["minimum_order", "masa_simpan"]);
  });

  it("rejects a need of zero", () => {
    expect(() => landedCost(B, 0)).toThrow();
  });
});
