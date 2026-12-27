import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { generateDataset } from "@/lib/data/generate";
import { ASSUMPTIONS } from "@/lib/data/scenario";
import { DEFAULT_RULES } from "@/lib/policy/echo";
import { jakartaDay } from "@/lib/server/clock";
import { memoryStore } from "@/lib/server/memory-store";
import { sqlStore, supabaseRpc } from "@/lib/server/sql-store";
import { MAX_UPLOADS, type AgentStore, type RunRecord, type Upload } from "@/lib/server/store";
import { testDatabase } from "@/lib/server/test-database";
import { emptyWorld } from "@/lib/server/world";

let database: Awaited<ReturnType<typeof testDatabase>>;

beforeAll(async () => {
  database = await testDatabase();
}, 60_000);

const now = new Date("2026-12-30T05:00:00Z");
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
const day = jakartaDay(now);
const TOKEN = "hash-of-token";
const dataset = generateDataset("S1", 1);

function record(cost: number, overrides: Partial<RunRecord> = {}): RunRecord {
  const action = { type: "pesan_sampel", supplierId: "B", supplierName: "Pemasok B", ingredient: "susu", quantity: 2, unit: "L", cost, shippingKnown: true, maxCost: cost };
  return {
    id: crypto.randomUUID(), owner: "rina", createdAt: now.toISOString(), scenarioId: "S1", snapshotId: "snap", goal: "Laba 25 juta",
    targetProfit: 25_000_000, assumptions: ASSUMPTIONS, rules: { ...DEFAULT_RULES, maxSpendPerMonth: 100_000 }, mode: "ai", steps: [], revisedFrom: null, followUp: null, proposalHash: "h",
    result: { status: "usulan_siap", calls: 1, plan: [], tested: [], offers: [], proposal: { action } } as unknown as RunRecord["result"],
    ...overrides,
  };
}

