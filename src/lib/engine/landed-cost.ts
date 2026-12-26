import type { SupplierOffer } from "@/lib/domain/types";

export type UnverifiedField = "ongkir" | "minimum_order" | "masa_simpan";

export type LandedCost = {
  orderQuantity: number;
  goodsCost: number;
  shipping: number | null;
  /** Paid when ordering. */
  cashOut: number;
  leftover: number;
  leftoverUsable: boolean;
  /** Cost carried by one month of use. */
  monthlyCost: number;
  /** true when shipping is unknown, so the real cost is higher. */
  isLowerBound: boolean;
  unverified: UnverifiedField[];
};

const DAYS_PER_MONTH = 30;

/** Real cost of buying from a supplier. `monthlyNeed` uses the offer's own unit. */
export function landedCost(offer: SupplierOffer, monthlyNeed: number): LandedCost {
  if (!(monthlyNeed > 0)) throw new RangeError("monthlyNeed must be above zero");

  const orderQuantity = Math.max(monthlyNeed, offer.minOrder ?? 0);
  const goodsCost = Math.round(orderQuantity * offer.unitPrice);
  const cashOut = goodsCost + (offer.shipping ?? 0);
  const leftover = orderQuantity - monthlyNeed;
  const daysToUseUp = (orderQuantity / monthlyNeed) * DAYS_PER_MONTH;
  const leftoverUsable =
    leftover === 0 || (offer.shelfLifeDays !== null && daysToUseUp <= offer.shelfLifeDays);

  const unverified: UnverifiedField[] = [];
  if (offer.shipping === null) unverified.push("ongkir");
  if (offer.minOrder === null) unverified.push("minimum_order");
  if (offer.shelfLifeDays === null) unverified.push("masa_simpan");

  return {
    orderQuantity,
    goodsCost,
    shipping: offer.shipping,
    cashOut,
    leftover,
    leftoverUsable,
    monthlyCost: leftoverUsable ? Math.round((cashOut * monthlyNeed) / orderQuantity) : cashOut,
    isLowerBound: offer.shipping === null,
    unverified,
  };
}
