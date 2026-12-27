import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProposedAction } from "@/lib/agent/types";
import { ASSUMPTIONS } from "@/lib/data/scenario";
import { DEFAULT_RULES } from "@/lib/policy/echo";
import { approvalHash, proposalHashOf } from "@/lib/server/approval";
import { emailFromEnv, type EmailConfig } from "@/lib/server/email";
import { outbox } from "./outbox";
import { executor } from "@/lib/server/execution";
import { memoryStore } from "@/lib/server/memory-store";
import { sqlStore } from "@/lib/server/sql-store";
import type { AgentStore, RunRecord } from "@/lib/server/store";
import { testDatabase } from "@/lib/server/test-database";

const start = new Date("2026-12-30T05:00:00Z");
const MAIL: EmailConfig = { apiKey: "re_rahasia", from: "CHRONOS <onboarding@resend.dev>", inbox: ["tim@chronos.test"] };
const SAMPLE: ProposedAction = {
  type: "pesan_sampel", supplierId: "web-susu-1", supplierName: "Hedon Fresh", ingredient: "susu", quantity: 12, unit: "L", cost: 149_000, shippingKnown: false, maxCost: 199_000,
};
const PROMO: ProposedAction = { type: "aktifkan_promo", promo: "promo", offer: null };
const TASK: ProposedAction = { type: "jadwalkan_tugas", task: "cek_hasil", ingredient: null, days: 7 };
const OFFER = {
  id: "web-susu-1", name: "Hedon Fresh", ingredient: "susu", unit: "L", unitPrice: 12_417, minOrder: null, shipping: null, shelfLifeDays: null, meetsSpec: true,
  source: { url: "https://www.tokopedia.com/find/susu", checkedAt: "2026-12-30T04:00:00.000Z", phone: "+6281234567890", email: "sales@pemasok-asli.test" },
};

function record(action: ProposedAction, overrides: Partial<RunRecord> = {}): RunRecord {
  // `undefined` fields and the field order do not survive a database, so the hash may not depend on them.
  const proposal = { status: "menunggu_persetujuan", reason: "Uji dulu.", action, profit: { low: 1, base: 2, high: 3 } } as never;
  const rules = overrides.rules ?? DEFAULT_RULES;
  return {
    id: crypto.randomUUID(), owner: "rina", createdAt: start.toISOString(), scenarioId: "S1", snapshotId: "snap", goal: "Laba 25 juta", targetProfit: 25_000_000,
    assumptions: ASSUMPTIONS, rules, mode: "ai", steps: [], revisedFrom: null, followUp: null,
    result: { status: "usulan_siap", calls: 1, plan: [], tested: [], offers: [OFFER], proposal } as unknown as RunRecord["result"],
    proposalHash: proposalHashOf("snap", rules, proposal), ...overrides,
  };
}

let database: Awaited<ReturnType<typeof testDatabase>>;
beforeAll(async () => {
  database = await testDatabase();
}, 60_000);

