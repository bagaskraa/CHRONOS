import type { Assumptions, Range, RecipeRow, SupplierOffer, Unit } from "@/lib/domain/types";

// Shared building blocks for fictional businesses. Every number is an assumption, not an observation.

/** Opening hours and rhythm of a neighbourhood. */
export type Location = {
  name: string;
  openHour: number;
  /** Share of daily sales per opening hour. Adds up to 100. */
  hourWeights: number[];
  /** Weekend sales relative to a weekday. */
  weekendWeight: number;
};

/** What a kind of business sells and what it needs to make it. */
export type Business = {
  type: string;
  menu: { product: string; price: number }[];
  recipes: RecipeRow[];
  /** Usual price per purchase unit. */
  ingredients: Record<string, { unit: Unit; price: number }>;
  mainIngredient: string;
  /** Products that take staff time. */
  capacityProducts: string[];
};

export type Scenario = {
  name: string;
  owner: string;
  business: Business;
  location: Location;
  /** For people only. It gives away the cause, so never pass it to the agent. */
  story: string;
  targetProfit: number;
  /** Units sold per 30 days. null = the shop was not open yet. */
  unitsBefore: Record<string, number> | null;
  unitsNow: Record<string, number>;
  /** Ingredient prices that differ from the business, per purchase unit. */
  pricesBefore?: Record<string, number>;
  pricesNow?: Record<string, number>;
  /** Discount on every sale in the current period. */
  discountPctNow?: number;
  /** Per 30 days, in the purchase unit. null = the owner does not record waste. */
  waste: { before: Record<string, number>; now: Record<string, number> } | null;
  costsBefore: Record<string, number>;
  costsNow: Record<string, number>;
  capacityPerHour: number;
  suppliers: SupplierOffer[];
  assumptions: Assumptions;
  /** Things that changed how busy the shop was. They move sales between days, not the totals. */
  events?: { start: string; end: string; note: string; factor: number }[];
};

export const PERIODS = [
  { start: "2026-09-25", end: "2026-10-24" },
  { start: "2026-10-25", end: "2026-11-23" },
  { start: "2026-11-24", end: "2026-12-23" },
];
export const DAYS_PER_PERIOD = 30;

export const DAILY_NOISE = 0.1;
export const CANCELLED_SHARE = 0.01;

export function recipe(product: string, amounts: Record<string, [number, Unit]>): RecipeRow[] {
  return Object.entries(amounts).map(([ingredient, [amountPerPortion, unit]]) => ({
    product,
    ingredient,
    amountPerPortion,
    unit,
  }));
}

export const ASSUMPTIONS: Assumptions = {
  bundle: {
    revenue: { low: 4_000_000, base: 7_000_000, high: 9_000_000 },
    cost: { low: 3_000_000, base: 3_000_000, high: 3_000_000 },
    extraUnitsPerDay: 10,
  },
  promo: {
    revenue: { low: 3_000_000, base: 6_000_000, high: 8_000_000 },
    cost: { low: 3_000_000, base: 3_000_000, high: 3_000_000 },
    extraUnitsPerDay: 10,
    startHour: 13,
    endHour: 16,
  },
  bundlePromoOverlap: 1_000_000,
  wasteSaving: { low: 1_000_000, base: 3_000_000, high: 4_000_000 },
  discountSaving: { low: 2_000_000, base: 5_000_000, high: 7_000_000 },
};

/** Strategy effects follow the size of the shop. S1, with 100 million in revenue, is 1. */
export function scaleAssumptions(factor: number): Assumptions {
  const range = (r: Range): Range => ({
    low: Math.round(r.low * factor),
    base: Math.round(r.base * factor),
    high: Math.round(r.high * factor),
  });
  const strategy = <T extends Assumptions["bundle"]>(s: T): T => ({
    ...s,
    revenue: range(s.revenue),
    cost: range(s.cost),
    extraUnitsPerDay: s.extraUnitsPerDay * factor,
  });
  return {
    bundle: strategy(ASSUMPTIONS.bundle),
    promo: strategy(ASSUMPTIONS.promo),
    bundlePromoOverlap: Math.round(ASSUMPTIONS.bundlePromoOverlap * factor),
    wasteSaving: range(ASSUMPTIONS.wasteSaving),
    discountSaving: range(ASSUMPTIONS.discountSaving),
  };
}
