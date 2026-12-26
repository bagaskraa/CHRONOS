import { describe, expect, it } from "vitest";
import { getDemo } from "./demo";

describe("landing page demo", () => {
  const demo = getDemo();

  it("starts with the S1 offer, profit and target", () => {
    expect(demo.baselineProfit).toBe(15_000_000);
    expect(demo.targetProfit).toBe(25_000_000);
    expect(demo.quotes[demo.initial]).toEqual({
      unitPrice: 20_000,
      profits: [17_000_000, 19_000_000, 18_000_000, 26_000_000],
    });
  });

  it("applies the new price to the two strategies that buy 500 L from B", () => {
    expect(demo.quotes).toHaveLength(25);
    demo.quotes.forEach(({ unitPrice, profits }, index) => {
      expect(unitPrice).toBe(16_000 + index * 500);
      const saving = (24_000 - unitPrice) * 500;
      expect(profits).toEqual([15_000_000 + saving, 19_000_000, 18_000_000, 24_000_000 + saving]);
    });
  });
});
