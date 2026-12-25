import { ALL_SCENARIOS } from "@/lib/data/all-scenarios";
import { CANCELLED_SHARE, DAILY_NOISE, DAYS_PER_PERIOD, PERIODS, type Scenario } from "@/lib/data/scenario";
import { toBase, type CostRow, type Dataset, type PurchaseRow, type SaleRow, type WasteRow } from "@/lib/domain/types";

export type Overrides = {
  mainPriceIncreasePct?: number;
  withdrawnSupplierId?: string;
  omitWaste?: boolean;
};

export const GENERATOR_VERSION = "1.2.0";

const RESTOCK_DAYS = [0, 7, 14, 21];
const WASTE_DAYS = [6, 13, 20, 27];

/** Mulberry32: a small seeded random number generator, returns values in [0, 1). */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function isWeekend(date: string): boolean {
  return [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());
}

/** Largest remainder method: whole numbers that follow the weights and add up to total. */
export function split(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const exact = weights.map((w) => (total * w) / sum);
  const parts = exact.map(Math.floor);
  const missing = total - parts.reduce((a, b) => a + b, 0);
  exact
    .map((value, index) => ({ index, rest: value - parts[index] }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index)
    .slice(0, missing)
    .forEach(({ index }) => (parts[index] += 1));
  return parts;
}

/** [2, 0, 1] becomes [0, 0, 2]: one entry per unit, holding its slot index. */
function expand(parts: number[]): number[] {
  return parts.flatMap((count, index) => Array<number>(count).fill(index));
}

function shuffle(items: number[], random: () => number): number[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function generateSales(
  scenario: Scenario,
  start: string,
  units: Record<string, number>,
  discountPct: number,
  random: () => number,
): SaleRow[] {
  const { location, events = [] } = scenario;
  const { menu } = scenario.business;
  const dates = Array.from({ length: DAYS_PER_PERIOD }, (_, i) => addDays(start, i));
  const dayWeights = dates.map((date) =>
    events
      .filter((e) => date >= e.start && date <= e.end)
      .reduce(
        (weight, e) => weight * e.factor,
        (isWeekend(date) ? location.weekendWeight : 1) * (1 - DAILY_NOISE + 2 * DAILY_NOISE * random()),
      ),
  );

  const rows = menu.flatMap(({ product, price }): SaleRow[] => {
    const sold = units[product] ?? 0;
    // Daily and hourly totals are both exact; the shuffle only decides how they pair up.
    const days = expand(split(sold, dayWeights));
    const hours = shuffle(expand(split(sold, location.hourWeights)), random);
    const counts = new Map<number, number>();
    days.forEach((day, unit) => {
      const slot = day * 24 + hours[unit];
      counts.set(slot, (counts.get(slot) ?? 0) + 1);
    });
    return [...counts].map(([slot, quantity]) => ({
      date: dates[Math.floor(slot / 24)],
      hour: location.openHour + (slot % 24),
      product,
      quantity,
      unitPrice: price,
      discount: Math.round((quantity * price * discountPct) / 100),
      status: "selesai",
    }));
  });

  const cancelled = Array.from({ length: Math.round(rows.length * CANCELLED_SHARE) }, (): SaleRow => ({
    ...rows[Math.floor(random() * rows.length)],
    quantity: 1,
    discount: 0,
    status: "batal",
  }));

  const menuOrder = new Map(menu.map(({ product }, i) => [product, i]));
  return [...rows, ...cancelled].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.hour - b.hour ||
      menuOrder.get(a.product)! - menuOrder.get(b.product)! ||
      b.status.localeCompare(a.status),
  );
}

export function generateDataset(id: string, seed: number, overrides: Overrides = {}): Dataset {
  const scenario = ALL_SCENARIOS[id];
  if (!scenario) throw new Error(`Unknown scenario: ${id}`);
  const { business } = scenario;
  const random = createRandom(seed);
  const mainIncrease = 1 + (overrides.mainPriceIncreasePct ?? 0) / 100;
  const recipes = business.recipes.filter((r) => r.product in scenario.unitsNow);

  const sales: SaleRow[] = [];
  const purchases: PurchaseRow[] = [];
  const costs: CostRow[] = [];
  const waste: WasteRow[] = [];

  PERIODS.forEach((period, index) => {
    const isCurrent = index === PERIODS.length - 1;
    const units = isCurrent ? scenario.unitsNow : scenario.unitsBefore;
    if (units === null) return;
    sales.push(...generateSales(scenario, period.start, units, isCurrent ? (scenario.discountPctNow ?? 0) : 0, random));

    const prices = (isCurrent ? scenario.pricesNow : scenario.pricesBefore) ?? {};
    const wasteAmounts = (isCurrent ? scenario.waste?.now : scenario.waste?.before) ?? {};

    for (const [ingredient, { unit, price }] of Object.entries(business.ingredients)) {
      const perUnit = toBase(1, unit).quantity;
      const used = recipes
        .filter((r) => r.ingredient === ingredient)
        .reduce((sum, r) => sum + r.amountPerPortion * (units[r.product] ?? 0), 0);
      const wasted = (wasteAmounts[ingredient] ?? 0) * perUnit;
      if (used + wasted === 0) continue;

      const marketPrice = prices[ingredient] ?? price;
      const unitPrice = isCurrent && ingredient === business.mainIngredient ? Math.round(marketPrice * mainIncrease) : marketPrice;
      const supplier = scenario.suppliers.find((s) => s.ingredient === ingredient)?.name ?? "Pemasok Umum";

      split(used + wasted, RESTOCK_DAYS.map(() => 1)).forEach((quantity, i) => {
        if (quantity === 0) return;
        purchases.push({
          date: addDays(period.start, RESTOCK_DAYS[i]),
          ingredient,
          supplier,
          quantity: quantity / perUnit,
          unit,
          unitPrice,
          shipping: 0,
        });
      });

      if (wasted > 0) {
        split(wasted, WASTE_DAYS.map(() => 1)).forEach((quantity, i) => {
          if (quantity === 0) return;
          waste.push({
            date: addDays(period.start, WASTE_DAYS[i]),
            ingredient,
            quantity: quantity / perUnit,
            unit,
            reason: "rusak atau kedaluwarsa",
          });
        });
      }
    }

    for (const [kind, amount] of Object.entries(isCurrent ? scenario.costsNow : scenario.costsBefore)) {
      costs.push({ period: period.end.slice(0, 7), kind, amount });
    }
  });

  return {
    scenarioId: id,
    label: "sintetis",
    businessType: business.type,
    previous: { ...PERIODS[1] },
    current: { ...PERIODS[2] },
    sales,
    recipes: structuredClone(recipes),
    purchases: purchases.sort((a, b) => a.date.localeCompare(b.date)),
    costs,
    waste: overrides.omitWaste || scenario.waste === null ? null : waste.sort((a, b) => a.date.localeCompare(b.date)),
    // A price increase hits the whole market, so every offer for that ingredient goes up.
    suppliers: scenario.suppliers
      .filter((s) => s.id !== overrides.withdrawnSupplierId)
      .map((s) => ({ ...s, unitPrice: s.ingredient === business.mainIngredient ? Math.round(s.unitPrice * mainIncrease) : s.unitPrice })),
    assumptions: structuredClone(scenario.assumptions),
    mainIngredient: business.mainIngredient,
    capacityProducts: business.capacityProducts.filter((product) => product in scenario.unitsNow),
    capacityPerHour: scenario.capacityPerHour,
    openHour: scenario.location.openHour,
    closeHour: scenario.location.openHour + scenario.location.hourWeights.length,
  };
}
