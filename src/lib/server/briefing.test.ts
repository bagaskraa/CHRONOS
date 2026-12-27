import { describe, expect, it } from "vitest";
import { parseTargetProfit } from "@/lib/agent/goal";
import { ALL_SCENARIOS } from "@/lib/data/all-scenarios";
import { investigateMargin } from "@/lib/engine/investigate-margin";
import { briefingOf } from "@/lib/server/briefing";
import { exampleDataset, type Business } from "@/lib/server/business";
import { scenarioItem } from "@/lib/server/twin";

const example = (id: string): Business => ({ item: scenarioItem(id), dataset: exampleDataset(id), measured: [], report: null });

describe("the first message", () => {
  it.each(Object.keys(ALL_SCENARIOS))("fits the numbers of %s", (id) => {
    const business = example(id);
    const { change, comparable, topCauses } = investigateMargin(business.dataset);
    const first = briefingOf(business, []);
    if (first.status === "laba_turun") {
      expect(change).toBeLessThan(0);
      expect(first.causes[0].kind).toBe(topCauses[0].kind);
    } else {
      expect(first.causes).toEqual([]);
      if (comparable) expect(change).toBeGreaterThanOrEqual(0);
    }
    expect(first.status === "rugi").toBe(first.profit < 0 && first.status !== "laba_turun");
    for (const text of [first.headline, ...first.causes.map((c) => c.message)]) expect(text).not.toMatch(/NaN|undefined|null|Infinity|_/);
    if (first.goal) {
      expect(first.goal.targetProfit ?? Infinity).toBeGreaterThan(first.profit);
      expect(parseTargetProfit(first.goal.text)).toBe(first.goal.targetProfit);
    }
  });

  it.each([
    ["S4", "bahan_mahal", "Dugaanmu cocok dengan data. Harga kopi naik"],
    ["S2", "pembeli_sepi", "Dugaanmu cocok dengan data. Jumlah terjual turun"],
    ["S5", "banyak_terbuang", "Dugaanmu cocok dengan data. Nilai bahan terbuang naik"],
    ["S4", "banyak_terbuang", "Dugaanmu ada benarnya. Nilai bahan terbuang naik"],
    ["S1", "pembeli_sepi", "Dugaanmu tidak terlihat sebagai penyebab utama di data. Jumlah terjual"],
    ["S3", "pembeli_sepi", "Laba tidak turun berarti"],
    ["S9", "banyak_terbuang", "Dugaanmu belum bisa dicek, karena bahan terbuang"],
    ["S10", "bahan_mahal", "Dugaanmu belum bisa dicek, karena data untuk"],
  ] as const)("holds the hunch against the data: %s, %s", (id, worry, start) => {
    expect(briefingOf(example(id), [], worry).hunch).toMatch(new RegExp(`^${start}`));
  });

  it("says nothing about a hunch that nobody had", () => {
    expect(briefingOf(example("S1"), []).hunch).toBeNull();
    expect(briefingOf(example("S1"), [], "tidak_tahu").hunch).toBeNull();
  });

  it("promises nothing when prices are missing", () => {
    const business = example("S1");
    const dataset = { ...business.dataset, costs: [] };
    expect(briefingOf({ ...business, dataset }, [])).toMatchObject({ status: "data_kurang", causes: [], goal: null });
  });

  it("says that the profit is uncertain when waste was not recorded", () => {
    expect(briefingOf(example("S9"), []).headline).toContain("belum dicatat");
  });

  it("asks for the amount when a business without a target loses money", () => {
    const business = example("S10");
    const first = briefingOf({ ...business, item: { ...business.item, targetProfit: null } }, []);
    expect(first).toMatchObject({ status: "rugi", goal: { targetProfit: null } });
  });
});
