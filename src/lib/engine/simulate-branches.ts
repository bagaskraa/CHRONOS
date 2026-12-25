import { z } from "zod";
import { inPeriod, toBase, type Assumptions, type Dataset, type Range } from "@/lib/domain/types";
import { calculateBranchProfit } from "@/lib/engine/branch-profit";
import { landedCost } from "@/lib/engine/landed-cost";
import { computePeriodResult, type PeriodResult } from "@/lib/engine/period-result";

export const leverSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("switch_supplier"), supplierId: z.string().min(1) }),
  z.strictObject({ type: z.literal("reduce_waste") }),
  z.strictObject({ type: z.literal("bundle") }),
  z.strictObject({ type: z.literal("promo") }),
  z.strictObject({ type: z.literal("reduce_discount") }),
]);

const isUnique = (values: string[]) => new Set(values).size === values.length;

export const branchInputSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  levers: z
    .array(leverSchema)
    .min(1)
    .refine((levers) => isUnique(levers.map((l) => l.type)), { error: "A lever can be used once per branch" }),
});

export const branchesSchema = z
  .array(branchInputSchema)
  .min(1)
  .max(4)
  .refine((branches) => isUnique(branches.map((b) => b.id)), { error: "Branch ids must be unique" });

export type Lever = z.infer<typeof leverSchema>;
export type BranchInput = z.infer<typeof branchInputSchema>;
export type StressKind = "pemasok_mundur" | "harga_bahan_naik" | "permintaan_melonjak";
export type StressResult = {
  kind: StressKind;
  profit: number;
  meetsTarget: boolean;
  /** Share of the extra demand from bundle and promo that the staff can serve. */
  servedShare: number;
};
export type BranchResult = {
  id: string;
  name: string;
  revenueDelta: number;
  costDelta: number;
  profit: Range;
  /** Judged by the base estimate, or by the low one when `certain` is false. */
  meetsTarget: boolean;
  certain: boolean;
  assumptionsUsed: string[];
  dataGaps: string[];
  stress: StressResult[];
  /** Everything goes wrong: low strategy effects, the new supplier is gone, and the price shock. */
  worstCase: number;
};

export const PRICE_SHOCK = 0.4;
export const DEMAND_SURGE = 1.5;

/** Changes to the normal situation. A surge only takes up capacity; its own revenue is not counted. */
type Conditions = { priceShock: number; demandFactor: number };
const NORMAL: Conditions = { priceShock: 0, demandFactor: 1 };

type Estimate = { profit: Range; revenueDelta: number; costDelta: number; servedShare: number };
type Context = { dataset: Dataset; assumptions: Assumptions; baseline: PeriodResult; unitsPerHour: number[] };

/** Average units sold per hour of the day in the current period, for products that use capacity. */
function averageUnitsPerHour(dataset: Dataset): number[] {
  const products = new Set(dataset.capacityProducts);
  const { start, end } = dataset.current;
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
  const units = Array<number>(24).fill(0);
  for (const sale of dataset.sales) {
    if (sale.status === "selesai" && products.has(sale.product) && inPeriod(sale.date, dataset.current)) {
      units[sale.hour] += sale.quantity / days;
    }
  }
  return units;
}

/** How much of the bundle and promo demand fits in the free capacity. Shared hours are split pro rata. */
function servedShares({ dataset, assumptions, unitsPerHour }: Context, levers: Lever[], demandFactor: number) {
  const { bundle, promo } = assumptions;
  const has = (type: Lever["type"]) => levers.some((l) => l.type === type);
  const bundlePerHour = has("bundle") ? bundle.extraUnitsPerDay / (dataset.closeHour - dataset.openHour) : 0;
  const promoPerHour = has("promo") ? promo.extraUnitsPerDay / (promo.endHour - promo.startHour) : 0;

  const served = { bundle: 0, promo: 0 };
  for (let hour = dataset.openHour; hour < dataset.closeHour; hour++) {
    const fromBundle = bundlePerHour;
    const fromPromo = hour >= promo.startHour && hour < promo.endHour ? promoPerHour : 0;
    const extra = fromBundle + fromPromo;
    if (extra === 0) continue;
    const room = Math.max(0, dataset.capacityPerHour - unitsPerHour[hour] * demandFactor);
    const fits = Math.min(1, room / extra);
    served.bundle += fromBundle * fits;
    served.promo += fromPromo * fits;
  }

  // Summing hourly fractions can land a hair under 1, which would shave off a few rupiah.
  const share = (value: number, total: number) => (total === 0 ? 1 : Math.min(1, Number((value / total).toFixed(12))));
  const bundleUnits = has("bundle") ? bundle.extraUnitsPerDay : 0;
  const promoUnits = has("promo") ? promo.extraUnitsPerDay : 0;
  return {
    bundle: share(served.bundle, bundleUnits),
    promo: share(served.promo, promoUnits),
    total: share(served.bundle + served.promo, bundleUnits + promoUnits),
  };
}

