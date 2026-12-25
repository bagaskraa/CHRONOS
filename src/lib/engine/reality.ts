import type { Assumptions, Dataset, Period, Range } from "@/lib/domain/types";
import { investigateMargin } from "@/lib/engine/investigate-margin";
import { computePeriodResult, type PeriodResult } from "@/lib/engine/period-result";
import { simulateBranches, type Lever } from "@/lib/engine/simulate-branches";

/** The strategies that can be running. A sample does not change the supplier, so it moves no profit. */
export const RUNNING_LEVERS = ["reduce_waste", "reduce_discount", "bundle", "promo"] as const;
export type RunningLever = (typeof RUNNING_LEVERS)[number];

export type Verdict = "sesuai" | "di_atas" | "di_bawah" | "belum_bisa_dinilai" | "tanpa_tindakan_baru";
type Totals = Pick<PeriodResult, "revenue" | "ingredientCost" | "wasteCost" | "fixedCost" | "profit">;

export type RealityReport = {
  at: string;
  /** Where the new month comes from. `sintetis` has to be shown as an example. */
  source: "sintetis" | "unggahan";
  before: { period: Period } & Totals;
  after: { period: Period } & Totals;
  /** What was approved since the numbers before. */
  levers: RunningLever[];
  /** Profit that the simulation expected. Null without new actions. */
  expected: Range | null;
  /** Profit change that no action caused, such as a new ingredient price or a higher rent. */
  outside: number;
  verdict: Verdict;
  advice: "lanjutkan" | "pertimbangkan_kembalikan" | "tunggu_data";
  message: string;
};

/** Smaller differences than this share of revenue come from rounding whole portions. */
const TOLERANCE = 0.001;
const NOTHING: Range = { low: 0, base: 0, high: 0 };
/** A strategy that already shows in the sales takes no extra capacity. The schema wants more than zero. */
const NO_UNITS = 0.001;

export const profitWith = (dataset: Dataset, levers: Lever[]): Range => {
  const { baselineProfit, branches } = levers.length > 0
    ? simulateBranches({ dataset, targetProfit: 0, branches: [{ id: "A", name: "A", levers }] })
    : { baselineProfit: computePeriodResult(dataset, dataset.current).profit, branches: [] };
  return branches[0]?.profit ?? { low: baselineProfit, base: baselineProfit, high: baselineProfit };
};

/** Once a month with a strategy is the new normal, its effect may not be added a second time. */
export function withoutRunning(assumptions: Assumptions, levers: readonly RunningLever[]): Assumptions {
  const has = (lever: RunningLever) => levers.includes(lever);
  const next = structuredClone(assumptions);
  if (has("reduce_waste")) next.wasteSaving = NOTHING;
  if (has("reduce_discount")) next.discountSaving = NOTHING;
  if (!has("bundle") && !has("promo")) return next;
  // The two share some customers, so whichever starts later brings less.
  const other = has("bundle") ? "promo" : "bundle";
  if (!has(other)) {
    const { low, base, high } = next[other].revenue;
    const less = (value: number) => Math.max(0, value - next.bundlePromoOverlap);
    next[other].revenue = { low: less(low), base: less(base), high: less(high) };
  }
  next.bundlePromoOverlap = 0;
  for (const lever of ["bundle", "promo"] as const) {
    if (has(lever)) next[lever] = { ...next[lever], revenue: NOTHING, cost: NOTHING, extraUnitsPerDay: NO_UNITS } as never;
  }
  return next;
}

const totals = ({ period, revenue, ingredientCost, wasteCost, fixedCost, profit }: PeriodResult) => ({ period, revenue, ingredientCost, wasteCost, fixedCost, profit });

const MESSAGES: Record<Verdict, string> = {
  sesuai: "Hasilnya masih di dalam perkiraan. Tindakannya bisa dilanjutkan.",
  di_atas: "Hasilnya lebih baik dari perkiraan. Tindakannya bisa dilanjutkan.",
  di_bawah: "Hasilnya di bawah perkiraan. Pertimbangkan untuk mengembalikan tindakannya, atau minta agen mencari cara lain.",
  belum_bisa_dinilai: "Hasil bulan ini belum bisa dibandingkan dengan perkiraan.",
  tanpa_tindakan_baru: "Tidak ada tindakan baru yang dinilai bulan ini.",
};

/**
 * Reality Monitor: what the simulation expected next to what the sales show. Prices and rent that moved by
 * themselves are taken out first, so a promo is not blamed for expensive milk.
 */
export function compareWithPlan(input: {
  /** The numbers the simulation started from. */
  before: Dataset;
  after: Dataset;
  levers: RunningLever[];
  /** Why the comparison would be unfair, or null. */
  problem: string | null;
  at: string;
}): RealityReport {
  const { before, after, levers } = input;
  const then = computePeriodResult(before, before.current);
  const now = computePeriodResult(after, after.current);
  const expected = levers.length > 0 ? profitWith(before, levers.map((type) => ({ type }))) : null;
  const outside = investigateMargin(after).effects.filter((e) => e.kind === "harga_bahan" || e.kind === "biaya_tetap").reduce((sum, e) => sum + e.effect, 0);

  const gaps = [...new Set([...then.dataGaps, ...now.dataGaps])];
  const problem = input.problem ?? (gaps.length > 0 ? "Datanya belum lengkap." : null);
  const tolerance = then.revenue * TOLERANCE;
  const comparable = now.profit - outside;
  const verdict: Verdict = problem && (expected || input.problem) ? "belum_bisa_dinilai"
    : !expected ? "tanpa_tindakan_baru"
    : comparable < expected.low - tolerance ? "di_bawah"
    : comparable > expected.high + tolerance ? "di_atas" : "sesuai";
  return {
    at: input.at,
    source: after.label,
    before: totals(then),
    after: totals(now),
    levers,
    expected,
    outside,
    verdict,
    advice: verdict === "di_bawah" ? "pertimbangkan_kembalikan" : verdict === "belum_bisa_dinilai" ? "tunggu_data" : "lanjutkan",
    message: verdict === "belum_bisa_dinilai" ? `${MESSAGES[verdict]} ${problem}` : MESSAGES[verdict],
  };
}
