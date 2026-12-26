import { describe, expect, it } from "vitest";
import { changeAssumptions, assumptionChangesSchema } from "@/lib/domain/assumptions";
import { assumptionsSchema } from "@/lib/domain/types";
import { ASSUMPTIONS } from "@/lib/data/scenario";

describe("changeAssumptions", () => {
  it("moves the whole range along with the base value", () => {
    const changed = changeAssumptions(ASSUMPTIONS, [{ field: "wasteSaving", value: 1_000_000 }]);
    expect(changed.wasteSaving).toEqual({ low: 333_333, base: 1_000_000, high: 1_333_333 });
    expect(changed.bundle).toEqual(ASSUMPTIONS.bundle);
    expect(ASSUMPTIONS.wasteSaving.base).toBe(3_000_000);
  });

  it("changes nested and plain amounts", () => {
    const changed = changeAssumptions(ASSUMPTIONS, [{ field: "promo.revenue", value: 0 }, { field: "bundlePromoOverlap", value: 5 }]);
    expect(changed.promo.revenue).toEqual({ low: 0, base: 0, high: 0 });
    expect(changed.bundlePromoOverlap).toBe(5);
    expect(assumptionsSchema.safeParse(changed).success).toBe(true);
  });

  it("can raise a range that was zero", () => {
    const zero = changeAssumptions(ASSUMPTIONS, [{ field: "wasteSaving", value: 0 }]);
    expect(changeAssumptions(zero, [{ field: "wasteSaving", value: 7 }]).wasteSaving).toEqual({ low: 7, base: 7, high: 7 });
  });

  it.each([
    [[]],
    [[{ field: "wasteSaving", value: -1 }]],
    [[{ field: "wasteSaving", value: 1.5 }]],
    [[{ field: "wasteSaving", value: 1e15 }]],
    [[{ field: "__proto__", value: 1 }]],
    [[{ field: "wasteSaving", value: 1 }, { field: "wasteSaving", value: 2 }]],
    [[{ field: "wasteSaving", value: 1, extra: true }]],
  ])("refuses %j", (changes) => {
    expect(assumptionChangesSchema.safeParse(changes).success).toBe(false);
  });
});
