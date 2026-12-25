import { describe, expect, it } from "vitest";
import { ALL_SCENARIOS } from "@/lib/data/all-scenarios";
import { DATA_SEED } from "@/lib/data/data-card";
import { generateDataset } from "@/lib/data/generate";
import { offerIdeas } from "@/lib/engine/offer-ideas";
import { personas } from "@/lib/engine/personas";
import { unitCosts } from "@/lib/engine/period-result";

describe.each(Object.keys(ALL_SCENARIOS))("%s", (id) => {
  const dataset = generateDataset(id, DATA_SEED);
  const products = new Set(dataset.sales.map((s) => s.product));

  it("gets at most three offers that still earn money", () => {
    const ideas = offerIdeas(dataset);
    expect(ideas.length).toBeLessThanOrEqual(3);
    if (unitCosts(dataset, dataset.current).some((p) => p.margin > 0)) expect(ideas.map((i) => i.kind)).toEqual(expect.arrayContaining(["bundle", "promo"]));
    expect(new Set(ideas.map((i) => i.name)).size).toBe(ideas.length);
    for (const i of ideas) {
      expect(i.products.every((p) => products.has(p))).toBe(true);
      expect(i.price).toBeLessThan(i.normalPrice);
      expect(i.margin).toBe(i.price - i.cost);
      expect(i.margin).toBeGreaterThan(0);
      expect(Number.isInteger(i.price)).toBe(true);
      expect(i.neededPerDay === null || i.neededPerDay >= 1).toBe(true);
    }
  });

  it("gets three or four customer groups with facts from the sales", () => {
    const groups = personas(dataset);
    expect(groups.length).toBeGreaterThanOrEqual(3);
    expect(groups.length).toBeLessThanOrEqual(4);
    for (const { basis, hypothesis, test } of groups) {
      expect(basis.shareOfUnits).toBeGreaterThan(0);
      expect(basis.shareOfUnits).toBeLessThanOrEqual(1);
      expect(products.has(basis.favorite)).toBe(true);
      expect(hypothesis).toContain("Mungkin");
      expect(test).not.toBe("");
    }
  });
});

it("has nothing to say about a shop without sales", () => {
  const empty = { ...generateDataset("S1", DATA_SEED), sales: [] };
  expect(personas(empty)).toEqual([]);
  expect(offerIdeas(empty)).toEqual([]);
});
