import { describe, expect, it } from "vitest";
import { rangeSchema, saleRowSchema, toBase } from "@/lib/domain/types";

describe("toBase", () => {
  it.each([
    [500, "L", { quantity: 500_000, unit: "ml" }],
    [1.5, "kg", { quantity: 1_500, unit: "g" }],
    [2, "pcs", { quantity: 2, unit: "pcs" }],
  ] as const)("converts %s %s", (quantity, unit, expected) => {
    expect(toBase(quantity, unit)).toEqual(expected);
  });
});

describe("saleRowSchema", () => {
  const row = {
    date: "2026-12-01",
    hour: 9,
    product: "Latte",
    quantity: 1,
    unitPrice: 25_000,
    discount: 0,
    status: "selesai",
  };

  it("accepts a valid row", () => {
    expect(saleRowSchema.parse(row)).toEqual(row);
  });

  it.each([
    ["fractional rupiah", { unitPrice: 0.5 }],
    ["hour 24", { hour: 24 }],
    ["negative quantity", { quantity: -1 }],
    ["unknown field", { extra: 1 }],
    ["impossible date", { date: "2026-02-30" }],
  ])("rejects %s", (_name, change) => {
    expect(saleRowSchema.safeParse({ ...row, ...change }).success).toBe(false);
  });
});

describe("rangeSchema", () => {
  it("rejects a low value above the base value", () => {
    expect(rangeSchema.safeParse({ low: 2, base: 1, high: 3 }).success).toBe(false);
  });
});
