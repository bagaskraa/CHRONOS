import { describe, expect, it } from "vitest";
import { addRefusal, bansFor, dropRefusal, forget, learn, NO_MEMORY, refusalOf, type OwnerMemory, type Refusal } from "@/lib/agent/memory";
import { scriptedModel } from "@/lib/agent/fake-model";
import { rulePlanner } from "@/lib/agent/rule-planner";
import { runAgent } from "@/lib/agent/run";
import type { ProposedAction } from "@/lib/agent/types";
import { generateDataset } from "@/lib/data/generate";
import { catalogSearch } from "@/lib/suppliers/catalog";

const AT = "2027-01-02T05:00:00.000Z";
const s1 = generateDataset("S1", 1);
const sample = (change: object = {}): ProposedAction => ({
  type: "pesan_sampel", supplierId: "B", supplierName: "Pemasok B", ingredient: "susu", quantity: 2, unit: "L", cost: 40_000, shippingKnown: true, maxCost: 40_000, ...change,
} as ProposedAction);
const BUNDLE: ProposedAction = { type: "aktifkan_promo", promo: "bundle", offer: null };
const no = (action: ProposedAction, periodEnd = s1.current.end): Refusal => ({ runId: `run-${action.type}`, action, periodEnd, at: AT });
const knows = (...refusals: Refusal[]): OwnerMemory => ({ ...NO_MEMORY, refusals });
const say = (message: string, memory = NO_MEMORY) => learn(memory, message, AT);

async function run(memory: OwnerMemory, goal = "Naikkan laba jadi Rp25 juta") {
  const result = await runAgent({ dataset: s1, goal, model: rulePlanner(), searchSuppliers: catalogSearch(s1), memory });
  return { result, text: result.status === "usulan_siap" ? result.proposal.reason : result.status === "tanpa_usulan" ? result.reason : "", action: result.status === "usulan_siap" ? result.proposal.action : null };
}

describe("what is remembered", () => {
  it("counts the same supplier under another id, until the price drops", () => {
    expect(refusalOf([no(sample())], sample({ supplierId: "web-7" }))).toMatchObject({ counts: true });
    expect(refusalOf([no(sample())], sample({ cost: 39_000 }))).toMatchObject({ counts: true });
    expect(refusalOf([no(sample())], sample({ cost: 38_000 }))).toMatchObject({ counts: false });
    expect(refusalOf([no(sample())], sample({ supplierName: "Pemasok C" }))).toBeNull();
  });
  it("keeps one refusal per action, and drops those of an earlier month", () => {
    const memory = [no(sample(), "2026-10-31"), no(BUNDLE), no(BUNDLE)].reduce(addRefusal, NO_MEMORY);
    expect(memory.refusals).toEqual([no(BUNDLE)]);
  });
  it("takes a refusal back when the owner says yes to the same action", () => {
    const memory = knows(no(sample()), no(BUNDLE));
    expect(dropRefusal(memory, sample({ cost: 30_000 })).refusals).toEqual([no(BUNDLE)]);
    expect(dropRefusal(memory, { type: "kurangi_diskon" })).toBe(memory);
  });
  it("only takes over what the owner clearly wrote about promos", () => {
    const banned = say("Naikkan laba, jangan pakai promo");
    expect(banned.bans.promo).toBe(AT);
    for (const text of ["Naikkan laba jadi Rp25 juta", "Promo kemarin rugi", "Diskon sekarang terlalu besar", "makasih", "Kenapa harus pakai promo?", "Kalau pakai promo untungnya berapa?"]) expect(say(text, banned), text).toBe(banned);
    expect(say("Yaudah boleh coba promo", banned).bans).toEqual({});
    expect(say("Naikkan laba").bans).toEqual({});
  });
  it("lets the owner allow promos again in the same message", () => {
    const banned = { ...NO_MEMORY, bans: { promo: AT } };
    expect(bansFor(banned, ["Naikkan laba"])).toEqual({ bans: ["promo"], recalled: ["promo"] });
    expect(bansFor(banned, ["Naikkan laba, boleh pakai promo"])).toEqual({ bans: [], recalled: [] });
    expect(bansFor(banned, ["Tanpa promo ya"])).toEqual({ bans: ["promo"], recalled: [] });
  });
  it("forgets one part at a time", () => {
    const memory: OwnerMemory = { refusals: [no(sample()), no(BUNDLE)], bans: { promo: AT } };
    expect(forget(memory, "run-pesan_sampel").refusals).toEqual([no(BUNDLE)]);
    expect(forget(memory, "promo")).toMatchObject({ refusals: memory.refusals, bans: { promo: undefined } });
  });
});

