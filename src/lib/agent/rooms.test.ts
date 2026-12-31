import { describe, expect, it } from "vitest";
import { rulePlanner } from "@/lib/agent/rule-planner";
import { runAgent } from "@/lib/agent/run";
import { generateDataset } from "@/lib/data/generate";
import type { SupplierOffer } from "@/lib/domain/types";
import { catalogSearch } from "@/lib/suppliers/catalog";

const s1 = generateDataset("S1", 1);
const strategy = () => runAgent({ dataset: s1, goal: "Naikkan laba jadi Rp25 juta", model: rulePlanner(), searchSuppliers: catalogSearch(s1) });

describe("the supplier room without AI", () => {
  const compare = async (keep: (offer: SupplierOffer) => boolean = () => true) => {
    const search = catalogSearch(s1);
    const result = await runAgent({
      dataset: s1, module: "doppelganger", ingredient: "susu", goal: "Cari pemasok yang lebih murah", model: rulePlanner(),
      searchSuppliers: async (...args) => {
        const found = await search(...args);
        return { ...found, offers: found.offers.filter(keep) };
      },
    });
    return result.status === "jawaban" ? result.answer : result.status;
  };

  it("recommends the supplier that the strategy room proposes", async () => {
    const proposed = await strategy();
    expect(proposed).toMatchObject({ proposal: { action: { supplierName: "Pemasok B" } } });
    expect(await compare()).toContain("Pemasok B paling cocok, dengan perkiraan biaya Rp10.000.000");
  });
  it("says why the cheapest one is not recommended", async () => {
    expect(await compare()).toContain("Pemasok C lebih murah per bulan (Rp9.250.000), tapi minimal pembeliannya melebihi kebutuhanmu");
  });
  it("does not call a supplier suitable when its minimum is too much", async () => {
    const answer = await compare((offer) => offer.name === "Pemasok C");
    expect(answer).not.toContain("paling cocok");
    expect(answer).toContain("Pemasok C");
    expect(answer).toContain("melebihi kebutuhanmu");
  });
});

describe("the risk room without AI", () => {
  it("takes the higher profit when two strategies are equally strong at their worst", async () => {
    const source = await strategy();
    const worst = Math.max(...source.tested.map((b) => b.worstCase));
    const tied = source.tested.filter((b) => b.worstCase === worst);
    expect(tied.length).toBeGreaterThan(1);
    const result = await runAgent({
      dataset: s1, module: "domino", goal: "Uji risikonya", targetProfit: 25_000_000, model: rulePlanner(), searchSuppliers: catalogSearch(s1),
      revision: { cause: "asumsi_berubah", branches: source.tested.map(({ name, levers }) => ({ name, levers })), offers: source.offers, previousAction: null },
    });
    expect(result).toMatchObject({ status: "jawaban", answer: expect.stringMatching(/Rp26\.000\.000 dan mencapai target/) });
  });
});