function findSupplier(dataset: Dataset, supplierId: string) {
  const offer = dataset.suppliers.find((s) => s.id === supplierId);
  if (!offer) throw new Error(`Unknown supplier: ${supplierId}`);
  if (!offer.meetsSpec) throw new Error(`Supplier does not meet the specification: ${supplierId}`);
  return offer;
}

/** Monthly cost change from switching supplier, against today's price for the same ingredient. */
function supplierCost({ dataset, baseline }: Context, supplierId: string, priceFactor: number) {
  const offer = findSupplier(dataset, supplierId);
  const current = baseline.ingredients.find((i) => i.ingredient === offer.ingredient);
  if (!current) throw new Error(`Ingredient is not used in the current period: ${offer.ingredient}`);
  const offerUnit = toBase(1, offer.unit);
  if (offerUnit.unit !== current.unit) throw new Error(`Supplier sells in another unit: ${supplierId}`);
  const need = current.usage / offerUnit.quantity;
  const shocked = { ...offer, unitPrice: Math.round(offer.unitPrice * priceFactor) };
  return { ingredient: offer.ingredient, currentCost: current.cost, ...landedCost(shocked, need) };
}

function estimate(context: Context, levers: Lever[], { priceShock, demandFactor }: Conditions): Estimate {
  const { assumptions, baseline } = context;
  const share = servedShares(context, levers, demandFactor);
  const switchLever = levers.find((l) => l.type === "switch_supplier");

  // The price shock applies to whichever price the branch pays: today's, or the new supplier's.
  const shockedCost = baseline.ingredients.find((i) => i.ingredient === context.dataset.mainIngredient)?.cost ?? 0;
  let fixedDelta = Math.round(shockedCost * priceShock);
  if (switchLever) {
    const supplier = findSupplier(context.dataset, switchLever.supplierId);
    const isShocked = supplier.ingredient === context.dataset.mainIngredient;
    const cost = supplierCost(context, supplier.id, isShocked ? 1 + priceShock : 1);
    fixedDelta = (isShocked ? 0 : fixedDelta) + cost.monthlyCost - cost.currentCost;
  }

  /** `revenue` and `cost` pick opposite ends of the range, so low is the worst case. */
  const deltas = (revenueEnd: keyof Range, costEnd: keyof Range) => {
    let revenueDelta = 0;
    let costDelta = fixedDelta;
    for (const { type } of levers) {
      if (type === "bundle" || type === "promo") {
        revenueDelta += Math.round(assumptions[type].revenue[revenueEnd] * share[type]);
        costDelta += Math.round(assumptions[type].cost[costEnd] * share[type]);
      }
      if (type === "reduce_waste") {
        // Unrecorded waste is not in the baseline either, so there is nothing to save yet.
        costDelta -= Math.min(assumptions.wasteSaving[revenueEnd], baseline.wasteCost ?? 0);
      }
      if (type === "reduce_discount") {
        // Nobody can win back more than the discounts they actually gave.
        revenueDelta += Math.min(assumptions.discountSaving[revenueEnd], baseline.discount);
      }
    }
    if (levers.some((l) => l.type === "bundle") && levers.some((l) => l.type === "promo")) {
      revenueDelta -= Math.round(assumptions.bundlePromoOverlap * Math.min(share.bundle, share.promo));
    }
    return { revenueDelta, costDelta };
  };

  const profitOf = (delta: { revenueDelta: number; costDelta: number }) =>
    calculateBranchProfit({ baselineProfit: baseline.profit, ...delta });
  const base = deltas("base", "base");
  return {
    ...base,
    profit: { low: profitOf(deltas("low", "high")), base: profitOf(base), high: profitOf(deltas("high", "low")) },
    servedShare: share.total,
  };
}

