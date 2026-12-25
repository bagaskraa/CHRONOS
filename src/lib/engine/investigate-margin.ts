import type { Dataset } from "@/lib/domain/types";
import { averagePrice, computePeriodResult, ingredientUsage, salesByProduct } from "@/lib/engine/period-result";

export type CauseKind = "volume" | "bauran_menu" | "harga_jual" | "harga_bahan" | "limbah" | "biaya_tetap";

/** A negative effect lowered profit. */
export type Cause = { kind: CauseKind; ingredient?: string; effect: number };

export type MarginInvestigation = {
  /** false when the previous period has no sales or either period misses prices, recipes, or fixed costs. */
  comparable: boolean;
  previousProfit: number;
  currentProfit: number;
  change: number;
  /** Always adds up to `change`. */
  effects: Cause[];
  /** Up to three effects that lowered profit the most. */
  topCauses: Cause[];
  dataGaps: string[];
};

/**
 * BLACKBOX: explains a profit change by replacing one factor at a time, going from the
 * previous period to the current one. Each effect is the profit difference of its step.
 */
export function investigateMargin(dataset: Dataset): MarginInvestigation {
  const before = computePeriodResult(dataset, dataset.previous);
  const now = computePeriodResult(dataset, dataset.current);
  // Without earlier sales there is no previous period, so nothing is missing from it.
  const dataGaps = [...new Set([...(before.units === 0 ? [] : before.dataGaps), ...now.dataGaps])];
  const summary = {
    previousProfit: before.profit,
    currentProfit: now.profit,
    change: now.profit - before.profit,
    dataGaps,
  };

  if (before.units === 0 || dataGaps.some((gap) => gap !== "limbah")) {
    return { ...summary, comparable: false, effects: [], topCauses: [] };
  }

  const salesBefore = salesByProduct(dataset, dataset.previous);
  const salesNow = salesByProduct(dataset, dataset.current);
  const products = [...new Set([...salesBefore.keys(), ...salesNow.keys()])];
  const priceBefore = (product: string) => {
    // A product that is new this period has no old price, so its price effect is zero.
    const sales = salesBefore.get(product) ?? salesNow.get(product)!;
    return sales.revenue / sales.quantity;
  };

  const volumeRatio = now.units / before.units;
  let quantityOf = (product: string) => salesBefore.get(product)?.quantity ?? 0;
  let revenue = before.revenue;
  let wasteCost = before.wasteCost ?? 0;
  let fixedCost = before.fixedCost;
  const prices = new Map<string, number>();
  for (const ingredient of new Set(dataset.recipes.map((r) => r.ingredient))) {
    const price = averagePrice(dataset, ingredient, dataset.previous) ?? averagePrice(dataset, ingredient, dataset.current);
    if (price) prices.set(ingredient, price.value);
  }

  // Rounds per ingredient like computePeriodResult, so the first and last step match it exactly.
  const profit = () => {
    let ingredientCost = 0;
    for (const [ingredient, { usage }] of ingredientUsage(dataset, quantityOf)) {
      ingredientCost += Math.round(usage * (prices.get(ingredient) ?? 0));
    }
    return Math.round(revenue) - ingredientCost - wasteCost - fixedCost;
  };

  const effects: Cause[] = [];
  let last = profit();
  const record = (cause: Omit<Cause, "effect">) => {
    const next = profit();
    effects.push({ ...cause, effect: next - last });
    last = next;
  };

  quantityOf = (product) => (salesBefore.get(product)?.quantity ?? 0) * volumeRatio;
  revenue = before.revenue * volumeRatio;
  record({ kind: "volume" });

  quantityOf = (product) => salesNow.get(product)?.quantity ?? 0;
  revenue = products.reduce((sum, product) => sum + quantityOf(product) * priceBefore(product), 0);
  record({ kind: "bauran_menu" });

  revenue = now.revenue;
  record({ kind: "harga_jual" });

  for (const ingredient of prices.keys()) {
    prices.set(ingredient, averagePrice(dataset, ingredient, dataset.current)!.value);
    record({ kind: "harga_bahan", ingredient });
  }

  if (dataset.waste !== null) {
    wasteCost = now.wasteCost ?? 0;
    record({ kind: "limbah" });
  }

  fixedCost = now.fixedCost;
  record({ kind: "biaya_tetap" });

  const topCauses = effects
    .filter((e) => e.effect < 0)
    .sort((a, b) => a.effect - b.effect)
    .slice(0, 3);

  return { ...summary, comparable: true, effects, topCauses };
}
