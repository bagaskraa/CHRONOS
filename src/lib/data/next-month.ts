import { createRandom, split } from "@/lib/data/generate";
import { inPeriod, type Dataset, type Period, type SaleRow } from "@/lib/domain/types";
import { offerIdeas, type OfferIdea } from "@/lib/engine/offer-ideas";
import { computePeriodResult } from "@/lib/engine/period-result";
import { profitWith, RUNNING_LEVERS, withoutRunning, type RunningLever } from "@/lib/engine/reality";

/** `sesuai` lands inside the range of the simulation, and `di_bawah` below it. */
export type Outcome = "sesuai" | "di_bawah";
/** What each running strategy really did to the profit of one example month. */
export type MonthEffects = Partial<Record<RunningLever, { amount: number; offer: OfferIdea | null }>>;

const DAY_MS = 86_400_000;
const PERIOD_DAYS = 30;
const shiftDay = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
const shiftPeriod = ({ start, end }: Period, days: number): Period => ({ start: shiftDay(start, days), end: shiftDay(end, days) });

/** Decides how an example month turns out. The part per strategy adds up to a profit inside or below the range. */
export function drawEffects(before: Dataset, levers: RunningLever[], outcome: Outcome, seed: number): Partial<Record<RunningLever, number>> {
  const random = createRandom(seed);
  const effects: Partial<Record<RunningLever, number>> = {};
  let last = profitWith(before, []);
  const active: RunningLever[] = [];
  for (const lever of RUNNING_LEVERS.filter((l) => levers.includes(l))) {
    active.push(lever);
    const next = profitWith(before, active.map((type) => ({ type })));
    const [low, base, high] = [next.low - last.low, next.base - last.base, next.high - last.high];
    last = next;
    const luck = random() - 0.5;
    const good = base + luck * 0.6 * (luck > 0 ? high - base : base - low);
    const bad = low - 0.4 * Math.max(base - low, Math.abs(base));
    const amount = Math.round(outcome === "sesuai" ? good : bad);
    // A promo can lose money. Throwing away less cannot.
    effects[lever] = lever === "bundle" || lever === "promo" ? amount : Math.max(0, amount);
  }
  return effects;
}

/** Customers who would have come anyway pay less. That is how a promo loses money. */
function giveAway(sales: SaleRow[], loss: number): SaleRow[] {
  const total = sales.reduce((sum, s) => sum + (s.status === "selesai" ? s.quantity * s.unitPrice - s.discount : 0), 0);
  const share = Math.min(1, loss / total);
  return sales.map((s) => (s.status === "selesai" ? { ...s, discount: s.discount + Math.round((s.quantity * s.unitPrice - s.discount) * share) } : s));
}

/** Extra customers for one offer, spread over the month and over the hours in which it runs. */
function sellMore(base: Dataset, period: Period, offer: OfferIdea, profit: number): SaleRow[] {
  const prices = new Map(base.sales.map((s) => [s.product, s.unitPrice]));
  const { start, end } = offer.hours ?? { start: base.openHour, end: base.closeHour };
  const slots = Array.from({ length: PERIOD_DAYS * (end - start) }, (_, i) => ({ date: shiftDay(period.start, i % PERIOD_DAYS), hour: start + (i % (end - start)) }));
  return split(Math.round(profit / offer.margin), slots.map(() => 1)).flatMap((quantity, i) => {
    if (quantity === 0) return [];
    let discount = (offer.normalPrice - offer.price) * quantity;
    return offer.products.map((product): SaleRow => {
      const unitPrice = prices.get(product)!;
      const part = Math.min(discount, unitPrice * quantity);
      discount -= part;
      return { ...slots[i], product, quantity, unitPrice, discount: part, status: "selesai" };
    });
  });
}

/** One month of an example shop: the same as the first one, apart from what the approved strategies changed. */
function month(base: Dataset, index: number, effects: MonthEffects) {
  const days = index * PERIOD_DAYS;
  const period = shiftPeriod(base.current, days);
  const own = <T extends { date: string }>(rows: T[]) => rows.filter((r) => inPeriod(r.date, base.current)).map((r) => ({ ...r, date: shiftDay(r.date, days) }));
  const now = computePeriodResult(base, base.current);
  const ideas = offerIdeas(base);

  let sales = own(base.sales);
  let waste = base.waste && own(base.waste);
  if (effects.reduce_waste && waste && now.wasteCost) {
    const left = 1 - effects.reduce_waste.amount / now.wasteCost;
    waste = waste.map((w) => ({ ...w, quantity: Number((w.quantity * left).toFixed(4)) })).filter((w) => w.quantity > 0);
  }
  if (effects.reduce_discount && now.discount > 0) {
    const left = 1 - effects.reduce_discount.amount / now.discount;
    sales = sales.map((s) => ({ ...s, discount: Math.round(s.discount * left) }));
  }
  for (const lever of ["bundle", "promo"] as const) {
    const effect = effects[lever];
    const offer = effect?.offer ?? ideas.find((i) => i.kind === lever);
    if (!effect || !offer) continue;
    sales = effect.amount < 0 ? giveAway(sales, -effect.amount) : [...sales, ...sellMore(base, period, offer, effect.amount)];
  }
  const costMonth = base.current.end.slice(0, 7);
  return {
    period,
    sales,
    waste,
    purchases: own(base.purchases),
    costs: base.costs.filter((c) => c.period === costMonth).map((c) => ({ ...c, period: period.end.slice(0, 7) })),
  };
}

/** An example business some months later. Without months it is the business itself. The seed decides everything, so it never changes. */
export function monthsLater(base: Dataset, months: MonthEffects[]): Dataset {
  if (months.length === 0) return base;
  const last = month(base, months.length, months.at(-1)!);
  const before = month(base, months.length - 1, months.at(-2) ?? {});
  return {
    ...base,
    previous: before.period,
    current: last.period,
    sales: [...before.sales, ...last.sales].sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour),
    purchases: [...before.purchases, ...last.purchases],
    costs: [...before.costs, ...last.costs],
    waste: before.waste && last.waste && [...before.waste, ...last.waste],
    assumptions: withoutRunning(base.assumptions, RUNNING_LEVERS.filter((l) => months.at(-1)![l])),
  };
}
