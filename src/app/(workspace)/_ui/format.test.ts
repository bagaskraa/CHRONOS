import { describe, expect, it } from "vitest";
import { amountIn, business, delta, fixed, groupAmount, ingredientPriceMissing, initialProfit, label, minus, money, scale, shopName, time } from "./format";

describe("workspace figures", () => {
  it("distinguishes an unrecorded cost from a zero expense", () => {
    expect(money(null)).toBe("Belum dicatat");
    expect(money(0)).toBe("Rp0");
    expect(money(-500_000)).toBe("−Rp500.000");
    expect(fixed({ fixedCost: 0, dataGaps: [{ code: "biaya_tetap", message: "" }] })).toBeNull();
    expect(fixed({ fixedCost: 0, dataGaps: [] })).toBe(0);
  });

  it("writes a loss from the engine the same way as its own amounts", () => {
    expect(minus("-Rp1.485.500")).toBe(money(-1_485_500));
    expect(minus("Rp15.000.000")).toBe("Rp15.000.000");
    expect(minus("Rp1 - Rp2")).toBe("Rp1 - Rp2");
  });

  it("groups an amount while it is typed and keeps the caret behind the same digit", () => {
    expect(groupAmount("25000000")).toEqual({ value: "25.000.000", caret: 10 });
    expect(groupAmount("1.2345", 6)).toEqual({ value: "12.345", caret: 6 });
    // A digit typed after the 2 of 25.000: the caret follows it over the moved dot.
    expect(groupAmount("295.000", 2)).toEqual({ value: "295.000", caret: 2 });
    expect(groupAmount("1295.000", 2)).toEqual({ value: "1.295.000", caret: 3 });
    // One digit deleted at the end. The rest is not cents.
    expect(groupAmount("25.000.00")).toEqual({ value: "2.500.000", caret: 9 });
    expect(groupAmount("250.00")).toEqual({ value: "25.000", caret: 6 });
    expect(groupAmount("")).toEqual({ value: "", caret: 0 });
    expect(groupAmount("007").value).toBe("7");
    expect(groupAmount("0").value).toBe("0");
  });

  it("reads a pasted amount without its currency or cents", () => {
    for (const text of ["Rp25.000.000,00", "Rp 25.000.000", "25000000.00", "25,000,000", "25000000,5"]) {
      expect(groupAmount(text).value).toBe("25.000.000");
    }
  });

  it("gives the form the amount behind the dots", () => {
    const form = new FormData();
    form.set("target", "25.000.000");
    form.set("kosong", "");
    expect(amountIn(form, "target")).toBe(25_000_000);
    expect(amountIn(form, "kosong")).toBe(0);
    expect(amountIn(form, "tidak_ada")).toBe(0);
  });

  it("explains a mail service that is not set up instead of showing its code", () => {
    expect(label("tidak_diatur")).toBe("Layanan belum diatur");
    expect(label("PO-0001")).toBe("PO-0001");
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

it("names a sample as one, and keeps a minus sign next to its amount inside a sentence", () => {
  const shop = (id: string, name: string, dataCard: object) => shopName({ scenario: { id, name }, dataCard } as Parameters<typeof shopName>[0]);
  expect(shop("S1", "S1 Kedai Kopi Sehat", { seed: 1 })).toBe("Contoh · Kedai Kopi Sehat");
  expect(shop("u1", "Kedai Rina", {})).toBe("Kedai Rina");
  expect(minus("Dampak -Rp1.500.000, lalu -Rp2")).toBe("Dampak −Rp1.500.000, lalu −Rp2");
});