describe.each<[string, () => AgentStore]>([
  ["memory", memoryStore],
  ["PostgreSQL", () => sqlStore(database.rpc)],
])("carrying out with the %s store", (name, create) => {
  let store: AgentStore;
  let time: Date;
  beforeEach(async () => {
    store = create();
    time = start;
    if (name === "PostgreSQL") await database.clear();
  });
  const wait = (minutes: number) => (time = new Date(time.getTime() + minutes * 60_000));

  function setup(answer: () => Response | Promise<Response> = () => Response.json({ id: "email-1" }), email: EmailConfig | null = MAIL) {
    const fetch = vi.fn(async (...args: [url: unknown, init?: RequestInit]) => (void args, answer()));
    const log = vi.fn();
    const actions = executor({ config: { email }, store, log, now: () => time, fetch: fetch as typeof globalThis.fetch });
    const mails = () => fetch.mock.calls.map(([, init]) => ({ key: new Headers(init?.headers).get("idempotency-key"), ...JSON.parse(String(init?.body)) }));
    return { actions, fetch, log, mails };
  }
  async function approved(action: ProposedAction, overrides: Partial<RunRecord> = {}) {
    const run = record(action, { generation: (await store.readWorld("rina", overrides.scenarioId ?? "S1"))?.world.generation ?? 0, ...overrides });
    if (action.type === "pesan_sampel") await setup().actions.moveSupply(run, { active: true, availableMl: 500_000 });
    const tokenHash = approvalHash("token", run.proposalHash!);
    await store.saveRun(run, { tokenHash, expiresAt: new Date(time.getTime() + 30 * 60_000) });
    expect(await store.decide({ id: run.id, owner: run.owner, tokenHash, now: time, approve: true })).toBe("approved");
    return (await store.getRun(run.id, run.owner))!;
  }
  const world = async () => (await store.readWorld("rina", "S1"))!.world;
  const types = async () => (await world()).history.map((h) => h.type);

  it("reset isolates generation and rejects an old version without deleting newer work", async () => {
    const { actions } = setup();
    const first = await approved(TASK);
    await actions.carryOut(first);
    const old = (await store.readWorld("rina", "S1"))!;
    await actions.reset("rina", "S1");
    expect((await world()).generation).toBe(1);
    expect(await store.getRun(first.record.id, "rina")).toBeNull();
    expect(await store.resetScenario("rina", "S1", old.version, time)).toBe("conflict");
    expect(await store.writeWorld({ owner: "rina", scenarioId: "S1", version: old.version + 1, world: old.world, now: time })).toBe(false);
  });

  it("undo rollback preserves the world and approval when storage fails", async () => {
    const { actions } = setup();
    const run = await approved(TASK);
    await actions.carryOut(run);
    const { approval } = await actions.askUndo(run.record);
    const before = await world();
    const spend = await store.monthSpend("rina", "S1", time);
    vi.spyOn(store, "commitUndo").mockRejectedValueOnce(new Error("storage unavailable"));
    await expect(actions.decideUndo(run.record, approval.token, true)).rejects.toThrow("storage unavailable");
    expect(await world()).toEqual(before);
    expect((await store.getRun(run.record.id, "rina"))?.status).toBe("approved");
    expect(await store.monthSpend("rina", "S1", time)).toBe(spend);
    await expect(actions.decideUndo(run.record, approval.token, true)).resolves.toMatchObject({status:"reverted"});
  });

  it("puts a task on the list for seven days, once, and at no cost", async () => {
    const { actions, fetch } = setup();
    const run = await approved(TASK);
    const [first, second] = [await actions.carryOut(run), await actions.carryOut(run)];
    expect(first).toEqual(second);
    expect(first).toMatchObject({ status: "approved", execution: { status: "executed", order: null, catalogVersion: null, task: { task: "cek_hasil", status: "berjalan", dueAt: "2027-01-06T05:00:00.000Z" } } });
    expect((await world()).tasks).toHaveLength(1);
    expect(fetch).not.toHaveBeenCalled();
    expect(await store.monthSpend("rina", "S1", time)).toBe(0);
    // The same check from another run adds nothing.
    expect(await actions.carryOut(await approved(TASK))).toMatchObject({ execution: { status: "failed", problem: "sudah_aktif" } });
    wait(7 * 24 * 60);
    expect(await actions.view(run.record)).toMatchObject({ task: { status: "jatuh_tempo" } });
    // Once it is due, the next check may be planned.
    expect((await actions.inEffect("rina", "S1")).tasks).toEqual([]);
  });

  it("ticks a task off, or takes it back, but not both", async () => {
    const { actions } = setup();
    const done = (await approved({ ...TASK, task: "kurangi_limbah", ingredient: "susu" })).record;
    await expect(actions.finishTask(done)).rejects.toThrow("bukan_tugas");
    await actions.carryOut((await store.getRun(done.id, "rina"))!);
    expect(await actions.finishTask(done)).toMatchObject({ task: { status: "selesai", ingredient: "susu" } });
    await actions.finishTask(done);
    await expect(actions.askUndo(done)).rejects.toThrow("tugas_sudah_selesai");
    // Wasting less is a habit, so it is not proposed again.
    expect((await actions.inEffect("rina", "S1")).tasks).toEqual(["kurangi_limbah"]);

    const undone = await approved(TASK);
    await actions.carryOut(undone);
    const { impact, approval } = await actions.askUndo(undone.record);
    expect(impact).toEqual({ type: "tugas", task: "cek_hasil" });
    expect(await actions.decideUndo(undone.record, approval.token, true)).toMatchObject({ status: "reverted", task: { status: "dibatalkan" } });
    await expect(actions.finishTask(undone.record)).rejects.toThrow("sudah_dikembalikan");
    expect((await actions.inEffect("rina", "S1")).tasks).toEqual(["kurangi_limbah"]);
    expect(await types()).toEqual(["disetujui", "tugas_dibuat", "selesai", "tugas_selesai", "disetujui", "tugas_dibuat", "selesai", "minta_dikembalikan", "tugas_dibatalkan"]);
  });

  it("orders the sample and writes to the team only", async () => {
    const { actions, mails } = setup();
    const outcome = await actions.carryOut(await approved(SAMPLE));
    expect(outcome).toMatchObject({ status: "approved", execution: { status: "executed", order: { number: "PO-0001", cost: 149_000, quantity: 12 }, email: { status: "terkirim", id: "email-1" } } });
    expect(mails()).toHaveLength(1);
    expect(mails()[0]).toMatchObject({ to: ["tim@chronos.test"], subject: "[Demo CHRONOS] Permintaan sampel susu ke Hedon Fresh" });
    // The real address is shown in the text, and never used as a recipient.
    expect(mails()[0].text).toContain("sales@pemasok-asli.test");
    expect(mails()[0].text).toContain("https://www.tokopedia.com/find/susu");
    expect(await types()).toEqual(["disetujui", "pesanan_dibuat", "selesai", "email"]);
  });

  it("orders once and writes once when ten requests come at the same time", async () => {
    const { actions, fetch } = setup();
    const run = await approved(SAMPLE);
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => actions.carryOut(run)));
    expect(results.some((r) => r.status === "fulfilled")).toBe(true);
    for (const r of results) if (r.status === "rejected") expect(r.reason).toMatchObject({ code: "sedang_dijalankan" });
    await actions.carryOut(run);
    expect(fetch).toHaveBeenCalledOnce();
    expect((await world()).orders).toHaveLength(1);
  });

  it("gives simultaneous orders different numbers", async () => {
    const { actions } = setup();
    const runs = [await approved(SAMPLE), await approved(SAMPLE), await approved(SAMPLE)];
    await Promise.all(runs.map((r) => actions.carryOut(r)));
    expect((await world()).orders.map((o) => o.number).sort()).toEqual(["PO-0001", "PO-0002", "PO-0003"]);
  });

  it.each([
    [422, "gagal"],
    [500, "tidak_pasti"],
    [408, "tidak_pasti"],
  ] as const)("keeps the order without blind resends after HTTP %i", async (code, email) => {
    const { actions, mails } = setup(() => new Response("{}", { status: code }));
    const run = await approved(SAMPLE);
    const first = await actions.carryOut(run);
    expect(first).toMatchObject({ execution: { status: "executed", order: { number: "PO-0001" }, email: { status: email } } });
    wait(5);
    expect(await actions.carryOut(run)).toEqual(first);
    expect(mails()).toHaveLength(1);
  });

  it("reconciles a lost commit response and duplicate execute", async () => {
    const { actions, mails } = setup();
    const run = await approved(SAMPLE);
    const commit = store.commitOrder.bind(store);
    vi.spyOn(store, "commitOrder").mockImplementationOnce(async input => {
      await commit(input);
      throw new Error("lost response");
    });
    const first = await actions.carryOut(run);
    expect(await actions.carryOut(run)).toEqual(first);
    expect((await world()).orders).toHaveLength(1);
    expect(await store.readJob("rina", run.record.id)).toMatchObject({ status: "sent", message_id: "email-1" });
    expect(mails()).toHaveLength(1);
  });

  it("reports uncertainty when the commit and lookup responses are both lost", async () => {
    const { actions, mails } = setup();
    const run = await approved(SAMPLE);
    const commit = store.commitOrder.bind(store);
    vi.spyOn(store, "commitOrder").mockImplementationOnce(async input => {
      await commit(input);
      throw new Error("lost response");
    });
    vi.spyOn(store, "readJob").mockRejectedValueOnce(new Error("unreachable"));
    expect(await actions.carryOut(run)).toMatchObject({ execution: { status: "unknown" } });
    expect(mails()).toHaveLength(0);
    expect(await actions.carryOut(run)).toMatchObject({ execution: { order: { number: "PO-0001" } } });
    expect((await world()).orders).toHaveLength(1);
    expect(mails()).toHaveLength(1);
  });

  it("recovers after a crash after commit, even with two workers", async () => {
    const { actions, fetch } = setup();
    const run = await approved(SAMPLE);
    vi.spyOn(store, "claimJobs").mockRejectedValueOnce(new Error("offline"));
    await actions.carryOut(run);
    expect(await store.readJob("rina", run.record.id)).toMatchObject({ status: "queued" });
    const { outbox } = await import("./outbox");
    const worker = outbox({ store, config: { email: MAIL }, log: vi.fn(), now: () => time, fetch: fetch as typeof globalThis.fetch });
    await Promise.all([worker.drainOutbox(time, 10), worker.drainOutbox(time, 10)]);
    expect(fetch).toHaveBeenCalledOnce();
    expect((await world()).orders).toHaveLength(1);
    expect(await actions.view(run.record)).toMatchObject({ email: { id: "email-1" } });
  });

  it("cancels queued mail on reset and ignores a late event in the new generation", async () => {
    const { actions, fetch } = setup();
    const run = await approved(SAMPLE);
    vi.spyOn(store, "claimJobs").mockRejectedValueOnce(new Error("offline"));
    await actions.carryOut(run);
    await actions.reset("rina", "S1");
    expect(await store.readJob("rina", run.record.id)).toMatchObject({ status: "cancelled" });
    expect(await store.claimJobs(time, 5, "worker")).toEqual([]);
    await actions.delivered({ owner: "rina", scenarioId: "S1", runId: run.record.id, messageId: "late", delivery: "sampai" });
    expect((await world()).history).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("escalates unresolved mail without resending and releases undo and reset", async () => {
    const { actions, fetch, log } = setup(() => new Response(null, { status: 503 }));
    const worker = outbox({ store, now: () => time, config: { email: MAIL }, log, fetch });
    const run = await approved(SAMPLE);
    await actions.carryOut(run);
    expect(await worker.drainOutbox(wait(14), 1)).toBe(0);
    expect(await worker.drainOutbox(wait(1), 1)).toBe(1);
    expect(await store.readJob("rina", run.record.id)).toMatchObject({ status: "held", attempts: 1 });
    expect(await actions.view(run.record)).toMatchObject({ email: { status: "tidak_pasti", needsOwnerReview: true } });
    const { approval } = await actions.askUndo(run.record);
    await actions.decideUndo(run.record, approval.token, true);
    await actions.reset("rina", "S1");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("accepts a signed delivery after escalation without another send", async () => {
    const { actions, fetch, log } = setup(() => new Response(null, { status: 503 }));
    const worker = outbox({ store, now: () => time, config: { email: MAIL }, log, fetch });
    const run = await approved(SAMPLE);
    await actions.carryOut(run);
    await worker.drainOutbox(wait(15), 1);
    await actions.delivered({ owner: "rina", scenarioId: "S1", runId: run.record.id, messageId: "late", delivery: "sampai" });
    expect(await actions.view(run.record)).toMatchObject({ email: { status: "terkirim", id: "late" } });
    expect(await worker.drainOutbox(wait(15), 1)).toBe(0);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("charges quota once for four attempts of the same message", async () => {
    const { actions, fetch, log } = setup(() => Response.json({ name: "rate_limit_exceeded" }, { status: 429 }));
    const worker = outbox({ store, now: () => time, config: { email: MAIL }, log, fetch });
    const quota = vi.spyOn(store, "takeQuota");
    const run = await approved(SAMPLE);
    await actions.carryOut(run);
    for (const minutes of [1, 5, 15]) await worker.drainOutbox(wait(minutes), 1);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(quota).toHaveBeenCalledOnce();
  });

  it("holds reset and undo during unknown delivery, then accepts a matching webhook", async () => {
    const { actions, fetch } = setup(() => new Response(null, { status: 503 }));
    const run = await approved(SAMPLE);
    await actions.carryOut(run);
    const { approval } = await actions.askUndo(run.record);
    await expect(actions.reset("rina", "S1")).rejects.toThrow("sedang_dijalankan");
    await expect(actions.decideUndo(run.record, approval.token, true)).rejects.toThrow("sedang_dijalankan");
    expect(await store.monthSpend("rina", "S1", time)).toBe(199_000);
    await actions.delivered({ owner: "rina", scenarioId: "S1", runId: run.record.id, messageId: "resolved", delivery: "sampai" });
    await actions.decideUndo(run.record, approval.token, true);
    expect(await store.monthSpend("rina", "S1", time)).toBe(0);
    expect(fetch).toHaveBeenCalledOnce();
  });

  if (name === "PostgreSQL") it("rolls back the order cancellation, budget and queue if audit insertion fails", async () => {
    const { actions } = setup();
    const run = await approved(SAMPLE);
    vi.spyOn(store, "claimJobs").mockRejectedValueOnce(new Error("offline"));
    await actions.carryOut(run);
    const { approval } = await actions.askUndo(run.record);
    const before = await world();
    await database.db.exec("alter table agent_audit_log add constraint test_abort check (kind not in ('reverted','reset')) not valid");
    try {
      await expect(actions.decideUndo(run.record, approval.token, true)).rejects.toThrow("test_abort");
      await expect(actions.reset("rina", "S1")).rejects.toThrow("test_abort");
      expect(await store.readJob("rina", run.record.id)).toMatchObject({ status: "queued" });
      expect(await store.monthSpend("rina", "S1", time)).toBe(199_000);
      expect(await world()).toEqual(before);
    } finally {
      await database.db.exec("alter table agent_audit_log drop constraint test_abort");
    }
  });

  it("says so when no mail service is set up or the device sent enough", async () => {
    const silent = setup(undefined, null);
    expect(await silent.actions.carryOut(await approved(SAMPLE))).toMatchObject({ execution: { status: "executed", email: { status: "tidak_diatur" } } });
    expect(silent.fetch).not.toHaveBeenCalled();
    const { actions, fetch } = setup();
    const emails = [];
    for (let i = 0; i < 6; i++) {
      const outcome = await actions.carryOut(await approved({ ...SAMPLE, cost: 10_000, maxCost: 60_000 }));
      emails.push(outcome.status === "approved" ? outcome.execution.email?.status : outcome.status);
    }
    expect(emails).toEqual([...Array(5).fill("terkirim"), "jatah_habis"]);
    expect(fetch).toHaveBeenCalledTimes(5);
    expect((await world()).orders).toHaveLength(7);
  });

  it("does nothing without an approval, long after it, or for a proposal that was changed", async () => {
    const { actions, fetch } = setup();
    const waiting = record(SAMPLE);
    await store.saveRun(waiting, { tokenHash: "x", expiresAt: start });
    await expect(actions.carryOut((await store.getRun(waiting.id, "rina"))!)).rejects.toMatchObject({ code: "belum_disetujui" });
    const changed = await approved(SAMPLE, { proposalHash: "hash-of-another-proposal" });
    await expect(actions.carryOut(changed)).rejects.toMatchObject({ code: "persetujuan_tidak_cocok" });
    const old = await approved(SAMPLE);
    wait(24 * 60);
    await expect(actions.carryOut(old)).rejects.toMatchObject({ code: "kedaluwarsa" });
    expect(fetch).not.toHaveBeenCalled();
    expect((await world()).orders).toEqual([]);
  });

  describe("when the price moves", () => {
    it.each([[5, 1], [-5, 1], [6, 0], [-6, 0]])("%i percent leads to %i orders", async (percent, orders) => {
      const { actions } = setup();
      const run = await approved(SAMPLE);
      await actions.movePrice(run.record, percent);
      const outcome = await actions.carryOut(run);
      expect(outcome.status).toBe(orders ? "approved" : "perlu_persetujuan_baru");
      expect((await world()).orders).toHaveLength(orders);
    });

    it("never pays more than the approved limit, however small the change", async () => {
      const { actions } = setup();
      const run = await approved({ ...SAMPLE, shippingKnown: true, maxCost: SAMPLE.cost });
      await actions.movePrice(run.record, 1);
      expect((await actions.carryOut(run)).status).toBe("perlu_persetujuan_baru");
    });

    it("asks with the new price, and the old approval is worth nothing", async () => {
      const { actions, fetch } = setup();
      const run = await approved(SAMPLE);
      await actions.movePrice(run.record, 20);
      const outcome = await actions.carryOut(run);
      if (outcome.status !== "perlu_persetujuan_baru") throw new Error(outcome.status);
      expect(outcome.proposal).toMatchObject({ action: { cost: 178_800, maxCost: 228_800 }, reason: expect.stringContaining("Rp178.800") });
      expect(await store.monthSpend("rina", "S1", time)).toBe(0);
      await expect(actions.carryOut(run)).rejects.toMatchObject({ code: "persetujuan_tidak_cocok" });
      expect(fetch).not.toHaveBeenCalled();
      const tokenHash = approvalHash(outcome.approval.token, outcome.approval.proposalHash);
      expect(await store.decide({ id: run.record.id, owner: "rina", tokenHash, now: time, approve: true })).toBe("approved");
      expect(await actions.carryOut((await store.getRun(run.record.id, "rina"))!)).toMatchObject({ execution: { status: "executed", order: { cost: 178_800 } } });
    });

    it("drops the action when the new price breaks a rule of the owner", async () => {
      const { actions } = setup();
      const rules = { ...DEFAULT_RULES, maxSpendPerAction: 200_000 };
      const run = await approved(SAMPLE, { rules });
      await actions.movePrice(run.record, 50);
      expect(await actions.carryOut(run)).toEqual({ status: "dibatalkan_aturan", violations: [expect.stringContaining("per tindakan")] });
      expect((await store.getRun(run.record.id, "rina"))?.status).toBe("superseded");
      expect((await world()).orders).toEqual([]);
    });
  });

  describe("starting the demo over", () => {
    it("empties one shop, and an old approval cannot order in it again", async () => {
      const { actions, mails } = setup();
      const [run, promo, elsewhere] = [await approved(SAMPLE), await approved(PROMO), await approved(PROMO, { scenarioId: "S2" })];
      for (const r of [run, promo, elsewhere]) await actions.carryOut(r);
      await actions.reset("rina", "S1");
      expect(await world()).toEqual({ generation: 1, orders: [], tasks: [], catalog: [], executions: [], history: [], quotes: {}, months: [], reports: [] });
      // This request had read its approval just before the reset.
      await expect(actions.carryOut(run)).rejects.toMatchObject({ code: "persetujuan_tidak_cocok" });
      expect((await world()).orders).toEqual([]);
      expect(mails()).toHaveLength(1);
      expect((await store.readWorld("rina", "S2"))!.world.catalog).toHaveLength(1);
      expect(await actions.carryOut(await approved(SAMPLE))).toMatchObject({ execution: { status: "executed", order: { number: "PO-0001" } } });
    });

    it("waits for reconciliation after losing a worker and ignores late webhook after reset", async () => {
      const { actions } = setup(() => new Promise<Response>(() => {}));
      const run = await approved(SAMPLE);
      void actions.carryOut(run);
      await vi.waitFor(async () => expect((await world()).orders).toHaveLength(1));
      await expect(actions.reset("rina", "S1")).rejects.toMatchObject({ code: "sedang_dijalankan" });
      expect(await store.getRun(run.record.id, "rina")).not.toBeNull();
      wait(2);
      await actions.carryOut(run);
      await expect(actions.reset("rina", "S1")).rejects.toMatchObject({ code: "sedang_dijalankan" });
      const event = { owner: "rina", scenarioId: "S1", runId: run.record.id, messageId: "mail", delivery: "sampai" } as const;
      await actions.delivered(event);
      await actions.reset("rina", "S1");
      await actions.delivered(event);
      expect((await world()).history).toEqual([]);
      expect((await world()).orders).toEqual([]);
    });

    it("does not let a slow request bring the old shop back", async () => {
      const { actions } = setup();
      await actions.carryOut(await approved(PROMO));
      const old = (await store.readWorld("rina", "S1"))!;
      await actions.reset("rina", "S1");
      expect(await store.writeWorld({ owner: "rina", scenarioId: "S1", version: old.version, world: old.world, now: time })).toBe(false);
    });
  });

  describe("REWIND", () => {
    it("switches a promo on and off again without touching a later one", async () => {
      const { actions, fetch } = setup();
      const promo = await approved(PROMO);
      const bundle = await approved({ type: "aktifkan_promo", promo: "bundle", offer: null });
      expect(await actions.carryOut(promo)).toMatchObject({ execution: { status: "executed", catalogVersion: 2, order: null, email: null } });
      await actions.carryOut(bundle);
      const { impact, approval } = await actions.askUndo(promo.record);
      expect(impact).toEqual({ type: "katalog", change: "promo", version: 3, activeAfter: ["bundle"] });
      expect((await world()).catalog.at(-1)?.active).toEqual(["promo", "bundle"]);
      expect(await actions.decideUndo(promo.record, approval.token, true)).toMatchObject({ status: "reverted", catalogVersion: 4 });
      expect((await world()).catalog.map((v) => v.active)).toEqual([["promo"], ["promo", "bundle"], ["bundle"]]);
      expect(fetch).not.toHaveBeenCalled();
      // It can be switched on again later, by a new run.
      expect(await actions.carryOut(await approved(PROMO))).toMatchObject({ execution: { catalogVersion: 5 } });
    });

    it("does not count a promo that was already on, so undoing cannot switch it off", async () => {
      const { actions } = setup();
      await actions.carryOut(await approved(PROMO));
      const second = await approved(PROMO);
      expect(await actions.carryOut(second)).toMatchObject({ execution: { status: "failed", problem: "sudah_aktif" } });
      await expect(actions.askUndo(second.record)).rejects.toMatchObject({ code: "belum_dijalankan" });
      expect((await world()).catalog).toHaveLength(1);
    });

    it("cancels an order and frees its budget, once", async () => {
      const { actions, fetch } = setup();
      const run = await approved(SAMPLE);
      await actions.carryOut(run);
      expect(await store.monthSpend("rina", "S1", time)).toBe(199_000);
      const { impact, approval } = await actions.askUndo(run.record);
      expect(impact).toEqual({ type: "pesanan", number: "PO-0001", cost: 149_000, emailStays: true });
      const results = await Promise.allSettled([1, 2, 3].map(() => actions.decideUndo(run.record, approval.token, true)));
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(await store.monthSpend("rina", "S1", time)).toBe(0);
      const after = (await store.getRun(run.record.id, "rina"))!;
      expect(await actions.carryOut(after)).toMatchObject({ execution: { status: "reverted", order: { status: "dibatalkan" } } });
      expect(fetch).toHaveBeenCalledOnce();
      expect((await types()).filter((t) => t === "pesanan_dibatalkan")).toHaveLength(1);
      expect((await world()).supplies?.["web-susu-1"]?.availableMl).toBe(500_000);
    });

    it("needs its own fresh token, and stops when the owner says no", async () => {
      const { actions } = setup();
      const run = await approved(SAMPLE);
      await actions.carryOut(run);
      const first = await actions.askUndo(run.record);
      const second = await actions.askUndo(run.record);
      await expect(actions.decideUndo(run.record, first.approval.token, true)).rejects.toMatchObject({ code: "persetujuan_tidak_cocok" });
      expect(await actions.decideUndo(run.record, second.approval.token, false)).toMatchObject({ status: "executed" });
      await expect(actions.decideUndo(run.record, second.approval.token, true)).rejects.toMatchObject({ code: "persetujuan_tidak_cocok" });
      const third = await actions.askUndo(run.record);
      wait(30);
      await expect(actions.decideUndo(run.record, third.approval.token, true)).rejects.toMatchObject({ code: "kedaluwarsa" });
    });

    it("cannot call back an order that was shipped, even with a token from before", async () => {
      const { actions } = setup();
      const run = await approved(SAMPLE);
      await actions.carryOut(run);
      wait(24 * 60 - 10);
      const { approval } = await actions.askUndo(run.record);
      wait(15);
      await expect(actions.decideUndo(run.record, approval.token, true)).rejects.toMatchObject({ code: "tidak_bisa_dibatalkan" });
      expect(await actions.view(run.record)).toMatchObject({ status: "executed", order: { status: "dikirim" } });
    });
  });
});

describe("emailFromEnv", () => {
  it("needs a key and clean addresses of the team", () => {
    const env = { RESEND_API_KEY: "re_x", TEAM_INBOX: "a@tim.test, B@tim.test" };
    expect(emailFromEnv(env)?.inbox).toEqual(["a@tim.test", "b@tim.test"]);
    expect(emailFromEnv({ ...env, RESEND_API_KEY: "" })).toBeNull();
    for (const TEAM_INBOX of ["", " , ", "bukan email", "a@tim.test, salah", "a@tim.test\nbcc: x@lain.test"]) expect(emailFromEnv({ ...env, TEAM_INBOX })).toBeNull();
  });
});
