import { z } from "zod";

// Shared contract between the data, engine, agent, and UI code.
// Money is integer rupiah. Rates of usage are stored in base units (ml, g, pcs).

const money = z.int().nonnegative();
const amount = z.number().positive();
const day = z.iso.date();
const id = z.string().min(1).max(60);
/**
 * Names travel from uploads and web pages into the prompt and onto the screen. So they are
 * short, hold no sentence or markup, and need two letters: a name made of digits would let
 * the agent write that number.
 */
const name = z
  .string()
  .max(60)
  .regex(/^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N} _,()&'’/+%-]|[.:](?!\s))*\.?$/u, { error: "Name has characters that are not allowed" })
  .regex(/\p{L}.*\p{L}/u, { error: "Name needs at least two letters" });
export { name as nameSchema };

export const unitSchema = z.enum(["L", "ml", "kg", "g", "pcs"]);

/** Inclusive on both ends. */
export const periodSchema = z
  .strictObject({ start: day, end: day })
  .refine((p) => p.start <= p.end, { error: "Period must not end before it starts" });

export const saleRowSchema = z
  .strictObject({
    date: day,
    hour: z.int().min(0).max(23),
    product: name,
    quantity: z.int().positive(),
    unitPrice: money,
    /** Total discount for the row, not per unit. */
    discount: money,
    status: z.enum(["selesai", "batal"]),
  })
  .refine((s) => s.discount <= s.quantity * s.unitPrice, { error: "Discount must not exceed the price" });

export const recipeRowSchema = z.strictObject({
  product: name,
  ingredient: name,
  amountPerPortion: amount,
  unit: unitSchema,
});

export const purchaseRowSchema = z.strictObject({
  date: day,
  ingredient: name,
  supplier: name,
  quantity: amount,
  unit: unitSchema,
  unitPrice: money,
  shipping: money,
});

export const costRowSchema = z.strictObject({
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  kind: name,
  amount: money,
});

export const wasteRowSchema = z.strictObject({
  date: day,
  ingredient: name,
  quantity: amount,
  unit: unitSchema,
  reason: z.string(),
});

/** A null field means "not found", never zero. A minOrder of 0 means "no minimum". */
export const supplierOfferSchema = z.strictObject({
  id,
  name,
  ingredient: name,
  unit: unitSchema,
  unitPrice: money,
  minOrder: z.number().nonnegative().nullable(),
  shipping: money.nullable(),
  shelfLifeDays: z.int().positive().nullable(),
  meetsSpec: z.boolean(),
  /** What the shop sells as one piece, such as a carton of 12 L, in the offer's own unit. */
  pack: z.strictObject({ size: amount, price: money }).optional(),
  /** Only for offers found on the web. */
  source: z
    .strictObject({ url: z.url({ protocol: /^https?$/ }), checkedAt: z.iso.datetime(), phone: z.string().nullable(), email: z.string().nullable() })
    .optional(),
});

export const rangeSchema = z
  .strictObject({ low: z.int(), base: z.int(), high: z.int() })
  .refine((r) => r.low <= r.base && r.base <= r.high, {
    error: "Range must satisfy low <= base <= high",
  });

const strategySchema = z.strictObject({
  revenue: rangeSchema,
  cost: rangeSchema,
  extraUnitsPerDay: amount,
});

/** Strategy effects per month. Set by the scenario or the owner, never by the LLM. */
export const assumptionsSchema = z.strictObject({
  bundle: strategySchema,
  /** endHour is exclusive: 13 to 16 covers 13.00-15.59. */
  promo: strategySchema
    .extend({ startHour: z.int().min(0).max(23), endHour: z.int().min(1).max(24) })
    .refine((p) => p.startHour < p.endHour, { error: "Promo must end after it starts" }),
  bundlePromoOverlap: money,
  wasteSaving: rangeSchema,
  /** Extra profit from giving fewer discounts, after some customers leave. */
  discountSaving: rangeSchema,
});

export const datasetSchema = z
  .strictObject({
    /** Can give away the planted problem, so never pass it to the agent. */
    scenarioId: id,
    businessType: name,
    label: z.enum(["sintetis", "unggahan"]),
    previous: periodSchema,
    current: periodSchema,
    sales: z.array(saleRowSchema),
    recipes: z.array(recipeRowSchema),
    purchases: z.array(purchaseRowSchema),
    costs: z.array(costRowSchema),
    /** null = not recorded. An empty array = recorded, nothing wasted. */
    waste: z.array(wasteRowSchema).nullable(),
    suppliers: z.array(supplierOfferSchema),
    assumptions: assumptionsSchema,
    /** The ingredient whose price matters most. The price stress test uses it. */
    mainIngredient: name,
    /** Products that take staff time. Only these count against capacityPerHour. */
    capacityProducts: z.array(name),
    capacityPerHour: amount,
    openHour: z.int().min(0).max(23),
    /** Exclusive. */
    closeHour: z.int().min(1).max(24),
  })
  .refine((d) => d.openHour < d.closeHour, { error: "Business must close after it opens" })
  .refine((d) => d.previous.end < d.current.start, { error: "Periods must not overlap" });

export type Unit = z.infer<typeof unitSchema>;
export type BaseUnit = "ml" | "g" | "pcs";
export type Period = z.infer<typeof periodSchema>;
export type SaleRow = z.infer<typeof saleRowSchema>;
export type RecipeRow = z.infer<typeof recipeRowSchema>;
export type PurchaseRow = z.infer<typeof purchaseRowSchema>;
export type CostRow = z.infer<typeof costRowSchema>;
export type WasteRow = z.infer<typeof wasteRowSchema>;
export type SupplierOffer = z.infer<typeof supplierOfferSchema>;
export type Range = z.infer<typeof rangeSchema>;
export type Assumptions = z.infer<typeof assumptionsSchema>;
export type Dataset = z.infer<typeof datasetSchema>;

const BASE: Record<Unit, { factor: number; unit: BaseUnit }> = {
  L: { factor: 1000, unit: "ml" },
  ml: { factor: 1, unit: "ml" },
  kg: { factor: 1000, unit: "g" },
  g: { factor: 1, unit: "g" },
  pcs: { factor: 1, unit: "pcs" },
};

export function toBase(quantity: number, unit: Unit): { quantity: number; unit: BaseUnit } {
  const { factor, unit: baseUnit } = BASE[unit];
  return { quantity: quantity * factor, unit: baseUnit };
}

export function inPeriod(date: string, period: Period): boolean {
  return date >= period.start && date <= period.end;
}
