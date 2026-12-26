import type { Dataset, SupplierOffer } from "@/lib/domain/types";

/** `contoh` must be labelled as sample data on screen. `web` is added with the real search. */
export type SupplierSearchResult = { source: "contoh" | "web"; offers: SupplierOffer[] };
export type SupplierSearch = (ingredient: string, signal: AbortSignal) => Promise<SupplierSearchResult>;

/** Looks up the sample suppliers that come with a dataset, without the one already in use. */
export function catalogSearch(dataset: Dataset): SupplierSearch {
  return async (ingredient) => {
    const current = dataset.purchases.findLast((p) => p.ingredient === ingredient)?.supplier;
    const offers = dataset.suppliers.filter((s) => s.ingredient === ingredient && s.name !== current);
    return { source: "contoh", offers };
  };
}
