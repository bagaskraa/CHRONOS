import { expect, it, vi } from "vitest";
import { ASSUMPTIONS } from "@/lib/data/scenario";
import { DEFAULT_RULES } from "@/lib/policy/echo";
import { approvalHash, proposalHashOf } from "./approval";
import { executor } from "./execution";
import { memoryStore } from "./memory-store";
import type { RunRecord } from "./store";
import { checkSupply } from "./supplier-check";

const input = { approved: 40000, cap: 50000, current: 40000, active: true, requested: 2000, available: 2000 };

it("price boundary includes exactly five percent in either direction", () => {
  for (const current of [38000, 42000]) expect(checkSupply({ ...input, current })).toBe("ok");
  for (const current of [37999, 42001]) expect(checkSupply({ ...input, current })).toBe("reapprove");
  expect(checkSupply({ ...input, cap: 40000, current: 40001 })).toBe("reapprove");
});

it("checks stock and availability before price", () => {
  for (const availableMl of [1000, null]) expect(checkSupply({ ...input, available: availableMl })).toBe("unavailable");
  expect(checkSupply({ ...input, active: false, current: 50000 })).toBe("unavailable");
});

function fixture() {
  const store = memoryStore();
  const now = new Date("2026-12-30T05:00:00Z");
  const fetch = vi.fn(async () => Response.json({ id: "email" }));
  const actions = executor({ store, now: () => now, fetch, log: vi.fn(),
    config: { email: { apiKey: "test", from: "demo@example.test", inbox: ["team@example.test"] } } });
  async function approve(web = false, unit = "L") {
    const action = { type: "pesan_sampel", supplierId: "sample", supplierName: "Contoh", ingredient: "susu", quantity: 2,
      unit, cost: 40000, maxCost: 50000, shippingKnown: true };
    const proposal = { status: "menunggu_persetujuan", reason: "Uji", action, profit: { low: 1, base: 2, high: 3 } } as never;
    const source = web ? { url: "https://example.test", phone: "+6281234567890", email: null } : undefined;
    const record: RunRecord = {
      id: crypto.randomUUID(), owner: "rina", scenarioId: "S1", createdAt: now.toISOString(), snapshotId: "snap",
      goal: "Uji", targetProfit: null, assumptions: ASSUMPTIONS, rules: DEFAULT_RULES, mode: "ai", steps: [], revisedFrom: null, followUp: null,
      result: { status: "usulan_siap", offers: [{ id: "sample", source, ingredient: "susu", unit }], proposal } as unknown as RunRecord["result"],
      proposalHash: proposalHashOf("snap", DEFAULT_RULES, proposal),
    };
    const tokenHash = approvalHash("token", record.proposalHash!);
    await store.saveRun(record, { tokenHash, expiresAt: new Date(now.getTime() + 60000) });
    expect(await store.decide({ id: record.id, owner: "rina", tokenHash, now, approve: true })).toBe("approved");
    return (await store.getRun(record.id, "rina"))!;
  }
  return { store, actions, fetch, approve, now };
}

it.each([{ active: false, availableMl: 2000 }, { active: true, availableMl: 1000 }])("releases the budget when supply changes %o", async (supply) => {
  const { approve, actions, fetch, store, now } = fixture();
  const run = await approve();
  await actions.moveSupply(run.record, supply);
  expect(await actions.carryOut(run)).toMatchObject({ status: "dibatalkan_aturan", alternatives: expect.any(Array) });
  expect((await store.readWorld("rina", "S1"))!.world.orders).toHaveLength(0);
  expect(await store.monthSpend("rina", "S1", now)).toBe(0);
  expect(await store.readJob("rina", run.record.id)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

it.each([["kg", 2000], ["g", 2], ["pcs", 2], ["ml", 2], ["L", 2000]] as const)("deducts and restores stock for %s", async (unit, used) => {
  const { approve, actions, store } = fixture();
  const run = await approve(false, unit);
  const stock = async () => (await store.readWorld("rina", "S1"))!.world.supplies!.sample;
  expect(await actions.carryOut(run)).toMatchObject({ status: "approved" });
  const field = unit === "pcs" ? "availablePcs" : ["kg", "g"].includes(unit) ? "availableG" : "availableMl";
  expect(await stock()).toMatchObject({ [field]: 100_000 - used });
  const { approval } = await actions.askUndo(run.record);
  await actions.decideUndo(run.record, approval.token, true);
  expect(await stock()).toMatchObject({ [field]: 100_000 });
});

it("rejects stock in a different dimension", async () => {
  const { approve, actions } = fixture();
  const run = await approve(false, "kg");
  await expect(actions.moveSupply(run.record, { active: true, availableMl: 2000 })).rejects.toThrow("tidak_valid");
});

it("orders a sample of a web offer at the demo supplier and writes to the team only", async () => {
  const { approve, actions, fetch, store } = fixture();
  expect(await actions.carryOut(await approve(true))).toMatchObject({ status: "approved", execution: { order: { cost: 40_000 } } });
  expect((await store.readWorld("rina", "S1"))!.world.orders).toHaveLength(1);
  const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(JSON.parse(String(init.body)).to).toEqual(["team@example.test"]);
});

it("still holds a web offer when its demo stock runs out, and leaves the contact to the owner", async () => {
  const { approve, actions, fetch } = fixture();
  const run = await approve(true);
  await actions.moveSupply(run.record, { active: true, availableMl: 1000 });
  expect(await actions.carryOut(run)).toMatchObject({ status: "dibatalkan_aturan", contact: { whatsapp: expect.any(String) } });
  expect(fetch).not.toHaveBeenCalled();
});

it("two approvals compete for the last two litres", async () => {
  const { approve, actions, fetch, store } = fixture();
  const first = await approve();
  const second = await approve();
  await actions.moveSupply(first.record, { active: true, availableMl: 2000 });
  const outcomes = await Promise.all([actions.carryOut(first), actions.carryOut(second)]);
  expect(outcomes.map(o => o.status).sort()).toEqual(["approved", "dibatalkan_aturan"]);
  const { world } = (await store.readWorld("rina", "S1"))!;
  expect(world.orders).toHaveLength(1);
  expect(world.supplies?.sample.availableMl).toBe(0);
  expect(fetch).toHaveBeenCalledTimes(1);
});
