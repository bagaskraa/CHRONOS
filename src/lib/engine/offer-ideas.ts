import { inPeriod, type Dataset } from "@/lib/domain/types";
import { salesByProduct, unitCosts } from "@/lib/engine/period-result";

export type OfferIdea = {
  id: string;
  kind: "bundle" | "promo";
  name: string;
  /** What one customer gets. The same product twice means two pieces. */
  products: string[];
  normalPrice: number;
  price: number;
  /** Ingredients only. */
  cost: number;
  margin: number;
  /** The promo runs between these hours, the second one not included. Null for a package, which runs all day. */
  hours: { start: number; end: number } | null;
  /** How many a day would bring the profit that the simulation assumes. Null when it assumes none. */
  neededPerDay: number | null;
};

const DAYS_PER_MONTH = 30;
const BUNDLE_DISCOUNTS = [0.1, 0.05];
const PROMO_DISCOUNTS = [0.2, 0.15, 0.1, 0.05];

/** Down to a price people are used to seeing. */
function roundPrice(price: number): number {
  const step = price >= 10_000 ? 500 : 100;
  return Math.floor(price / step) * step;
}

/** The biggest discount that still earns something, or null. */
function discounted(normalPrice: number, cost: number, discounts: number[]): number | null {
  return discounts.map((d) => roundPrice(normalPrice * (1 - d))).find((price) => price > cost && price < normalPrice) ?? null;
}

/**
 * MORPH: up to two packages and one promo made from the shop's own menu. The profit still comes from
 * the assumptions of the simulation, because nobody knows yet how many customers will want this.
 */
export function offerIdeas(dataset: Dataset): OfferIdea[] {
  const { assumptions, current } = dataset;
  const listPrice = new Map(dataset.sales.filter((s) => inPeriod(s.date, current)).map((s) => [s.product, s.unitPrice]));
  const sold = salesByProduct(dataset, current);
  const menu = unitCosts(dataset, current)
    .map(({ product, cost }) => ({ product, cost, price: listPrice.get(product)!, units: sold.get(product)!.quantity }))
    .filter((p) => p.price > p.cost)
    .sort((a, b) => b.units - a.units || a.product.localeCompare(b.product));

  const idea = (id: string, kind: OfferIdea["kind"], name: string, items: typeof menu, hours: OfferIdea["hours"], discounts: number[]): OfferIdea[] => {
    const normalPrice = items.reduce((sum, i) => sum + i.price, 0);
    const cost = items.reduce((sum, i) => sum + i.cost, 0);
    const price = discounted(normalPrice, cost, discounts);
    if (price === null) return [];
    const { revenue, cost: extraCost } = assumptions[kind];
    const assumed = revenue.base - extraCost.base;
    const neededPerDay = assumed > 0 ? Math.ceil(assumed / (price - cost) / DAYS_PER_MONTH) : null;
    return [{ id, kind, name, products: items.map((i) => i.product), normalPrice, price, cost, margin: price - cost, hours, neededPerDay }];
  };
  const pair = (id: string, lead: (typeof menu)[number], partner: (typeof menu)[number] | undefined) =>
    partner ? idea(id, "bundle", `Paket ${lead.product} + ${partner.product}`, [lead, partner], null, BUNDLE_DISCOUNTS) : idea(id, "bundle", `Paket dua ${lead.product}`, [lead, lead], null, BUNDLE_DISCOUNTS);

  const [first, second] = menu;
  if (!first) return [];
  // The best seller brings the people, and the product that earns the most per piece comes along.
  const byMargin = menu.toSorted((a, b) => b.price - b.cost - (a.price - a.cost));
  const partner = byMargin.find((p) => p !== first);
  const other = byMargin.find((p) => p !== second && p !== first && p !== partner);
  const { startHour, endHour } = assumptions.promo;
  return [
    ...pair("paket_1", first, partner),
    ...(second && other ? pair("paket_2", second, other) : []),
    ...idea("promo_1", "promo", `Promo ${first.product} jam ${startHour} sampai ${endHour}`, [first], { start: startHour, end: endHour }, PROMO_DISCOUNTS),
  ];
}
