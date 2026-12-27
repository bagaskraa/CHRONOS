import { toBase, unitSchema } from "@/lib/domain/types";

export type Supply = { active: boolean; availableMl?: number | null; availableG?: number | null; availablePcs?: number | null };

const fields = { ml: "availableMl", g: "availableG", pcs: "availablePcs" } as const;

export function stockAmount({ quantity, unit }: { quantity: number; unit: string }) {
  const parsed = unitSchema.safeParse(unit === "liter" || unit === "l" ? "L" : unit);
  if (!parsed.success) return null;
  const base = toBase(quantity, parsed.data);
  const amount = Math.round(base.quantity);
  if (!Number.isSafeInteger(amount) || amount <= 0 || Math.abs(amount - base.quantity) > 1e-9) return null;
  return { field: fields[base.unit], amount };
}

export function checkSupply(input: { active: boolean; available: number | null; approved: number; current: number; cap: number; requested: number }) {
  const { approved, current, cap, requested, available, active } = input;
  if (!active || available === null || available < requested || requested <= 0 ||
      ![approved, current, cap, requested, available].every(Number.isSafeInteger)) return "unavailable";
  return current > cap || Math.abs(current - approved) > Math.floor(approved / 20) ? "reapprove" : "ok";
}
