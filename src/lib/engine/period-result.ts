import { inPeriod, toBase, type BaseUnit, type Dataset, type Period } from "@/lib/domain/types";

export type IngredientCost = { ingredient: string; usage: number; unit: BaseUnit; cost: number };

export type PeriodResult = {
  period: Period;
  units: number;
  revenue: number;
  /** Already taken off revenue. */
  discount: number;
  ingredientCost: number;
  /** null = waste was not recorded, so profit is an upper bound. */
  wasteCost: number | null;
  fixedCost: number;
  profit: number;
  ingredients: IngredientCost[];
  /** Empty when complete. Otherwise the numbers above must be shown as incomplete. */
  dataGaps: string[];
};

export type ProductSales = Map<string, { quantity: number; revenue: number; discount: number }>;

/** Completed sales per product. Revenue is after discounts. */
export function salesByProduct(dataset: Dataset, period: Period): ProductSales {
  const result: ProductSales = new Map();
  for (const sale of dataset.sales) {
    if (sale.status !== "selesai" || !inPeriod(sale.date, period)) continue;
    const entry = result.get(sale.product) ?? { quantity: 0, revenue: 0, discount: 0 };
    entry.quantity += sale.quantity;
    entry.revenue += sale.quantity * sale.unitPrice - sale.discount;
    entry.discount += sale.discount;
    result.set(sale.product, entry);
  }
  return result;
}

/** Ingredient usage in base units for the given number of portions per product. */
export function ingredientUsage(dataset: Dataset, quantityOf: (product: string) => number) {
  const usage = new Map<string, { usage: number; unit: BaseUnit }>();
  for (const recipe of dataset.recipes) {
    const portion = toBase(recipe.amountPerPortion, recipe.unit);
    const entry = usage.get(recipe.ingredient) ?? { usage: 0, unit: portion.unit };
    entry.usage += portion.quantity * quantityOf(recipe.product);
    usage.set(recipe.ingredient, entry);
  }
  return usage;
}

/**
 * Average purchase price per base unit, including shipping. Without a purchase in the
 * period, the latest earlier purchase date is used. null = never purchased.
 * A null unit means the purchases mix units that cannot be added up, such as ml and pcs.
 */
export function averagePrice(
  dataset: Dataset,
  ingredient: string,
  period: Period,
): { value: number; quantity: number; unit: BaseUnit | null } | null {
  const known = dataset.purchases.filter((p) => p.ingredient === ingredient && p.date <= period.end);
  let rows = known.filter((p) => p.date >= period.start);
  if (rows.length === 0) {
    const latest = known.reduce((max, p) => (p.date > max ? p.date : max), "");
    rows = known.filter((p) => p.date === latest);
  }
  if (rows.length === 0) return null;

  const cost = rows.reduce((sum, p) => sum + p.quantity * p.unitPrice + p.shipping, 0);
  const quantity = rows.reduce((sum, p) => sum + toBase(p.quantity, p.unit).quantity, 0);
  const units = new Set(rows.map((p) => toBase(p.quantity, p.unit).unit));
  return { value: cost / quantity, quantity, unit: units.size === 1 ? [...units][0] : null };
}

/** Price per base unit, or the data gap that prevents using one. */
function priceIn(dataset: Dataset, ingredient: string, unit: BaseUnit, period: Period) {
  const price = averagePrice(dataset, ingredient, period);
  if (price === null) return { value: 0, gap: `harga_bahan:${ingredient}` };
  // Bought per carton but used per ml: guessing the carton size would invent a number.
  if (price.unit !== unit) return { value: 0, gap: `satuan:${ingredient}` };
  return { value: price.value, gap: null };
}