/** DOMINO: the same branch under three disruptions. */
function runStress(context: Context, levers: Lever[], targetProfit: number, certain: boolean): StressResult[] {
  const cases: [StressKind, Lever[], Conditions][] = [
    ["pemasok_mundur", levers.filter((l) => l.type !== "switch_supplier"), NORMAL],
    ["harga_bahan_naik", levers, { ...NORMAL, priceShock: PRICE_SHOCK }],
    ["permintaan_melonjak", levers, { ...NORMAL, demandFactor: DEMAND_SURGE }],
  ];
  return cases.map(([kind, activeLevers, conditions]) => {
    const { profit, servedShare } = estimate(context, activeLevers, conditions);
    return { kind, profit: profit.base, meetsTarget: (certain ? profit.base : profit.low) >= targetProfit, servedShare };
  });
}

function worstCase(context: Context, levers: Lever[]): number {
  const withoutSwitch = levers.filter((l) => l.type !== "switch_supplier");
  // Losing a supplier that was more expensive is no loss, so take the lowest of both.
  return Math.min(
    ...[levers, withoutSwitch].flatMap((active) =>
      [0, PRICE_SHOCK].map((priceShock) => estimate(context, active, { ...NORMAL, priceShock }).profit.low),
    ),
  );
}

const ASSUMPTIONS_BY_LEVER: Record<Lever["type"], string[]> = {
  switch_supplier: [],
  reduce_waste: ["wasteSaving"],
  bundle: ["bundle"],
  promo: ["promo"],
  reduce_discount: ["discountSaving"],
};

/** CHRONOS and DOMINO: monthly profit per strategy, each with three stress tests. */
export function simulateBranches(input: {
  dataset: Dataset;
  targetProfit: number;
  branches: BranchInput[];
  /** Replaces the dataset assumptions, for example after the owner edits them. */
  assumptions?: Assumptions;
}): { baselineProfit: number; baselineStress: StressResult[]; branches: BranchResult[] } {
  const { dataset, targetProfit } = input;
  const branches = branchesSchema.parse(input.branches);
  const baseline = computePeriodResult(dataset, dataset.current);
  const context: Context = {
    dataset,
    baseline,
    assumptions: input.assumptions ?? dataset.assumptions,
    unitsPerHour: averageUnitsPerHour(dataset),
  };

  const results = branches.map(({ id, name, levers }): BranchResult => {
    const dataGaps = [...baseline.dataGaps];
    for (const lever of levers) {
      if (lever.type !== "switch_supplier") continue;
      const { unverified } = supplierCost(context, lever.supplierId, 1);
      dataGaps.push(...unverified.map((field) => `${field}:${lever.supplierId}`));
    }
    const certain = dataGaps.length === 0;
    const { profit, revenueDelta, costDelta } = estimate(context, levers, NORMAL);

    const assumptionsUsed = levers.flatMap((l) => ASSUMPTIONS_BY_LEVER[l.type]);
    if (assumptionsUsed.includes("bundle") && assumptionsUsed.includes("promo")) {
      assumptionsUsed.push("bundlePromoOverlap");
    }

    return {
      id,
      name,
      revenueDelta,
      costDelta,
      profit,
      meetsTarget: (certain ? profit.base : profit.low) >= targetProfit,
      certain,
      assumptionsUsed,
      dataGaps,
      stress: runStress(context, levers, targetProfit, certain),
      worstCase: worstCase(context, levers),
    };
  });

  return {
    baselineProfit: baseline.profit,
    baselineStress: runStress(context, [], targetProfit, baseline.dataGaps.length === 0),
    branches: results,
  };
}
