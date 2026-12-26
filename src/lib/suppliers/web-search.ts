import { z } from "zod";
import type { Dataset, SupplierOffer, Unit } from "@/lib/domain/types";
import { catalogSearch, type SupplierSearch } from "@/lib/suppliers/catalog";
import { readOffers, type ExtractInput, type WebPage } from "@/lib/suppliers/extract";

const SEARCH_TIMEOUT_MS = 12_000;
/** A page that takes longer than this is left out, so one slow answer cannot use up the whole run. */
const READ_TIMEOUT_MS = 20_000;
const MAX_PAGES = 5;
const MAX_PAGE_LENGTH = 3_000;
const HOUR_MS = 3_600_000;
const FRESH_MS = 24 * HOUR_MS;
/** Older results still beat sample data when the search is down. The screen shows when they were checked. */
const STALE_MS = 7 * FRESH_MS;

const text = z.string().catch("");

/** In order of use: the next one only runs when the one before it fails. */
const PROVIDERS = [
  {
    name: "tavily",
    url: "https://api.tavily.com/search",
    body: (query: string) => ({ query, search_depth: "basic", chunks_per_source: 3, max_results: MAX_PAGES, country: "indonesia" }),
    response: z.object({ results: z.array(z.object({ url: z.string(), title: text, content: text })) }),
  },
  {
    name: "exa",
    url: "https://api.exa.ai/search",
    body: (query: string) => ({
      query,
      type: "auto",
      numResults: MAX_PAGES,
      userLocation: "ID",
      // Literal pieces of the page. A summary would be new text, and no quote could be checked against it.
      contents: { highlights: { query: "harga, isi kemasan, minimal pembelian, kontak", maxCharacters: MAX_PAGE_LENGTH } },
    }),
    response: z.object({
      results: z.array(
        z.object({ url: z.string(), title: text, highlights: z.array(z.string()).catch([]) })
          .transform(({ url, title, highlights }) => ({ url, title, content: highlights.join("\n[...]\n") })),
      ),
    }),
  },
] as const;

type Provider = (typeof PROVIDERS)[number];
export type SearchKeys = Record<Provider["name"], string | null>;

/** Null when no search service is set up. */
export function searchKeysFromEnv(env: Record<string, string | undefined>): SearchKeys | null {
  const keys = { tavily: env.TAVILY_API_KEY || null, exa: env.EXA_API_KEY || null };
  return keys.tavily || keys.exa ? keys : null;
}

export type CachedOffers = { offers: SupplierOffer[]; savedAt: string };
export type OfferCache = {
  get(key: string): Promise<CachedOffers | null>;
  put(key: string, value: CachedOffers): Promise<void>;
};

export type WebSearchOptions = {
  dataset: Dataset;
  keys: SearchKeys;
  /** Reads one page in a call of its own, without tools. Returns the model's raw answer. */
  read: (page: string, signal: AbortSignal) => Promise<string>;
  cache: OfferCache;
  onError?: (error: unknown) => void;
  fetch?: typeof globalThis.fetch;
  now?: () => Date;
};

async function searchPages(provider: Provider, key: string, query: string, options: WebSearchOptions, signal: AbortSignal): Promise<WebPage[]> {
  const response = await (options.fetch ?? fetch)(provider.url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify(provider.body(query)),
    signal: AbortSignal.any([signal, AbortSignal.timeout(SEARCH_TIMEOUT_MS)]),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Supplier search with ${provider.name} failed with status ${response.status}`);
  const { results } = provider.response.parse(await response.json());
  return results.slice(0, MAX_PAGES).map((r) => ({
    url: r.url,
    title: r.title.slice(0, 200),
    content: r.content.slice(0, MAX_PAGE_LENGTH),
  }));
}

async function searchWithBackup(query: string, options: WebSearchOptions, signal: AbortSignal): Promise<WebPage[]> {
  for (const provider of PROVIDERS) {
    const key = options.keys[provider.name];
    if (!key) continue;
    try {
      return await searchPages(provider, key, query, options, signal);
    } catch (error) {
      signal.throwIfAborted();
      options.onError?.(error);
    }
  }
  throw new Error("No supplier search is available");
}

/** Worded like a shop's own page title. Questions about prices bring up articles instead of shops. */
function searchQuery(name: string, unit: Unit): string {
  if (unit === "L" || unit === "ml") return `jual ${name} 1 liter harga grosir per karton`;
  if (unit === "kg" || unit === "g") return `jual ${name} 1 kg harga grosir`;
  return `jual ${name} harga grosir per pcs`;
}

/** All pages at once, each on its own, so a page can neither slow down nor influence another one. */
async function readPages(pages: WebPage[], input: Omit<ExtractInput, "page">, options: WebSearchOptions, signal: AbortSignal): Promise<SupplierOffer[]> {
  const item = input.ingredient.replaceAll("_", " ");
  const read = await Promise.allSettled(
    pages.map(async (page) => {
      const listing = JSON.stringify({ barang: item, judul: page.title, isi: page.content });
      const answer = await options.read(listing, AbortSignal.any([signal, AbortSignal.timeout(READ_TIMEOUT_MS)]));
      return readOffers(answer, { ...input, page });
    }),
  );
  signal.throwIfAborted();
  const failed = read.filter((r) => r.status === "rejected");
  if (pages.length > 0 && failed.length === pages.length) throw failed[0].reason;
  for (const { reason } of failed) options.onError?.(reason);

  const offers: SupplierOffer[] = [];
  for (const offer of read.flatMap((r) => (r.status === "fulfilled" ? r.value : []))) {
    if (offers.some((o) => o.name === offer.name && o.unitPrice === offer.unitPrice)) continue;
    // Every page counts from one, so the numbers are given out again.
    offers.push({ ...offer, id: offer.id.replace(/\d+$/, String(offers.length + 1)) });
  }
  return offers;
}

/**
 * DOPPELGANGER: fresh cache, then the web, then an older cache, then the labelled sample data.
 * A search that works but finds nothing stays empty, so the agent has to say so.
 */
export function webSearch(options: WebSearchOptions): SupplierSearch {
  const { dataset, cache } = options;
  const now = options.now ?? (() => new Date());
  const report = (error: unknown) => options.onError?.(error);

  return async (ingredient, signal) => {
    const purchase = dataset.purchases.findLast((p) => p.ingredient === ingredient);
    if (!purchase) return catalogSearch(dataset)(ingredient, signal);
    const name = ingredient.replaceAll("_", " ");
    const key = `${name.toLowerCase()} ${purchase.unit}`;
    const saved = await cache.get(key).catch((error) => (report(error), null));
    const age = saved ? now().getTime() - Date.parse(saved.savedAt) : Infinity;
    // The price a shop pays today differs per business, so yesterday's extreme offers may not fit this one.
    const fits = (offers: SupplierOffer[]) => offers.filter((o) => o.ingredient === ingredient && o.unit === purchase.unit);
    if (saved && age < FRESH_MS) return { source: "web", offers: fits(saved.offers) };

    try {
      const pages = await searchWithBackup(searchQuery(name, purchase.unit), options, signal);
      const checkedAt = now();
      const offers = await readPages(pages, { ingredient, unit: purchase.unit, currentPrice: purchase.unitPrice, checkedAt }, options, signal);
      await cache.put(key, { offers, savedAt: checkedAt.toISOString() }).catch(report);
      return { source: "web", offers };
    } catch (error) {
      signal.throwIfAborted();
      report(error);
      if (saved && age < STALE_MS) return { source: "web", offers: fits(saved.offers) };
      return catalogSearch(dataset)(ingredient, signal);
    }
  };
}