export function computePeriodResult(dataset: Dataset, period: Period): PeriodResult {
  const sales = salesByProduct(dataset, period);
  const gaps = new Set<string>();

  const recipeProducts = new Set(dataset.recipes.map((r) => r.product));
  for (const product of sales.keys()) {
    if (!recipeProducts.has(product)) gaps.add(`resep:${product}`);
  }

  const costOf = (ingredient: string, quantity: number, unit: BaseUnit) => {
    const { value, gap } = priceIn(dataset, ingredient, unit, period);
    if (gap) gaps.add(gap);
    return Math.round(quantity * value);
  };

  const ingredients = [...ingredientUsage(dataset, (product) => sales.get(product)?.quantity ?? 0)]
    .filter(([, { usage }]) => usage > 0)
    .map(([ingredient, { usage, unit }]) => ({ ingredient, usage, unit, cost: costOf(ingredient, usage, unit) }));

  let wasteCost: number | null = null;
  if (dataset.waste === null) {
    gaps.add("limbah");
  } else {
    wasteCost = dataset.waste
      .filter((w) => inPeriod(w.date, period))
      .reduce((sum, w) => {
        const { quantity, unit } = toBase(w.quantity, w.unit);
        return sum + costOf(w.ingredient, quantity, unit);
      }, 0);
  }

  const costs = dataset.costs.filter((c) => c.period === period.end.slice(0, 7));
  if (costs.length === 0) gaps.add("biaya_tetap");

  const totals = [...sales.values()];
  const units = totals.reduce((sum, s) => sum + s.quantity, 0);
  const revenue = totals.reduce((sum, s) => sum + s.revenue, 0);
  const ingredientCost = ingredients.reduce((sum, i) => sum + i.cost, 0);
  const fixedCost = costs.reduce((sum, c) => sum + c.amount, 0);

  return {
    period,
    units,
    revenue,
    discount: totals.reduce((sum, s) => sum + s.discount, 0),
    ingredientCost,
    wasteCost,
    fixedCost,
    profit: revenue - ingredientCost - (wasteCost ?? 0) - fixedCost,
    ingredients,
    dataGaps: [...gaps],
  };
}

/** What each thrown away ingredient cost, the most expensive first. Empty when nothing was recorded or priced. */
export function wasteByIngredient(dataset: Dataset, period: Period): { ingredient: string; cost: number }[] {
  const costs = new Map<string, number>();
  for (const w of dataset.waste?.filter((w) => inPeriod(w.date, period)) ?? []) {
    const { quantity, unit } = toBase(w.quantity, w.unit);
    costs.set(w.ingredient, (costs.get(w.ingredient) ?? 0) + quantity * priceIn(dataset, w.ingredient, unit, period).value);
  }
  return [...costs]
    .map(([ingredient, cost]) => ({ ingredient, cost: Math.round(cost) }))
    .filter((w) => w.cost > 0)
    .sort((a, b) => b.cost - a.cost);
}

/** Net price, ingredient cost, and margin per portion. Products with missing data are left out. */
export function unitCosts(dataset: Dataset, period: Period) {
  return [...salesByProduct(dataset, period)].flatMap(([product, { quantity, revenue }]) => {
    const usage = [...ingredientUsage(dataset, (p) => (p === product ? 1 : 0))].filter(([, u]) => u.usage > 0);
    const costs = usage.map(([ingredient, u]) => {
      const { value, gap } = priceIn(dataset, ingredient, u.unit, period);
      return gap ? NaN : u.usage * value;
    });
    const cost = Math.round(costs.reduce((sum, c) => sum + c, 0));
    if (costs.length === 0 || Number.isNaN(cost)) return [];
    const price = Math.round(revenue / quantity);
    return [{ product, price, cost, margin: price - cost }];
  });
}

/** Monthly revenue needed for zero profit. null when ingredients cost as much as revenue. */
export function breakEvenRevenue(result: PeriodResult): number | null {
  const contribution = result.revenue - result.ingredientCost;
  if (contribution <= 0) return null;
  return Math.ceil(((result.fixedCost + (result.wasteCost ?? 0)) * result.revenue) / contribution);
}
