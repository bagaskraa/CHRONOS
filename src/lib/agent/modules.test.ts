import { expect, it } from "vitest";
import { scriptedModel } from "@/lib/agent/fake-model";
import { rulePlanner } from "@/lib/agent/rule-planner";
import { runAgent, type RunInput } from "@/lib/agent/run";
import type { AgentEvent, Revision } from "@/lib/agent/types";
import { generateDataset } from "@/lib/data/generate";
import { changeAssumptions } from "@/lib/domain/assumptions";
import { catalogSearch } from "@/lib/suppliers/catalog";

const shop = generateDataset("S1", 1);
const milk = shop.suppliers.filter((offer) => offer.id === "B");
const revision: Revision = {
  cause: "asumsi_berubah", previousAction: null, offers: milk,
  branches: [{ name: "Gabungan", levers: [
    { type: "switch_supplier", supplierId: "B" }, { type: "reduce_waste" }, { type: "bundle" }, { type: "promo" },
  ] }],
};

async function run(module: RunInput["module"], input: Partial<RunInput> = {}) {
  const events: AgentEvent[] = [];
  const result = await runAgent({
    dataset: shop, module, goal: "Periksa data kedai", model: rulePlanner(),
    searchSuppliers: catalogSearch(input.dataset ?? shop), onEvent: (event) => events.push(event),
    ...input,
  });
  return {
    result, events,
    failed: events.flatMap((event) => event.type === "tool_failed" ? [event.tool] : []),
  };
}

it("investigates a statement without requiring a target or inventing a strategy", async () => {
  const { result, events } = await run("blackbox");
  expect(result).toMatchObject({ status: "jawaban", answer: expect.stringMatching(/susu/i), tested: [], offerIdeas: [] });
  expect(events).toContainEqual(expect.objectContaining({
    tool: "investigate_margin", result: expect.objectContaining({ perubahan: expect.anything() }),
  }));
});

it("rejects tools outside the investigation even when the owner mentions a target", async () => {
  const model = scriptedModel([
    ["investigate_margin", {}],
    ["search_suppliers", { ingredient: "susu" }],
    ["simulate_branches", { branches: [{ name: "Promo", levers: [{ type: "promo" }] }] }],
    ["propose_task", { task: "cek_hasil", reason: "Cek laba." }],
    ["answer_owner", { answer: "Laba sekarang {{profit.now}}." }],
  ]);
  const { result, failed } = await run("blackbox", { goal: "Target laba 25 juta", model });
  expect(failed).toEqual(["search_suppliers", "simulate_branches", "propose_task"]);
  expect(model.offeredTools.flat()).not.toContain("design_offers");
  expect(result).toMatchObject({ status: "jawaban", tested: [], offers: [] });
});

it("compares monthly costs using the catalog without a target or proposal", async () => {
  const { result, events } = await run("doppelganger", { ingredient: "susu" });
  expect(result).toMatchObject({ status: "jawaban", answer: expect.stringMatching(/Rp.*mutu/i), tested: [] });
  expect(result.offers.map((offer) => offer.id)).toEqual(["C", "B"]);
  expect(events).toContainEqual(expect.objectContaining({
    tool: "search_suppliers", result: expect.objectContaining({ sumber: "data contoh", biaya_sekarang_per_bulan: expect.objectContaining({ value: "Rp12.000.000" }) }),
  }));
});

it("does not turn an unknown purchase price into a free ingredient", async () => {
  const dataset = { ...shop, purchases: shop.purchases.filter((row) => row.ingredient !== "susu") };
  const { events } = await run("doppelganger", { dataset, ingredient: "susu" });
  expect(events).toContainEqual(expect.objectContaining({
    tool: "search_suppliers", result: expect.objectContaining({ biaya_sekarang_per_bulan: null }),
  }));
});

