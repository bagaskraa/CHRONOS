import type { PeriodView, ScenarioItem, TwinView } from "@/lib/agent/events";
import { ALL_SCENARIOS } from "@/lib/data/all-scenarios";
import { dataCard, uploadCard } from "@/lib/data/data-card";
import type { Dataset, Period } from "@/lib/domain/types";
import { breakEvenRevenue, computePeriodResult, unitCosts } from "@/lib/engine/period-result";
import { DEFAULT_RULES } from "@/lib/policy/echo";
import { canonical } from "@/lib/server/approval";
import { sha256 } from "@/lib/server/visitor";

/** The same data always gives the same id, so the screen and a run can prove they used the same numbers. */
export const snapshotIdOf = (dataset: Dataset) => sha256(JSON.stringify(canonical(dataset))).slice(0, 16);

/** The story behind an example gives away the cause that the agent has to find, so it stays out of here. */
export function scenarioItem(id: string): ScenarioItem {
  const { name, business, owner, location, targetProfit } = ALL_SCENARIOS[id];
  return { id, name, businessType: business.type, owner, location: location.name, targetProfit };
}

export const scenarioList = (): ScenarioItem[] => Object.keys(ALL_SCENARIOS).map(scenarioItem);

export function gapMessage(code: string): string {
  const [kind, subject = ""] = code.split(":");
  const name = subject.replaceAll("_", " ");
  switch (kind) {
    case "limbah": return "Bahan terbuang belum dicatat.";
    case "biaya_tetap": return "Biaya tetap bulan ini belum diisi.";
    case "resep": return `Resep ${name} belum diisi.`;
    case "harga_bahan": return `Harga beli ${name} belum ada.`;
    case "satuan": return `Satuan beli ${name} berbeda dengan satuan di resep.`;
    default: throw new Error(`Unknown data gap: ${code}`);
  }
}

function periodView(dataset: Dataset, period: Period): PeriodView {
  const result = computePeriodResult(dataset, period);
  return {
    ...result,
    ingredients: result.ingredients.toSorted((a, b) => b.cost - a.cost),
    breakEvenRevenue: breakEvenRevenue(result),
    dataGaps: result.dataGaps.map((code) => ({ code, message: gapMessage(code) })),
  };
}

/** The business as the calculation engine sees it, before any agent has run. */
export function twinView(dataset: Dataset, item: ScenarioItem): TwinView {
  const previous = periodView(dataset, dataset.previous);
  return {
    scenario: item,
    snapshotId: snapshotIdOf(dataset),
    current: periodView(dataset, dataset.current),
    previous: previous.units > 0 ? previous : null,
    products: unitCosts(dataset, dataset.current),
    assumptions: dataset.assumptions,
    defaultRules: DEFAULT_RULES,
    dataCard: dataset.label === "unggahan" ? uploadCard(dataset) : dataCard(dataset),
  };
}
