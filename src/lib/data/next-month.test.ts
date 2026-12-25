import { describe, expect, it } from "vitest";
import { ALL_SCENARIOS } from "@/lib/data/all-scenarios";
import { DATA_SEED } from "@/lib/data/data-card";
import { generateDataset } from "@/lib/data/generate";
import { drawEffects, monthsLater, type MonthEffects, type Outcome } from "@/lib/data/next-month";
import { datasetSchema, type Dataset } from "@/lib/domain/types";
import { offerIdeas } from "@/lib/engine/offer-ideas";
import { computePeriodResult } from "@/lib/engine/period-result";
import { compareWithPlan, profitWith, RUNNING_LEVERS, withoutRunning, type RunningLever } from "@/lib/engine/reality";

const profit = (d: Dataset) => computePeriodResult(d, d.current).profit;
const at = "2027-01-23T00:00:00.000Z";
/** Lives through one more month and compares it with what the simulation expected. */
function next(base: Dataset, months: MonthEffects[], levers: RunningLever[], outcome: Outcome) {
  const before = monthsLater(base, months);
  const drawn = drawEffects(before, levers, outcome, 7);
  const effects: MonthEffects = { ...months.at(-1) };
  for (const lever of levers) effects[lever] = { amount: drawn[lever]!, offer: null };
  const after = monthsLater(base, [...months, effects]);
  return { effects, after, report: compareWithPlan({ before, after, levers, problem: null, at }) };
}
const usable = (base: Dataset) => {
  const ideas = offerIdeas(base);
  return RUNNING_LEVERS.filter((l) => {
    if ((l === "bundle" || l === "promo") && !ideas.some((i) => i.kind === l)) return false;
    return profitWith(base, [{ type: l }]).base > profit(base);
  });
};

describe.each(Object.keys(ALL_SCENARIOS))("one month later in %s", (id) => {
  const base = generateDataset(id, DATA_SEED);
  const isComplete = computePeriodResult(base, base.current).dataGaps.length === 0;

  it("stays the same when nothing was approved", () => {
    const { after, report } = next(base, [], [], "sesuai");
    expect(profit(after)).toBe(profit(base));
    expect(after.current.start > base.current.end).toBe(true);
    expect(report).toMatchObject({ verdict: "tanpa_tindakan_baru", expected: null, outside: 0 });
    expect(datasetSchema.safeParse(after).error).toBeUndefined();
  });

  it("lands inside or below the range, as asked", () => {
    const levers = usable(base);
    for (const chosen of [levers, ...levers.map((l) => [l])]) {
      for (const outcome of ["sesuai", "di_bawah"] as const) {
        const { after, report } = next(base, [], chosen, outcome);
        expect(report.verdict, `${chosen} ${outcome}`).toBe(isComplete ? outcome : "belum_bisa_dinilai");
        expect(datasetSchema.safeParse(after).error).toBeUndefined();
        // A strategy that already runs cannot be counted twice.
        expect(profitWith(after, chosen.map((type) => ({ type }))).base).toBe(profit(after));
      }
    }
  });
});

describe("several months", () => {
  const base = generateDataset("S1", DATA_SEED);
  it("keeps a running promo, ends a stopped one, and judges only what is new", () => {
    const one = next(base, [], ["bundle"], "sesuai");
    const two = next(base, [one.effects], ["promo"], "di_bawah");
    expect(two.report).toMatchObject({ levers: ["promo"], verdict: "di_bawah", before: { profit: profit(one.after) } });
    const three = next(base, [one.effects, { bundle: one.effects.bundle }], [], "sesuai");
    expect(profit(three.after)).toBe(profit(one.after));
    const four = next(base, [one.effects, {}], [], "sesuai");
    expect(profit(four.after)).toBe(15_000_000);
    expect(monthsLater(base, [one.effects, two.effects])).toEqual(monthsLater(base, [one.effects, two.effects]));
  });

  it("takes the shared customers off whichever starts second", () => {
    const { promo, bundlePromoOverlap } = withoutRunning(base.assumptions, ["bundle"]);
    expect(promo.revenue.base).toBe(base.assumptions.promo.revenue.base - base.assumptions.bundlePromoOverlap);
    expect(bundlePromoOverlap).toBe(0);
    expect(withoutRunning(base.assumptions, [])).toEqual(base.assumptions);
  });
});

describe("a fair comparison", () => {
  const base = generateDataset("S1", DATA_SEED);
  const good = next(base, [], ["bundle"], "sesuai");
  const judge = (change: (d: Dataset) => Dataset) => compareWithPlan({ before: base, after: change(good.after), levers: ["bundle"], problem: null, at });

  it("does not blame the promo for expensive milk or a higher rent", () => {
    const { start } = good.after.current;
    const milk = judge((d) => ({ ...d, purchases: d.purchases.map((p) => (p.ingredient === "susu" && p.date >= start ? { ...p, unitPrice: p.unitPrice * 2 } : p)) }));
    expect(milk).toMatchObject({ verdict: "sesuai", advice: "lanjutkan" });
    expect(milk.outside).toBeLessThan(-5_000_000);
    const rent = judge((d) => ({ ...d, costs: d.costs.map((c, i) => (i === d.costs.length - 1 ? { ...c, amount: c.amount + 9_000_000 } : c)) }));
    expect(rent).toMatchObject({ verdict: "sesuai", outside: -9_000_000 });
  });
  it("says when it cannot judge", () => {
    expect(judge((d) => ({ ...d, waste: null }))).toMatchObject({ verdict: "belum_bisa_dinilai", advice: "tunggu_data" });
    expect(compareWithPlan({ before: base, after: good.after, levers: ["bundle"], problem: "Promonya baru jalan.", at }).message).toContain("Promonya baru jalan.");
  });
});
