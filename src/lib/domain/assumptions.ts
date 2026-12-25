import { z } from "zod";
import type { Assumptions, Range } from "@/lib/domain/types";

const FIELDS = ["bundle.revenue", "bundle.cost", "promo.revenue", "promo.cost", "bundlePromoOverlap", "wasteSaving", "discountSaving"] as const;
const MAX_AMOUNT = 100_000_000_000;

/** What the owner may change on screen: one monthly rupiah amount per assumption. */
export const assumptionChangesSchema = z
  .array(z.strictObject({ field: z.enum(FIELDS), value: z.int().min(0).max(MAX_AMOUNT) }))
  .min(1)
  .max(FIELDS.length)
  .refine((changes) => new Set(changes.map((c) => c.field)).size === changes.length, { error: "Change each assumption once" });

export type AssumptionChange = z.infer<typeof assumptionChangesSchema>[number];

/** The low and high estimates keep their distance to the base, in proportion. */
function moveRange(range: Range, base: number): Range {
  if (range.base === 0) return { low: base, base, high: base };
  const factor = base / range.base;
  return { low: Math.round(range.low * factor), base, high: Math.round(range.high * factor) };
}

export function changeAssumptions(assumptions: Assumptions, changes: AssumptionChange[]): Assumptions {
  const next = structuredClone(assumptions);
  for (const { field, value } of changes) {
    switch (field) {
      case "bundle.revenue": next.bundle.revenue = moveRange(next.bundle.revenue, value); break;
      case "bundle.cost": next.bundle.cost = moveRange(next.bundle.cost, value); break;
      case "promo.revenue": next.promo.revenue = moveRange(next.promo.revenue, value); break;
      case "promo.cost": next.promo.cost = moveRange(next.promo.cost, value); break;
      case "bundlePromoOverlap": next.bundlePromoOverlap = value; break;
      case "wasteSaving": next.wasteSaving = moveRange(next.wasteSaving, value); break;
      case "discountSaving": next.discountSaving = moveRange(next.discountSaving, value); break;
    }
  }
  return next;
}
