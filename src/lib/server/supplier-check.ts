export type Supply = { active: boolean; availableMl: number | null };

export function checkSupply(input: Supply & { approved: number; current: number; cap: number; requestedMl: number }) {
  const { approved, current, cap, requestedMl, availableMl, active } = input;
  if (!active || availableMl === null || availableMl < requestedMl || requestedMl <= 0 ||
      ![approved, current, cap, requestedMl, availableMl].every(Number.isSafeInteger)) return "unavailable";
  return current > cap || Math.abs(current - approved) > Math.floor(approved / 20) ? "reapprove" : "ok";
}

export function volumeMl({ quantity, unit }: { quantity: number; unit: string }) {
  switch (unit.toLowerCase()) {
    case "l": case "liter": return quantity * 1000;
    case "ml": return quantity;
    default: return 0;
  }
}
