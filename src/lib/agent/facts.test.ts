import { describe, expect, it } from "vitest";
import { FactStore } from "@/lib/agent/facts";

const facts = new FactStore(["Beras 5 kg", "Pemasok 2"]);
facts.add("branch_a.profit", 26_000_000);
facts.add("profit.change", -1_485_500);

describe("FactStore", () => {
  it("replaces references with formatted rupiah", () => {
    expect(facts.render("Laba bisa {{branch_a.profit}}, berubah {{ profit.change }}.")).toEqual({
      ok: true,
      text: "Laba bisa Rp26.000.000, berubah -Rp1.485.500.",
    });
  });

  it("allows numbers that are part of a known name", () => {
    expect(facts.render("Beli Beras 5 kg dari Pemasok 2.").ok).toBe(true);
  });

  it.each([
    ["an unknown reference", "Laba {{branch_z.profit}}"],
    ["a number typed by the model", "Laba naik 26 juta"],
    ["an amount in words", "Laba naik dua puluh juta"],
    ["a percentage", "Naik sepuluh persen"],
    ["a broken reference", "Laba {{branch_a.profit"],
    ["empty text", "  "],
  ])("rejects %s", (_name, text) => {
    expect(facts.render(text).ok).toBe(false);
  });

  it("does not repeat the currency or the minus around an amount", () => {
    const facts = new FactStore();
    facts.add("a", 156_000);
    facts.add("b", -1_500_000);
    expect(facts.render("Sampel Rp{{a}}, laba turun sekitar {{b}}, jadi {{b}}.")).toEqual({ ok: true, text: "Sampel Rp156.000, laba turun sekitar Rp1.500.000, jadi -Rp1.500.000." });
  });
});