// Both stores have to behave the same, so both pass the same tests.
describe.each<[string, () => AgentStore]>([
  ["memory", memoryStore],
  ["PostgreSQL", () => sqlStore(database.rpc)],
])("the %s store", (name, create) => {
  let store: AgentStore;
  beforeEach(async () => {
    store = create();
    if (name === "PostgreSQL") await database.clear();
  });
  const take = (limits: Record<string, number>, lease: string | null = null, at = now) =>
    store.takeQuota({
      day: jakartaDay(at), now: at,
      quotas: Object.entries(limits).map(([key, limit]) => ({ key, limit })),
      lease: lease ? { key: lease, id: "1", seconds: 60 } : null,
    });

  it("counts up to the limit and starts again the next day", async () => {
    expect(await take({ a: 2 })).toEqual({ ok: true, used: [1] });
    expect(await take({ a: 2 })).toEqual({ ok: true, used: [2] });
    expect(await take({ a: 2 })).toEqual({ ok: false, reason: "limit", key: "a" });
    expect(await take({ a: 2 }, null, later(24 * 60))).toEqual({ ok: true, used: [1] });
    expect(await take({ b: 0 })).toMatchObject({ ok: false });
  });

  it("takes nothing when one of the quotas is full", async () => {
    await take({ ip: 1 });
    expect(await take({ device: 5, ip: 1 })).toEqual({ ok: false, reason: "limit", key: "ip" });
    expect(await store.readQuota(day, ["device", "ip", "none"])).toEqual([0, 1, 0]);
  });

  it("never lets simultaneous requests past the limit", async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => take({ a: 3, b: 100 })));
    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect(await store.readQuota(day, ["a", "b"])).toEqual([3, 3]);
  });

  it("allows one run at a time per device, without charging for the second", async () => {
    expect(await take({ a: 9 }, "device")).toMatchObject({ ok: true });
    expect(await take({ a: 9 }, "device")).toEqual({ ok: false, reason: "busy" });
    expect(await store.readQuota(day, ["a"])).toEqual([1]);
    await store.releaseLease({ key: "device", id: "someone else", seconds: 0 });
    expect(await take({ a: 9 }, "device")).toMatchObject({ ok: false });
    await store.releaseLease({ key: "device", id: "1", seconds: 0 });
    expect(await take({ a: 9 }, "device")).toMatchObject({ ok: true });
  });

  it("frees a device whose run never reported back", async () => {
    await take({ a: 9 }, "device");
    expect(await take({ a: 9 }, "device", later(2))).toMatchObject({ ok: true });
  });

  const save = async (run: RunRecord) => {
    await store.saveRun(run, { tokenHash: TOKEN, expiresAt: later(30) });
    return run;
  };
  const decide = (run: RunRecord, overrides = {}) => store.decide({ id: run.id, owner: run.owner, tokenHash: TOKEN, now, approve: true, ...overrides });

  const replacementApproval = { tokenHash: "replacement-token", expiresAt: later(40) };

  it("replacement rollback preserves the original approval, price and audit", async () => {
    const old = await save(record(100));
    const duplicate = await save(record(200));
    const world = { ...emptyWorld(), quotes: { [old.id]: 130 } };
    await store.writeWorld({ owner: old.owner, scenarioId: "S1", version: 0, world, now });
    await expect(store.replaceRun(old.id, { ...duplicate, worldVersion: 1 }, replacementApproval)).rejects.toThrow();
    expect((await store.getRun(old.id, old.owner))?.status).toBe("pending_approval");
    expect(await store.readWorld(old.owner, "S1")).toEqual({ version: 1, world });
    expect(await store.readAudit(old.owner, "S1")).toHaveLength(2);
  });

  it("decision races replacement and only the winner commits", async () => {
    const old = await save(record(100));
    const next = record(200);
    const [decision, replaced] = await Promise.all([decide(old), store.replaceRun(old.id, next, replacementApproval)]);
    const replacement = await store.getRun(next.id, old.owner);
    if (decision === "approved") {
      expect(replaced).toBe(false);
      expect(replacement).toBeNull();
    } else {
      expect(decision).toBe("already_decided");
      expect(replaced).toBe(true);
      expect(replacement?.status).toBe("pending_approval");
    }
  });

  it("rejects replacement on stale versions, snapshots, generations, expiry and refusal", async () => {
    const old = await save(record(100));
    for (const patch of [{ generation: 1 }, { worldVersion: 1 }, { snapshotId: "stale" }, { createdAt: later(31).toISOString() }]) {
      expect(await store.replaceRun(old.id, record(200, patch), replacementApproval)).toBe(false);
    }
    expect(await decide(old, { approve: false })).toBe("rejected");
    expect(await store.replaceRun(old.id, record(200), replacementApproval)).toBe(false);
    expect(await decide(old)).toBe("already_decided");
    expect((await store.readAudit(old.owner, "S1")).map(a => a.kind)).toEqual(["rejected", "pending_approval"]);
  });

  it("audit survives reset and remains scoped to the active generation", async () => {
    const old = await save(record(100, { goal: "private prompt" }));
    await decide(old);
    expect(await store.readAudit("other", "S1")).toEqual([]);
    const audit = await store.readAudit(old.owner, "S1");
    expect(audit).toHaveLength(2);
    expect(audit[1].parameters).toMatchObject({ schemaVersion: 1, supplierId: "B", quotedCost: 100, quantity: 2 });
    expect(JSON.stringify(audit)).not.toMatch(/private prompt|hash-of-token/);
    expect(await store.resetScenario(old.owner, "S1", 0, now)).toBe("ok");
    expect(await store.readAudit(old.owner, "S1")).toEqual([]);
    await expect(save(record(200))).rejects.toThrow();
    if (name === "PostgreSQL") {
      const rows = await database.db.query("select kind from agent_audit_log where run_id = $1", [old.id]);
      expect(rows.rows).toHaveLength(2);
    }
  });

  it("gives a run back to its owner only", async () => {
    const run = await save(record(40_000));
    expect(await store.getRun(run.id, "rina")).toMatchObject({ record: run, status: "pending_approval" });
    expect(await store.getRun(run.id, "orang lain")).toBeNull();
    expect(await store.getRun(crypto.randomUUID(), "rina")).toBeNull();
  });

  it("accepts one decision only", async () => {
    const run = await save(record(40_000));
    const results = await Promise.all([decide(run), decide(run), decide(run, { approve: false })]);
    expect(results.filter((r) => r === "already_decided")).toHaveLength(2);
    expect(await store.monthSpend("rina", "S1", now)).toBe(results.includes("approved") ? 40_000 : 0);
  });

  it("refuses a wrong token, another owner, and a late answer", async () => {
    const run = await save(record(40_000));
    expect(await decide(run, { tokenHash: "salah" })).toBe("wrong_token");
    expect(await decide(run, { owner: "orang lain" })).toBe("not_found");
    expect(await decide(run, { now: later(30) })).toBe("expired");
    expect(await store.monthSpend("rina", "S1", now)).toBe(0);
  });

  it("does not let two waiting proposals break the monthly budget together", async () => {
    const first = await save(record(60_000));
    const second = await save(record(60_000));
    expect((await Promise.all([decide(first), decide(second)])).sort()).toEqual(["approved", "over_budget"]);
    expect(await store.monthSpend("rina", "S1", now)).toBe(60_000);
    expect(await store.monthSpend("orang lain", "S1", now)).toBe(0);
    expect(await store.monthSpend("rina", "S2", now)).toBe(0);
    expect(await decide(await save(record(60_000, { scenarioId: "S2" })))).toBe("approved");
    expect(await store.monthSpend("rina", "S1", new Date("2027-01-02T00:00:00Z"))).toBe(0);
  });

  it("counts a month in Jakarta time", async () => {
    const run = await save(record(10_000));
    const newYearInJakarta = new Date("2026-12-31T18:00:00Z");
    await store.saveRun({ ...run, id: crypto.randomUUID() }, null);
    expect(await store.decide({ id: run.id, owner: "rina", tokenHash: TOKEN, now, approve: true })).toBe("approved");
    expect(await store.monthSpend("rina", "S1", newYearInJakarta)).toBe(0);
  });

  it("still counts the first day of a long month on the last", async () => {
    const first = new Date("2027-01-01T03:00:00Z");
    const last = new Date("2027-01-31T10:00:00Z");
    const run = record(60_000, { createdAt: first.toISOString() });
    await store.saveRun(run, { tokenHash: TOKEN, expiresAt: later(100_000) });
    expect(await decide(run, { now: first })).toBe("approved");
    await store.saveRun(record(1, { createdAt: last.toISOString() }), null);
    expect(await store.monthSpend("rina", "S1", last)).toBe(60_000);
  });

  it("replaces a waiting proposal, but not an approved one", async () => {
    const waiting = await save(record(1));
    expect(await store.supersede(waiting.id, "rina")).toBe(true);
    expect(await decide(waiting)).toBe("already_decided");
    const approved = await save(record(1));
    await decide(approved);
    expect(await store.supersede(approved.id, "rina")).toBe(false);
    const other = await save(record(1));
    await store.supersede(other.id, "orang lain");
    expect(await decide(other)).toBe("approved");
  });

  it("has nothing to decide on a run without a proposal", async () => {
    const run = record(0);
    await store.saveRun(run, null);
    expect(await decide(run)).toBe("not_found");
  });

  it("opens an approved run again with a new price and a new token, once", async () => {
    const run = await save(record(40_000));
    const dearer = { ...record(60_000), id: run.id };
    const approval = { tokenHash: "new-hash", expiresAt: later(60) };
    expect(await store.reopen(dearer, approval)).toBe(false);
    await decide(run);
    expect(await store.reopen({ ...dearer, owner: "orang lain" }, approval)).toBe(false);
    expect(await store.reopen(dearer, approval)).toBe(true);
    expect(await store.reopen(dearer, approval)).toBe(false);
    expect(await store.monthSpend("rina", "S1", now)).toBe(0);
    expect(await decide(run)).toBe("wrong_token");
    expect(await decide(run, { tokenHash: "new-hash", now: later(45) })).toBe("approved");
    expect(await store.monthSpend("rina", "S1", now)).toBe(60_000);
    expect(await store.reopen(dearer, null)).toBe(true);
    expect((await store.getRun(run.id, "rina"))?.status).toBe("superseded");
  });

  it("frees the budget of an undone action and keeps it closed", async () => {
    const run = await save(record(40_000));
    await store.markReverted(run.id, "rina");
    expect((await store.getRun(run.id, "rina"))?.status).toBe("pending_approval");
    await decide(run);
    await store.markReverted(run.id, "orang lain");
    expect(await store.monthSpend("rina", "S1", now)).toBe(40_000);
    await store.markReverted(run.id, "rina");
    expect(await store.monthSpend("rina", "S1", now)).toBe(0);
    expect(await store.supersede(run.id, "rina")).toBe(false);
    expect(await decide(run)).toBe("already_decided");
  });

  it("forgets the runs of one shop only, and none of the used quota", async () => {
    const [mine, otherShop, otherOwner] = [record(40_000), record(40_000, { scenarioId: "S2" }), record(40_000, { owner: "orang lain" })];
    for (const run of [mine, otherShop, otherOwner]) await save(run);
    await decide(mine);
    await take({ "device:rina": 5 });
    await store.clearRuns("rina", "S1");
    expect(await store.getRun(mine.id, "rina")).toBeNull();
    expect(await decide(mine)).toBe("not_found");
    expect(await store.monthSpend("rina", "S1", now)).toBe(0);
    expect(await store.getRun(otherShop.id, "rina")).not.toBeNull();
    expect(await store.getRun(otherOwner.id, "orang lain")).not.toBeNull();
    expect(await store.readQuota(day, ["device:rina"])).toEqual([1]);
    await store.clearRuns("rina", "S1");
  });

  it("lets only one of several writers save a shop, and keeps shops apart", async () => {
    const write = (version: number, price: number, owner = "rina") =>
      store.writeWorld({ owner, scenarioId: "S1", version, world: { ...emptyWorld(), quotes: { a: price } }, now });
    expect(await store.readWorld("rina", "S1")).toBeNull();
    expect((await Promise.all([write(0, 1), write(0, 2), write(0, 3)])).filter(Boolean)).toHaveLength(1);
    expect((await Promise.all([write(1, 4), write(1, 5)])).filter(Boolean)).toHaveLength(1);
    expect(await write(1, 6)).toBe(false);
    expect(await store.readWorld("rina", "S1")).toMatchObject({ version: 2, world: { quotes: { a: expect.any(Number) } } });
    expect(await store.readWorld("rina", "S2")).toBeNull();
    expect(await store.readWorld("orang lain", "S1")).toBeNull();
  });

  it("remembers the latest supplier offers", async () => {
    const first = { offers: [], savedAt: now.toISOString() };
    const second = { offers: [], savedAt: later(5).toISOString() };
    expect(await store.offerCache.get("susu L")).toBeNull();
    await store.offerCache.put("susu L", first);
    await store.offerCache.put("susu L", second);
    expect(await store.offerCache.get("susu L")).toEqual(second);
  });

  it("keeps uploads per owner, replaces a known one, and refuses the sixth", async () => {
    const upload = (n: string, savedAt = now): Upload => ({ info: { name: n, businessType: "kedai", current: dataset.current, measured: ["bundle"], savedAt: savedAt.toISOString() }, dataset });
    for (let i = 1; i <= MAX_UPLOADS; i++) expect(await store.putUpload("rina", `u${i}`, upload(`Usaha ${i}`, later(i)))).toBe(true);
    expect(await store.putUpload("rina", "u6", upload("Usaha 6"))).toBe(false);
    expect(await store.putUpload("rina", "u1", upload("Nama baru", later(10)))).toBe(true);
    expect(await store.getUpload("rina", "u1")).toEqual(upload("Nama baru", later(10)));
    expect((await store.listUploads("rina")).map((u) => [u.id, u.info.name])[0]).toEqual(["u1", "Nama baru"]);
    expect(await store.getUpload("budi", "u1")).toBeNull();
    expect(await store.listUploads("budi")).toEqual([]);
    await store.deleteUpload("budi", "u1");
    expect(await store.getUpload("rina", "u1")).not.toBeNull();
    await store.deleteUpload("rina", "u1");
    expect(await store.getUpload("rina", "u1")).toBeNull();
    expect(await store.putUpload("rina", "u6", upload("Usaha 6"))).toBe(true);
  });

  it("never stores more than the limit when uploads arrive together", async () => {
    const info = { name: "Usaha", businessType: "kedai", current: dataset.current, measured: [], savedAt: now.toISOString() };
    const saved = await Promise.all(Array.from({ length: 8 }, (_, i) => store.putUpload("rina", `u${i}`, { info, dataset })));
    expect(saved.filter(Boolean)).toHaveLength(MAX_UPLOADS);
  });

  it("adds up metrics per day", async () => {
    await store.addMetrics(day, { run_ai: 1, token: 5 });
    await store.addMetrics(day, { token: 7 });
    expect(await store.readMetrics(day)).toEqual({ run_ai: 1, token: 12 });
    expect(await store.readMetrics("2020-01-01")).toEqual({});
  });
});

