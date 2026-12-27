import { generateDataset } from "@/lib/data/generate";
import { SCENARIOS } from "@/lib/data/scenarios";
import { simulateBranches, type BranchInput } from "@/lib/engine/simulate-branches";

const supplier = { type: "switch_supplier", supplierId: "B" } as const;
const strategies: BranchInput[] = [
  { id: "A", name: "Ganti pemasok", levers: [supplier] },
  { id: "B", name: "Paket hemat", levers: [{ type: "bundle" }] },
  { id: "C", name: "Promo siang", levers: [{ type: "promo" }] },
  {
    id: "D",
    name: "Strategi gabungan",
    levers: [supplier, { type: "bundle" }, { type: "promo" }, { type: "reduce_waste" }],
  },
];

// Prerender the slider range so the browser never needs the transaction dataset.
export function getDemo() {
  const dataset = generateDataset("S1", 1);
  const { name, targetProfit } = SCENARIOS.S1;
  const offer = dataset.suppliers.find((item) => item.id === supplier.supplierId)!;
  const minPrice = 16_000;
  const maxPrice = 28_000;
  const step = 500;
  const quotes = Array.from({ length: (maxPrice - minPrice) / step + 1 }, (_, i) => {
    const unitPrice = minPrice + i * step;
    const suppliers = dataset.suppliers.map((item) => item === offer ? { ...item, unitPrice } : item);
    const result = simulateBranches({
      dataset: { ...dataset, suppliers },
      targetProfit,
      branches: strategies,
    });
    return { unitPrice, baselineProfit: result.baselineProfit, profits: result.branches.map((item) => item.profit.base) };
  });
  return {
    name: name.replace(/^S1 /, ""),
    targetProfit,
    baselineProfit: quotes[0].baselineProfit,
    quotes: quotes.map(({ unitPrice, profits }) => ({ unitPrice, profits })),
    names: strategies.map((item) => item.name),
    initial: quotes.findIndex((quote) => quote.unitPrice === offer.unitPrice),
  };
}

export type DemoData = ReturnType<typeof getDemo>;
