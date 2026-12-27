import { describe, expect, it } from "vitest";
import { business, delta, fixed, ingredientPriceMissing, initialProfit, money, scale, time } from "./format";

describe("workspace figures", () => {
  it("distinguishes an unrecorded cost from a zero expense", () => {
    expect(money(null)).toBe("Belum dicatat");
    expect(money(0)).toBe("Rp0");
    expect(money(-500_000)).toBe("−Rp500.000");
    expect(fixed({ fixedCost: 0, dataGaps: [{ code: "biaya_tetap", message: "" }] })).toBeNull();
    expect(fixed({ fixedCost: 0, dataGaps: [] })).toBe(0);
  });

  it("only marks the ingredient that lacks a usable purchase price", () => {
    const data = { dataGaps: [{ code: "harga_bahan:susu", message: "" }, { code: "satuan:gula", message: "" }] };
    expect(ingredientPriceMissing(data, "susu")).toBe(true);
    expect(ingredientPriceMissing(data, "gula")).toBe(true);
    expect(ingredientPriceMissing(data, "kopi")).toBe(false);
  });

  it("keeps the same baseline for savings and added revenue in S1", () => {
    expect(initialProfit({ profit: { base: 17_000_000 }, costDelta: -2_000_000, revenueDelta: 0 })).toBe(15_000_000);
    expect(initialProfit({ profit: { base: 19_000_000 }, costDelta: 3_000_000, revenueDelta: 7_000_000 })).toBe(15_000_000);
  });

  it("uses a shared zero for gains and losses, including an empty period", () => {
    const plot = scale([-10, 10, 30]);
    expect(plot.position(0)).toBe(25);
    expect(plot.bar(0, -10)).toEqual({ left: "0%", width: "25%" });
    expect(plot.bar(0, 30)).toEqual({ left: "25%", width: "75%" });
    expect(scale([0]).bar(0, 0)).toEqual({ left: "0%", width: "0%" });
  });

  it("does not divide by zero or invert the change from a loss", () => {
    expect(delta(15_000_000, 16_485_500)).toBe("-9%");
    expect(delta(50_000, 0)).toBe("+Rp50.000");
    expect(delta(-50, -100)).toBe("+50%");
  });

  it("labels Jakarta dates and removes only a matching scenario code", () => {
    expect(time("2026-12-26T17:30:00Z")).toMatch(/27 Des 2026.*00.30 WIB/);
    expect(business({ id: "S1", name: "S1 Kedai Kopi Sehat" })).toBe("Kedai Kopi Sehat");
    expect(business({ id: "S1", name: "S10 Kedai Kopi" })).toBe("S10 Kedai Kopi");
  });
});