describe("the database itself", () => {
  it("rolls back a decision when audit insertion fails", async () => {
    await database.clear();
    const store = sqlStore(database.rpc);
    const run = record(150);
    await store.saveRun(run, { tokenHash: TOKEN, expiresAt: later(30) });
    await database.db.exec("revoke insert on agent_audit_log from service_role");
    try {
      await expect(store.decide({ id: run.id, owner: run.owner, tokenHash: TOKEN, now, approve: true })).rejects.toThrow();
      expect((await store.getRun(run.id, run.owner))?.status).toBe("pending_approval");
      expect(await store.readAudit(run.owner, "S1")).toHaveLength(1);
    } finally {
      await database.db.exec("grant insert on agent_audit_log to service_role");
    }
  });

  const accessIssues = `
    select c.relname::text as name
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
      and starts_with(c.relname, 'agent_')
      and (not c.relrowsecurity
        or has_table_privilege($1::name, c.oid, 'select, insert, update, delete, truncate, references, trigger')
        or has_any_column_privilege($1::name, c.oid, 'select, insert, update, references'))
    union all
    select p.oid::regprocedure::text
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and starts_with(p.proname, 'agent_')
      and (has_function_privilege($1::name, p.oid, 'execute')
        or not has_function_privilege('service_role', p.oid, 'execute'))
    order by 1`;

  it.each([
    ["grant select on agent_upload to authenticated", "agent_upload"],
    ["alter table agent_world disable row level security", "agent_world"],
    ["grant execute on function agent_read_metrics(date) to public", "agent_read_metrics(date)"],
    ["revoke execute on function agent_read_metrics(date) from service_role", "agent_read_metrics(date)"],
  ])("detects access drift in an isolated transaction: %s", async (statement, expected) => {
    await database.db.transaction(async (tx) => {
      await tx.exec(statement);
      const { rows } = await tx.query<{ name: string }>(accessIssues, ["authenticated"]);
      expect(rows.map((row) => row.name)).toEqual([expected]);
      await tx.rollback();
    });
  });

  it.each(["anon", "authenticated"])("reserves agent tables and RPCs for the server (%s)", async (role) => {
    const { rows } = await database.db.query(accessIssues, [role]);
    expect(rows).toEqual([]);
  });

  it("is called the way Supabase expects", async () => {
    const calls: [string, RequestInit][] = [];
    const answering = supabaseRpc("https://db.test/", "sb_secret_test", (async (url: string, init: RequestInit) => (calls.push([url, init]), Response.json([1, 2]))) as typeof fetch);
    expect(await sqlStore(answering).readQuota("2027-01-02", ["a", "b"])).toEqual([1, 2]);
    const [url, init] = calls[0];
    expect(url).toBe("https://db.test/rest/v1/rpc/agent_read_quota");
    expect(init).toMatchObject({ method: "POST", headers: { apikey: "sb_secret_test" } });
    expect(new Headers(init.headers).has("authorization")).toBe(false);
    expect(JSON.parse(String(init.body))).toEqual({ p_day: "2027-01-02", p_keys: ["a", "b"] });
  });

  it("does not repeat the server's answer in an error", async () => {
    const failing = supabaseRpc("https://db.test/", "sb_secret_test", async () => new Response("rahasia", { status: 500 }));
    const error = await failing("agent_read_metrics", {}).catch((e: Error) => e.message);
    expect(error).toContain("500");
    expect(error).not.toMatch(/rahasia|sb_secret_test/);
  });
});