describe("a later run", () => {
  it("looks for another way, says why, and leaves the refused supplier out of the estimate", async () => {
    const { result, text, action } = await run(knows(no(sample())));
    expect(action).not.toMatchObject({ type: "pesan_sampel" });
    expect(text).toMatch(/^Kamu pernah menolak sampel susu dari Pemasok B, jadi ini langkah lain\. /);
    expect(JSON.stringify(result.tested)).not.toContain("switch_supplier");
  });
  it("starts fresh with the numbers of a new month", async () => {
    const { text, action } = await run(knows(no(sample(), "2026-10-31")));
    expect(action).toMatchObject({ type: "pesan_sampel" });
    expect(text).not.toContain("pernah menolak");
  });
  it("shows a refused supplier again when it became cheaper, with both prices", async () => {
    const { text, action } = await run(knows(no(sample({ cost: 60_000 }))));
    expect(action).toMatchObject({ type: "pesan_sampel" });
    expect(text).toMatch(/^Kamu pernah menolak sampel susu dari Pemasok B, tapi harganya turun dari Rp30\.000 ke Rp20\.000 per L\. /);
  });
  it("remembers that the owner wants no promo, until they ask for one", async () => {
    const banned = { ...knows(no(sample())), bans: { promo: AT } };
    const quiet = await run(banned);
    expect(quiet.action).toMatchObject({ type: "jadwalkan_tugas" });
    expect(quiet.text).toContain("Pemasok B dan semua promo");
    expect(JSON.stringify(quiet.result.tested)).not.toMatch(/"(?:bundle|promo)"/);
    expect((await run(banned, "Laba Rp25 juta, boleh coba promo")).action).toMatchObject({ type: "aktifkan_promo" });
  });
  it("tells the model about the memory only when there is one", async () => {
    const seen = async (memory: OwnerMemory) => {
      const model = scriptedModel([["finish", { reason: "Cukup." }]]);
      await runAgent({ dataset: s1, goal: "Naikkan laba jadi Rp25 juta", model, searchSuppliers: catalogSearch(s1), memory });
      return JSON.stringify(model.seenMessages);
    };
    expect(await seen(NO_MEMORY)).not.toMatch(/ingatan|pernah_ditolak/);
    expect(await seen({ ...knows(no(sample())), bans: { promo: AT } })).toMatch(/pernah_ditolak_pemilik.*Pemasok B.*semua promo/);
  });
  it("remembers that the owner keeps their supplier, and does not search for others", async () => {
    const memory = { ...NO_MEMORY, bans: { pemasok: AT } };
    const { result, text, action } = await run(memory);
    expect(action).toMatchObject({ type: "aktifkan_promo" });
    expect(text).toMatch(/^Kamu pernah menolak ganti pemasok, jadi ini langkah lain\. /);
    expect(result.offers).toEqual([]);
    expect((await run(memory, "Laba Rp25 juta, boleh ganti pemasok")).action).toMatchObject({ type: "pesan_sampel" });
    expect((await run(NO_MEMORY, "Laba Rp25 juta, jangan ganti pemasok")).action).toMatchObject({ type: "aktifkan_promo" });
  });
  it("leaves the discount alone when the owner wants to keep it", async () => {
    const dataset = generateDataset("laundry-diskon", 1);
    const go = (bans: OwnerMemory["bans"]) => runAgent({ dataset, goal: "Naikkan laba jadi Rp25 juta", model: rulePlanner(), searchSuppliers: catalogSearch(dataset), memory: { ...NO_MEMORY, bans } });
    expect(await go({})).toMatchObject({ proposal: { action: { type: "kurangi_diskon" } } });
    const kept = await go({ diskon: AT });
    expect(JSON.stringify(kept.tested)).not.toContain("reduce_discount");
    expect(kept).not.toMatchObject({ proposal: { action: { type: "kurangi_diskon" } } });
  });
  it("still ends well when everything was refused", async () => {
    const tasks = (["kurangi_limbah", "catat_limbah", "cek_hasil"] as const).map((task) => no({ type: "jadwalkan_tugas", task, ingredient: null, days: 7 }));
    const { result, text } = await run({ ...knows(no(sample()), ...tasks, no({ type: "kurangi_diskon" })), bans: { promo: AT } });
    expect(result.status).toBe("tanpa_usulan");
    expect(text).toMatch(/^Kamu pernah menolak /);
  });
});