it("keeps the search scoped to the selected ingredient even for a model with a profit goal", async () => {
  const model = scriptedModel([
    ["search_suppliers", { ingredient: "kopi" }],
    ["search_suppliers", { ingredient: "susu" }],
    ["propose_task", { task: "cek_hasil", reason: "Cek laba." }],
    ["answer_owner", { answer: "Biaya pemasok {{supplier_b.monthly_cost}}." }],
  ]);
  const { result, failed } = await run("doppelganger", { model, ingredient: "susu", targetProfit: 25_000_000 });
  expect(failed).toEqual(["search_suppliers", "propose_task"]);
  expect(model.offeredTools.flat()).not.toContain("investigate_margin");
  expect(model.offeredTools.at(-1)).not.toContain("search_suppliers");
  expect(result).toMatchObject({ status: "jawaban", answer: expect.stringContaining("Rp10.000.000") });
});

it("explains how to recover if the catalog has no candidates", async () => {
  const { result } = await run("doppelganger", { ingredient: "kopi" });
  expect(result).toMatchObject({ status: "jawaban", answer: expect.stringMatching(/katalog.*periksa/i), offers: [] });
});

it("can report a failed lookup without asking the provider to search twice", async () => {
  const { result, failed } = await run("doppelganger", {
    ingredient: "susu", searchSuppliers: async () => { throw new Error("offline"); },
  });
  expect(failed).toEqual(["search_suppliers"]);
  expect(result).toMatchObject({ status: "jawaban", answer: expect.stringMatching(/belum.*coba lagi/i), offers: [] });
});

it("answers a supplier follow-up from the stored comparison and limits context to four exchanges", async () => {
  const model = scriptedModel([["answer_owner", { answer: "Biaya pemasok {{supplier_b.monthly_cost}}." }]]);
  const history = ["lama", "awal", "kemudian", "lagi", "terakhir"].map((question) => ({ question, answer: "Biaya susu." }));
  const { result, failed } = await run("doppelganger", {
    ingredient: "susu", model,
    followUp: { history, question: "Coba bandingkan lagi", previousAction: null, decision: null, offers: milk, branches: [] },
  });
  expect(failed).toEqual([]);
  expect(result).toMatchObject({ status: "jawaban", offers: milk });
  expect(model.offeredTools[0]).not.toContain("search_suppliers");
  const last = model.seenMessages.at(-1);
  expect(last?.role === "user" && JSON.parse(last.content).percakapan_sebelumnya.map((row: { pemilik: string }) => row.pemilik))
    .toEqual(["awal", "kemudian", "lagi", "terakhir"]);
});

it("tests the sourced offer in strategy without repeating a search", async () => {
  const { result, events } = await run("chronos", { ingredient: "susu", sourceOffers: milk, targetProfit: 25_000_000 });
  expect(events).not.toContainEqual(expect.objectContaining({ tool: "search_suppliers" }));
  expect(result).toMatchObject({ status: "usulan_siap", offers: milk, proposal: { action: { type: "pesan_sampel", supplierId: "B" } } });
});

it("recalculates the validated branches in risk mode without a recovery plan or new proposal", async () => {
  const dataset = { ...shop, assumptions: changeAssumptions(shop.assumptions, [{ field: "wasteSaving", value: 1_000_000 }]) };
  const { result, events } = await run("domino", { dataset, revision, targetProfit: 25_000_000 });
  expect(events).toContainEqual(expect.objectContaining({ type: "recalculated" }));
  expect(result).toMatchObject({
    status: "jawaban", answer: expect.stringMatching(/terburuk.*Rp/i), recovery: null,
    tested: [{ profit: { base: 24_000_000 }, meetsTarget: false, stress: expect.any(Array) }],
  });
  expect(result.tested[0].stress).toHaveLength(3);
});

it("refuses both new strategies and proposals in risk mode and allows closing immediately", async () => {
  const model = scriptedModel([
    ["simulate_branches", { branches: [{ name: "Promo", levers: [{ type: "promo" }] }] }],
    ["propose_action", { branchId: "A", action: { type: "pesan_sampel", supplierId: "B" }, reason: "Laba bisa naik." }],
    ["finish", { reason: "Kasus terburuk strategi ini {{branch_a.worst}}." }],
  ]);
  const { result, failed } = await run("domino", { model, revision, targetProfit: 25_000_000 });
  expect(failed).toEqual(["simulate_branches", "propose_action"]);
  expect(model.offeredTools.flat().filter((name) => /propose|search|simulate/.test(name))).toEqual([]);
  expect(result).toMatchObject({ status: "tanpa_usulan", tested: [{ name: "Gabungan" }] });
});
