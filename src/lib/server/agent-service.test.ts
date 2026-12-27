import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { StreamEvent } from "@/lib/agent/events";
import { rulePlanner } from "@/lib/agent/rule-planner";
import type { Message } from "@/lib/agent/types";
import { agentService, type ServiceDeps } from "@/lib/server/agent-service";
import { readConfig, type ServerConfig } from "@/lib/server/config";
import { memoryStore } from "@/lib/server/memory-store";
import { sqlStore } from "@/lib/server/sql-store";
import type { AgentStore } from "@/lib/server/store";
import { testDatabase } from "@/lib/server/test-database";

const SITE = "https://chronos.test";
const GOAL = "Naikkan laba jadi Rp25 juta per bulan tanpa menaikkan harga";
const JUDGE = "kode-juri-untuk-tes";
const ADMIN = "kode-admin-untuk-tes";
const ENV = {
  NODE_ENV: "test", VERCEL: "1", LLM_API_KEY: "sk-sangat-rahasia", LLM_BASE_URL: "https://model.internal.test/v1", LLM_MODEL: "utama",
  LLM_FALLBACK_MODEL: "cadangan", DEMO_SECRET: "x".repeat(32), DEMO_JUDGE_CODE: JUDGE, DEMO_ADMIN_CODE: ADMIN,
};

type ChatMessage = { role: string; content?: string; tool_call_id?: string; tool_calls?: { id: string; function: { name: string; arguments: string } }[] };

/** Speaks the real wire format, but the fixed rules answer. */
function fakeProvider(override?: (tools: string[], turn: number) => [name: string, args: unknown] | undefined) {
  let turn = 0;
  return vi.fn(async (_url: unknown, init?: RequestInit) => {
    init?.signal?.throwIfAborted();
    const body = JSON.parse(String(init?.body)) as { messages: ChatMessage[]; tools: { function: { name: string } }[] };
    const names = new Map(body.messages.flatMap((m) => (m.tool_calls ?? []).map((c) => [c.id, c.function.name] as const)));
    const messages = body.messages.map((m): Message =>
      m.role === "tool"
        ? { role: "tool", callId: m.tool_call_id!, name: names.get(m.tool_call_id!)!, content: m.content! }
        : m.role === "assistant" ? { role: "assistant", toolCalls: [] } : { role: "user", content: m.content! });
    const tools = body.tools.map((t) => ({ name: t.function.name, description: "", parameters: {} }));
    const forced = override?.(tools.map((t) => t.name), turn++);
    const [call] = (await rulePlanner().next({ messages, tools, signal: new AbortController().signal })).toolCalls;
    const chosen = forced ? { name: forced[0], arguments: JSON.stringify(forced[1]) } : { name: call.name, arguments: call.arguments };
    return Response.json({
      choices: [{ message: { role: "assistant", content: null, tool_calls: [{ id: crypto.randomUUID(), type: "function", function: chosen }] } }],
      usage: { prompt_tokens: 100, completion_tokens: 10 },
    });
  });
}

let database: Awaited<ReturnType<typeof testDatabase>>;
beforeAll(async () => {
  database = await testDatabase();
}, 60_000);
let newStore: () => AgentStore;

function setup(options: { env?: Record<string, string | undefined>; store?: AgentStore; fetch?: unknown; now?: () => Date } = {}) {
  const config: ServerConfig = readConfig({ ...ENV, ...options.env }, () => "random".repeat(8));
  const store = options.store ?? newStore();
  const provider = options.fetch ?? fakeProvider();
  const log = vi.fn();
  const work: Promise<void>[] = [];
  const service = agentService({
    config, store, log, now: options.now, fetch: provider as ServiceDeps["fetch"], background: (w) => void work.push(w),
  });
  return { service, store, log, provider: provider as ReturnType<typeof fakeProvider>, settled: () => Promise.all(work) };
}
type Setup = ReturnType<typeof setup>;

function request(path: string, body: unknown, headers: Record<string, string> = {}, signal?: AbortSignal) {
  return new Request(`${SITE}${path}`, {
    method: "POST", signal, body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", "x-forwarded-for": "203.0.113.7", ...headers },
  });
}
const cookieOf = (response: Response) => response.headers.get("set-cookie")?.split(";")[0] ?? "";
const eventsOf = async (response: Response) => (await response.text()).trim().split("\n").map((line) => JSON.parse(line) as StreamEvent);
const errorOf = async (response: Response) => [response.status, (await response.json()).error.code];
const pick = <T extends StreamEvent["type"]>(events: StreamEvent[], type: T) => events.filter((e): e is Extract<StreamEvent, { type: T }> => e.type === type);

async function run({ service }: Setup, cookie = "", body: object = {}, headers: Record<string, string> = {}) {
  const response = await service.start(request("/api/agent", { goal: GOAL, scenarioId: "S1", ...body }, { cookie, ...headers }));
  const events = await eventsOf(response);
  return { response, events, cookie: cookieOf(response) || cookie, start: pick(events, "run")[0], done: pick(events, "done")[0] };
}
type Run = Awaited<ReturnType<typeof run>>;
const revise = async ({ service }: Setup, { done, cookie }: Run, body: object) =>
  service.revise(request("/revise", body, { cookie }), done.runId);
const decide = ({ service }: Setup, { done, cookie }: Run, approve: boolean, overrides: object = {}) => {
  const { token, proposalHash } = done.approval!;
  return service.decide(request("/decision", { token, proposalHash, approve, ...overrides }, { cookie }), done.runId);
};

// A database may return the same data in another shape, so everything has to work with a real one too.
describe.each<[string, () => AgentStore]>([
  ["memory", memoryStore],
  ["PostgreSQL", () => sqlStore(database.rpc)],
])("with %s", (_, create) => {
  beforeEach(async () => {
    newStore = create;
    await database.clear();
  });

  describe("workspaces", () => {
    const get = (cookie: string, scenarioId = "S1") =>
      new Request(`${SITE}/sessions?scenarioId=${scenarioId}`, { headers: { cookie } });
    const changes = [{ field: "wasteSaving", value: 1_000_000 }];

    it("remembers the owner's last business and merges only that profile, clearing it on reset", async () => {
      const { service } = setup();
      const first = await service.saveProfile(request("/sessions", { scenarioId: "S1", profile: { worry: "bahan_mahal" } }));
      const cookie = cookieOf(first);
      expect(cookie).toBeTruthy();
      const save = (scenarioId: string, profile: object) => service.saveProfile(request("/sessions", { scenarioId, profile }, { cookie }));
      await save("S2", { started: true });
      expect(await (await service.lastScenario(get(cookie))).json()).toEqual({ scenarioId: "S2" });
      expect(await (await save("S1", { started: true })).json()).toEqual({ profile: { started: true, worry: "bahan_mahal" } });
      expect(await (await service.lastScenario(get(cookie))).json()).toEqual({ scenarioId: "S1" });
      expect(await (await service.lastScenario(get(""))).json()).toEqual({ scenarioId: null });
      expect(await (await service.sessions(get(""))).json()).toEqual({ profile: {}, sessions: [] });
      expect(await errorOf(await save("S1", { owner: "another" }))).toEqual([400, "tidak_valid"]);
      await service.reset(request("/reset", { scenarioId: "S1" }, { cookie }));
      expect(await (await service.sessions(get(cookie))).json()).toEqual({ profile: {}, sessions: [] });
      expect(await (await service.lastScenario(get(cookie))).json()).toEqual({ scenarioId: "S2" });
    });

    it("separates fresh sessions, updating only the resumed one and omitting unlabelled legacy runs", async () => {
      const s = setup();
      const first = await run(s, "", { module: "chronos" });
      expect(first.response.status).toBe(200);
      const { cookie } = first;
      const second = await run(s, cookie, { module: "chronos", goal: "Laba 20 juta" });
      const later = await s.service.ask(request("/ask", { message: "Kenapa?" }, { cookie }), first.done.runId);
      const answer = pick(await eventsOf(later), "done")[0];
      await run(s, cookie);
      const view = async (id: string) => (await (await s.service.read(get(cookie), id)).json()).run;
      expect(await view(second.done.runId)).toMatchObject({ followUp: null, sessionId: second.done.runId });
      expect(await view(answer.runId)).toMatchObject({ module: "chronos", sessionId: first.done.runId, followUp: { id: first.done.runId } });
      const list = async (who: string, id?: string) => (await (await s.service.sessions(get(who, id))).json()).sessions;
      expect(await list(cookie)).toMatchObject([
        { id: answer.runId, sessionId: first.done.runId, title: GOAL, status: "pending_approval", module: "chronos", snapshot: first.start.snapshotId },
        { id: second.done.runId, sessionId: second.done.runId },
      ]);
      const [current] = await list(cookie);
      expect(current.proposalId).toBe(first.done.runId);
      expect(Date.parse(current.expiresAt)).toBe(Date.parse(first.done.approval!.expiresAt));
      expect(current).not.toHaveProperty("token");
      expect(await list("")).toEqual([]);
      expect(await list(cookie, "S2")).toEqual([]);
      await s.service.reset(request("/reset", { scenarioId: "S1" }, { cookie }));
      expect(await list(cookie)).toEqual([]);
    });

    it("recomputes risk without replacing the source until an explicit revision", async () => {
      const s = setup({ env: { LLM_API_KEY: undefined } });
      const source = await run(s, "", { module: "chronos" });
      expect(source.response.status).toBe(200);
      const { cookie } = source;
      const sourceId = source.done.runId;
      const explanation = await s.service.ask(request("/ask", { message: "Kenapa strategi ini?" }, { cookie }), sourceId);
      const reply = pick(await eventsOf(explanation), "done")[0];
      expect(reply.result.status).toBe("jawaban");
      const body = { module: "domino", goal: "Bagaimana risikonya?", sourceId: reply.runId, changes };
      const risk = await run(s, cookie, body);
      expect(risk.done).toMatchObject({ saved: true, approval: null });
      expect(risk.done.result.tested.length).toBeGreaterThan(0);
      const view = async (id: string) => (await s.service.read(get(cookie), id)).json();
      expect((await view(risk.done.runId)).run).toMatchObject({
        sourceId, changes, module: "domino", sessionId: risk.done.runId, revisedFrom: null, followUp: null,
        dataSnapshotId: source.start.snapshotId, targetProfit: 25_000_000, assumptions: { wasteSaving: { base: 1_000_000 } },
      });
      expect((await view(sourceId)).status).toBe("pending_approval");
      const revision = { cause: "asumsi_berubah", changes };
      expect(await errorOf(await revise(s, risk, revision))).toEqual([409, "belum_ada_hasil"]);
      const revised = pick(await eventsOf(await revise(s, source, revision)), "done")[0];
      expect((await view(revised.runId)).run).toMatchObject({ module: "chronos", sessionId: sourceId, changes });
      const unchanged = await run(s, cookie, { module: "domino", goal: "Uji risiko", sourceId: revised.runId });
      expect(unchanged.response.status).toBe(200);
      expect(unchanged.done.approval).toBeNull();
      expect((await view(unchanged.done.runId)).run.assumptions).toEqual((await view(revised.runId)).run.assumptions);
      expect((await view(sourceId)).status).toBe("superseded");
      expect(await errorOf(await revise(s, source, revision))).toEqual([409, "sudah_diganti"]);
      expect(await errorOf(await s.service.start(request("/agent", { ...body, scenarioId: "S1" }, { cookie })))).toEqual([409, "sudah_diganti"]);
      expect(await errorOf(await decide(s, source, true))).toEqual([409, "sudah_diputuskan"]);
    });

    it("refuses a missing branch, changed data, wrong business or foreign handoff before running", async () => {
      const s = setup();
      const source = await run(s, "", { module: "chronos" });
      expect(source.response.status).toBe(200);
      const { cookie } = source;
      const risk = { module: "domino", sourceId: source.done.runId, changes };
      const check = async (extra: object, who = cookie) =>
        errorOf(await s.service.start(request("/agent", { goal: GOAL, scenarioId: "S1", ...risk, ...extra }, { cookie: who })));
      expect(await check({ sourceId: undefined })).toEqual([400, "tidak_valid"]);
      expect(await check({ changes: [] })).toEqual([400, "tidak_valid"]);
      expect(await check({}, "")).toEqual([404, "tidak_ditemukan"]);
      expect(await check({ scenarioId: "S2" })).toEqual([404, "tidak_ditemukan"]);
      const noBranch = await run(s, cookie, { module: "chronos", goal: "Bantu saya" });
      expect(await check({ sourceId: noBranch.done.runId })).toEqual([409, "belum_ada_hasil"]);
      await s.service.nextMonth(request("/month", { scenarioId: "S1", outcome: "sesuai" }, { cookie }));
      expect(await check({})).toEqual([409, "data_berubah"]);
    });

    it("only carries validated ingredient offers to a clean strategy session", async () => {
      const s = setup({ env: { LLM_API_KEY: undefined } });
      const body = { module: "doppelganger", goal: "Cari pemasok" };
      const source = await run(s, "", { ...body, ingredient: "susu" });
      expect(source.response.status).toBe(200);
      expect(source.done.approval).toBeNull();
      expect(source.done.result.offers.length).toBeGreaterThan(0);
      const { cookie } = source;
      const send = (extra: object) => s.service.start(request("/agent", { scenarioId: "S1", ...body, ...extra }, { cookie }));
      expect(await errorOf(await send({}))).toEqual([400, "tidak_valid"]);
      expect(await errorOf(await send({ ingredient: "tidak ada" }))).toEqual([400, "tidak_valid"]);
      const handoff = { module: "chronos", sourceId: source.done.runId, goal: GOAL };
      expect(await errorOf(await send({ ...handoff, ingredient: "kopi" }))).toEqual([400, "tidak_valid"]);
      const next = await run(s, cookie, handoff);
      expect(next.done.result.offers).toEqual(expect.arrayContaining(source.done.result.offers));
      const { run: saved } = await (await s.service.read(get(cookie), next.done.runId)).json();
      expect(saved).toMatchObject({ ingredient: "susu", sourceId: source.done.runId, sessionId: next.done.runId, followUp: null });
    });
  });

  describe("starting a run", () => {
    it("streams the steps and ends with a proposal that waits for approval", async () => {
      const s = setup();
      const { response, events, start, done } = await run(s);
      expect(response.headers.get("content-type")).toContain("application/x-ndjson");
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(start).toMatchObject({ mode: "ai", reason: null, remaining: 4 });
      expect(pick(events, "tool_finished").map((e) => e.tool)).toEqual(["update_plan", "investigate_margin", "search_suppliers", "simulate_branches", "propose_action"]);
      expect(done).toMatchObject({ mode: "ai", saved: true, result: { status: "usulan_siap" }, approval: { token: expect.any(String) } });
    });

    it("logs every step with its input, output, time, and snapshot", async () => {
      const s = setup();
      const { cookie, done, start } = await run(s);
      const response = await s.service.read(new Request(`${SITE}/run`, { headers: { cookie, "x-forwarded-for": "203.0.113.7" } }), done.runId);
      const body = await response.json();
      expect(body.status).toBe("pending_approval");
      expect(body.run.steps).toHaveLength(5);
      for (const step of body.run.steps) {
        expect(step).toMatchObject({ snapshotId: start.snapshotId, ok: true, ms: expect.any(Number), at: expect.any(String) });
        expect(step).toHaveProperty("input");
        expect(step).toHaveProperty("output");
      }
      // The token exists once, in the stream. Nothing that is stored or read back holds it.
      expect(JSON.stringify(body)).not.toContain(done.approval!.token);
      expect(body.run).not.toHaveProperty("owner");
    });

    it("sends the stream while the agent is still working", async () => {
      let letGo = () => {};
      const waiting = new Promise<void>((resolve) => (letGo = resolve));
      const answer = fakeProvider();
      const s = setup({ fetch: async (url: unknown, init?: RequestInit) => (await waiting, answer(url, init)) });
      const response = await s.service.start(request("/api/agent", { goal: GOAL, scenarioId: "S1" }));
      const reader = response.body!.getReader();
      expect(new TextDecoder().decode((await reader.read()).value)).toContain('"type":"run"');
      letGo();
      while (!(await reader.read()).done);
    });

    it.each<[string, "cancel" | "abort"]>([["closes the stream", "cancel"], ["drops the connection", "abort"]])("stops the model when the visitor %s", async (_name, how) => {
      const seen: AbortSignal[] = [];
      const s = setup({ fetch: (_url: unknown, init: RequestInit) => new Promise((_resolve, reject) => {
        seen.push(init.signal!);
        init.signal!.addEventListener("abort", () => reject(new DOMException("stop", "AbortError")));
      }) });
      const page = new AbortController();
      const response = await s.service.start(request("/api/agent", { goal: GOAL, scenarioId: "S1" }, {}, page.signal));
      const cookie = cookieOf(response);
      const reader = response.body!.getReader();
      await reader.read();
      await vi.waitFor(() => expect(seen).toHaveLength(1));
      if (how === "cancel") await reader.cancel();
      else page.abort();
      await s.settled();
      expect(seen).toHaveLength(1);
      expect(seen[0].aborted).toBe(true);
      // The device is free again right away, and the try was counted.
      const again = await s.service.start(request("/api/agent", { goal: "", scenarioId: "S1" }, { cookie }));
      expect(again.status).toBe(400);
      expect(await (await s.service.quota(new Request(SITE, { headers: { cookie, "x-forwarded-for": "203.0.113.7" } }))).json()).toMatchObject({ remaining: 4 });
    });

    it.each<[string, unknown, Record<string, string>, unknown[]]>([
      ["an empty goal", { goal: " \u200b ", scenarioId: "S1" }, {}, [400, "tujuan_kosong"]],
      ["a goal that is too long", { goal: "a".repeat(301), scenarioId: "S1" }, {}, [400, "tujuan_terlalu_panjang"]],
      ["an unknown example", { goal: GOAL, scenarioId: "S99" }, {}, [404, "skenario_tidak_ada"]],
      ["a name every object has", { goal: GOAL, scenarioId: "__proto__" }, {}, [404, "skenario_tidak_ada"]],
      ["an extra field", { goal: GOAL, scenarioId: "S1", model: "mahal" }, {}, [400, "tidak_valid"]],
      ["a negative target", { goal: GOAL, scenarioId: "S1", targetProfit: -5 }, {}, [400, "tidak_valid"]],
      ["incomplete rules", { goal: GOAL, scenarioId: "S1", rules: { keepPrices: false } }, {}, [400, "tidak_valid"]],
      ["broken JSON", "{", {}, [400, "tidak_valid"]],
      ["a huge body", { goal: "a".repeat(9000), scenarioId: "S1" }, {}, [413, "terlalu_besar"]],
      ["a form", "goal=x", { "content-type": "application/x-www-form-urlencoded" }, [415, "bukan_json"]],
      ["plain text from another page", "{}", { "content-type": "text/plain" }, [415, "bukan_json"]],
      ["another site", { goal: GOAL, scenarioId: "S1" }, { "sec-fetch-site": "cross-site" }, [403, "asal_ditolak"]],
      ["a wrong judge code", { goal: GOAL, scenarioId: "S1", judgeCode: "tebakan" }, {}, [403, "kode_salah"]],
    ])("refuses %s without using a try or a model", async (_name, body, headers, expected) => {
      const s = setup();
      expect(await errorOf(await s.service.start(request("/api/agent", body, headers)))).toEqual(expected);
      expect(s.provider).not.toHaveBeenCalled();
      expect(await s.store.readQuota(new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10), ["total", "judge"])).toEqual([0, 0]);
    });

    it("compares the origin when a browser does not say more", async () => {
      const s = setup();
      const from = (origin: string) => s.service.start(request("/api/agent", { goal: "", scenarioId: "S1" }, { "sec-fetch-site": "", origin, host: "chronos.test" }));
      expect((await from("https://jahat.test")).status).toBe(403);
      expect((await from("null")).status).toBe(403);
      expect((await from(SITE)).status).toBe(400);
    });

    it("never shows the text of a failed call or a tool name the model made up", async () => {
      const evil = "KATA-DARI-MODEL";
      const s = setup({ fetch: fakeProvider((_tools, turn) => (turn === 0 ? [evil, { x: evil }] : turn === 1 ? ["investigate_margin", { [evil]: 1 }] : undefined)) });
      const { events } = await run(s);
      expect(JSON.stringify(events)).not.toContain(evil);
      expect(events.at(-1)?.type).toBe("done");
    });
  });

  describe("demo limits", () => {
    it("gives a device five tries with AI, then switches to limited mode", async () => {
      const s = setup();
      let cookie = "";
      for (const left of [4, 3, 2, 1, 0]) {
        const r = await run(s, cookie);
        expect(r.start).toMatchObject({ mode: "ai", remaining: left });
        cookie = r.cookie;
      }
      const callsSoFar = s.provider.mock.calls.length;
      const sixth = await run(s, cookie);
      expect(sixth.start).toMatchObject({ mode: "terbatas", reason: "jatah_habis", remaining: 0 });
      expect(sixth.done).toMatchObject({ mode: "terbatas", result: { status: "usulan_siap" } });
      expect(s.provider.mock.calls.length).toBe(callsSoFar);
    });

    it("stops visitors who throw their cookie away at the address limit", async () => {
      const s = setup({ env: { DEMO_LIMIT_IP: "2" } });
      expect((await run(s)).start.mode).toBe("ai");
      expect((await run(s)).start.mode).toBe("ai");
      expect((await run(s)).start).toMatchObject({ mode: "terbatas", reason: "jatah_habis" });
      // The same person with another IPv6 address or a made-up first hop stays the same person.
      expect((await run(s, "", {}, { "x-forwarded-for": "198.51.100.9" })).start.mode).toBe("ai");
    });

    it("does not trust a cookie somebody wrote", async () => {
      const s = setup({ env: { DEMO_LIMIT_DEVICE: "1" } });
      const first = await run(s);
      const forged = await run(s, `${first.cookie.split(".")[0]}.salah`);
      expect(forged.response.headers.get("set-cookie")).toContain("HttpOnly; SameSite=Lax; Secure");
      expect(first.response.headers.get("set-cookie")).toContain("HttpOnly");
      expect((await run(s, first.cookie)).response.headers.get("set-cookie")).toBeNull();
    });

    it("never lets ten simultaneous requests past the limit", async () => {
      const s = setup({ env: { DEMO_LIMIT_IP: "3" } });
      const runs = await Promise.all(Array.from({ length: 10 }, () => run(s)));
      expect(runs.filter((r) => r.start.mode === "ai")).toHaveLength(3);
    });

    it("runs once at a time per device", async () => {
      const s = setup();
      const { cookie } = await run(s);
      const [a, b] = await Promise.all([1, 2].map(() => s.service.start(request("/api/agent", { goal: GOAL, scenarioId: "S1" }, { cookie }))));
      const statuses = [a.status, b.status].sort();
      expect(statuses).toEqual([200, 409]);
      await Promise.all([a.text(), b.text()]);
      expect((await run(s, cookie)).start).toMatchObject({ mode: "ai", remaining: 2 });
    });

    it("lets a judge in when everybody else is out", async () => {
      const s = setup({ env: { DEMO_LIMIT_TOTAL: "0", DEMO_LIMIT_JUDGE: "1" } });
      expect((await run(s)).start).toMatchObject({ mode: "terbatas", reason: "jatah_demo_habis" });
      expect((await run(s, "", { judgeCode: JUDGE })).start).toMatchObject({ mode: "ai", remaining: 0 });
      expect((await run(s, "", { judgeCode: JUDGE })).start.mode).toBe("terbatas");
    });

    it("limits limited mode too", async () => {
      const s = setup({ env: { DEMO_LIMIT_TOTAL: "0", DEMO_LIMIT_LIMITED: "1" } });
      await run(s);
      expect(await errorOf(await s.service.start(request("/api/agent", { goal: GOAL, scenarioId: "S1" })))).toEqual([429, "terlalu_sering"]);
    });

    it("starts again the next day", async () => {
      let time = new Date("2027-01-02T10:00:00Z");
      const s = setup({ env: { DEMO_LIMIT_DEVICE: "1" }, now: () => time });
      const { cookie } = await run(s);
      expect((await run(s, cookie)).start.mode).toBe("terbatas");
      time = new Date("2027-01-02T17:00:00Z"); // Midnight in Jakarta.
      expect((await run(s, cookie)).start.mode).toBe("ai");
    });

    it("says what is left before a run", async () => {
      const s = setup();
      const quota = async (cookie: string) => (await s.service.quota(new Request(SITE, { headers: { cookie, "x-forwarded-for": "203.0.113.7" } }))).json();
      expect(await quota("")).toEqual({ mode: "ai", reason: null, remaining: 5 });
      expect(await quota((await run(s)).cookie)).toEqual({ mode: "ai", reason: null, remaining: 4 });
    });
  });

  describe("limited mode", () => {
    it.each<[string, Record<string, string | undefined>, string]>([
      ["the switch is on", { AI_DISABLED: "1" }, "dimatikan"],
      ["there is no key", { LLM_API_KEY: "" }, "belum_diatur"],
      ["production has no shared counter", { NODE_ENV: "production" }, "penghitung_belum_siap"],
    ])("answers without any model call when %s", async (_name, env, reason) => {
      const s = setup({ env });
      const { start, done } = await run(s);
      expect(start).toMatchObject({ mode: "terbatas", reason });
      expect(done).toMatchObject({ mode: "terbatas", saved: true, result: { status: "usulan_siap" } });
      expect((await run(s, "", { judgeCode: JUDGE })).start.mode).toBe("terbatas");
      expect(s.provider).not.toHaveBeenCalled();
      expect(await (await s.service.quota(new Request(SITE))).json()).toMatchObject({ mode: "terbatas", reason });
    });

    it("takes over when every model fails, without telling the visitor why", async () => {
      const s = setup({ fetch: async () => new Response("invalid key sk-sangat-rahasia at model.internal.test", { status: 401 }) });
      const { events, done } = await run(s);
      expect(pick(events, "mode")).toEqual([{ type: "mode", mode: "terbatas", reason: "ai_gagal" }]);
      expect(done).toMatchObject({ mode: "terbatas", result: { status: "usulan_siap" } });
      expect(JSON.stringify(events)).not.toMatch(/rahasia|internal|401/);
    });

    it("keeps the model off when the counter is down, and offers nothing to approve", async () => {
      const down = new Proxy({} as AgentStore, { get: () => async () => { throw new Error("db down"); } });
      const s = setup({ store: down });
      const { start, done, events } = await run(s);
      expect(start).toMatchObject({ mode: "terbatas", reason: "penghitung_tidak_tersedia" });
      expect(done).toMatchObject({ saved: false, approval: null });
      // Spending is unknown, so a proposal that costs money is refused.
      expect(done.result).not.toMatchObject({ proposal: { action: { type: "pesan_sampel" } } });
      expect(events.at(-1)?.type).toBe("done");
      expect(s.provider).not.toHaveBeenCalled();
    });
  });

  describe("revising", () => {
    const LESS_WASTE = { cause: "asumsi_berubah", changes: [{ field: "wasteSaving", value: 1_000_000 }] };

    it("works out the numbers again and voids the old proposal", async () => {
      const s = setup();
      const first = await run(s);
      const response = await revise(s, first, LESS_WASTE);
      const events = await eventsOf(response);
      const [recalculated] = pick(events, "recalculated");
      const combined = recalculated.tested.find((t) => t.levers.length > 2)!;
      const before = pick(first.events, "done")[0].result.tested.find((t) => t.name === combined.name)!;
      expect(before.profit.base - combined.profit.base).toBe(2_000_000);
      expect(events.indexOf(recalculated)).toBeLessThan(events.findIndex((e) => e.type === "tool_started"));
      expect(pick(events, "run")[0].snapshotId).not.toBe(first.start.snapshotId);
      expect(await errorOf(await decide(s, first, true))).toEqual([409, "sudah_diputuskan"]);
    });

    it("adds changes up and still works when the tries are used up", async () => {
      const s = setup({ env: { DEMO_LIMIT_DEVICE: "1" } });
      const first = await run(s);
      const second = { ...first, done: pick(await eventsOf(await revise(s, first, LESS_WASTE)), "done")[0] };
      expect(second.done.mode).toBe("terbatas");
      const third = await eventsOf(await revise(s, second, { cause: "asumsi_berubah", changes: [{ field: "bundlePromoOverlap", value: 0 }] }));
      const { runId } = pick(third, "done")[0];
      const stored = await (await s.service.read(new Request(SITE, { headers: { cookie: first.cookie } }), runId)).json();
      expect(stored.run.assumptions).toMatchObject({ wasteSaving: { base: 1_000_000 }, bundlePromoOverlap: 0 });
      expect(stored.run.revisedFrom).toEqual({ id: second.done.runId, cause: "asumsi_berubah" });
    });

    it("offers one other action after a refusal, and only one", async () => {
      const s = setup();
      const first = await run(s);
      const REFUSED = { cause: "usulan_ditolak" };
      expect(await errorOf(await revise(s, first, REFUSED))).toEqual([409, "belum_ditolak"]);
      expect(await (await decide(s, first, false)).json()).toEqual({ status: "rejected" });
      const second = { ...first, done: pick(await eventsOf(await revise(s, first, REFUSED)), "done")[0] };
      expect(second.done.result).toMatchObject({ status: "usulan_siap" });
      const actionOf = (r: typeof first) => (r.done.result.status === "usulan_siap" ? r.done.result.proposal.action : null);
      expect(actionOf(second)).not.toEqual(actionOf(first));
      await decide(s, second, false);
      expect(await errorOf(await revise(s, second, REFUSED))).toEqual([409, "sudah_pernah_diganti"]);
    });

    it("refuses strangers, approved proposals, unknown fields, and runs without results", async () => {
      const s = setup();
      const first = await run(s);
      const stranger = await run(s);
      expect(await errorOf(await revise(s, { ...first, cookie: stranger.cookie }, LESS_WASTE))).toEqual([404, "tidak_ditemukan"]);
      expect(await errorOf(await revise(s, { ...first, cookie: "" }, LESS_WASTE))).toEqual([404, "tidak_ditemukan"]);
      expect(await errorOf(await revise(s, first, { cause: "asumsi_berubah", changes: [{ field: "profit", value: 1 }] }))).toEqual([400, "tidak_valid"]);
      await decide(s, first, true);
      expect(await errorOf(await revise(s, first, LESS_WASTE))).toEqual([409, "sudah_disetujui"]);
      const question = await run(s, "", { goal: "Mau untung lebih besar" });
      expect(question.done).toMatchObject({ approval: null, result: { status: "butuh_jawaban" } });
      expect(await errorOf(await revise(s, question, LESS_WASTE))).toEqual([409, "belum_ada_hasil"]);
      const answered = await run(s, question.cookie, { goal: "Mau untung lebih besar", targetProfit: 25_000_000 });
      expect(answered.done.result.status).toBe("usulan_siap");
    });
  });

  describe("writing again after a result", () => {
    const ask = async ({ service }: Setup, { done, cookie }: Run, message: unknown, more: object = {}) =>
      service.ask(request("/ask", { message, ...more }, { cookie }), done.runId);
    const asked = async (s: Setup, r: Run, message: string): Promise<Run> => {
      const events = await eventsOf(await ask(s, r, message));
      return { ...r, events, start: pick(events, "run")[0], done: pick(events, "done")[0] };
    };
    const actionOf = (r: Run) => (r.done.result.status === "usulan_siap" ? r.done.result.proposal.action : null);

    it("withholds the token when a decision wins during a follow-up", async () => {
      const s = setup();
      const first = await run(s);
      vi.spyOn(s.store, "replaceRun").mockResolvedValueOnce(false);
      const events = await eventsOf(await ask(s, first, "Coba cara lain dong"));
      expect(events.at(-1)).toEqual({ type: "error", code: "sudah_diputuskan" });
      expect(pick(events, "done")).toHaveLength(0);
    });

    it("answers and leaves the proposal open for approval", async () => {
      const s = setup();
      const first = await run(s);
      const second = await asked(s, first, "Kenapa pilih pemasok itu?");
      expect(second.done).toMatchObject({ approval: null, saved: true, result: { status: "jawaban", answer: expect.stringContaining("Rp") } });
      expect(await (await decide(s, first, true)).json()).toMatchObject({ status: "approved" });
    });

    it("can end in another proposal, and then only that one may be approved", async () => {
      const s = setup();
      const first = await run(s);
      const talked = await asked(s, first, "Kenapa begitu?");
      // Goes on from the answer, and still knows which proposal it is about.
      const other = await asked(s, talked, "Coba cara lain dong");
      expect(actionOf(other)).not.toEqual(actionOf(first));
      expect(await errorOf(await decide(s, first, true))).toEqual([409, "sudah_diputuskan"]);
      expect(await errorOf(await ask(s, first, "Kenapa?"))).toEqual([409, "sudah_diganti"]);
      expect(await errorOf(await ask(s, talked, "Kenapa?"))).toEqual([409, "sudah_diganti"]);
      expect(await (await decide(s, other, true)).json()).toMatchObject({ status: "approved", execution: { status: "executed" } });
    });

    it("hands the model the earlier talk, the decision, and the results, and shows the visitor none of it", async () => {
      const s = setup();
      const first = await run(s);
      await decide(s, first, false);
      const before = s.provider.mock.calls.length;
      const second = await asked(s, first, "Kenapa pilih pemasok itu?");
      const third = await asked(s, second, "Terus langkahnya apa?");
      const sent = (call: number) => String(s.provider.mock.calls[call][1]?.body);
      expect(sent(before)).toContain("ditolak");
      expect(sent(before)).toContain("hasil_hitung_ulang");
      expect(sent(before + 1)).toContain("Kenapa pilih pemasok itu?");
      expect(JSON.stringify(third.events)).not.toContain("percakapan_sebelumnya");
    });

    it("takes a target from the answer to its own question, and a new one later", async () => {
      const s = setup();
      const question = await run(s, "", { goal: "Mau untung lebih besar" });
      const answered = await asked(s, question, "25 juta aja");
      expect(answered.done.result.status).toBe("usulan_siap");
      const raised = await asked(s, answered, "Kalau targetnya jadi 90 juta gimana?");
      const stored = await (await s.service.read(new Request(SITE, { headers: { cookie: question.cookie } }), raised.done.runId)).json();
      expect(stored.run).toMatchObject({ targetProfit: 90_000_000, followUp: { id: answered.done.runId, history: [{ answer: expect.any(String) }, { question: "25 juta aja" }] } });
      expect(raised.done.result.tested.every((b) => !b.meetsTarget)).toBe(true);
    });

    it("recalculates the proposal when an assumption changes after an answer", async () => {
      const s = setup();
      const first = await run(s);
      const talked = await asked(s, first, "Kenapa?");
      const revised = pick(await eventsOf(await revise(s, talked, { cause: "asumsi_berubah", changes: [{ field: "wasteSaving", value: 1_000_000 }] })), "done")[0];
      expect(revised.result.status).toBe("usulan_siap");
      expect(await errorOf(await decide(s, first, true))).toEqual([409, "sudah_diputuskan"]);
    });

    it("has its own daily limit, and then goes on in limited mode", async () => {
      const s = setup({ env: { DEMO_LIMIT_DEVICE: "1" } });
      const first = await run(s);
      const modes = [];
      for (let i = 0; i < 4; i++) modes.push((await asked(s, first, "Kenapa?")).start.mode);
      expect(modes).toEqual(["ai", "ai", "ai", "terbatas"]);
      // Counted for the whole demo, because the model costs the same.
      const tight = setup({ env: { DEMO_LIMIT_TOTAL: "1" } });
      expect((await asked(tight, await run(tight), "Kenapa?")).start).toMatchObject({ mode: "terbatas", reason: "jatah_demo_habis" });
    });

    it("refuses strangers, other sites, unknown fields, and empty or endless messages", async () => {
      const s = setup();
      const first = await run(s);
      const stranger = await run(s);
      expect(await errorOf(await ask(s, { ...first, cookie: stranger.cookie }, "Kenapa?"))).toEqual([404, "tidak_ditemukan"]);
      expect(await errorOf(await ask(s, first, "Kenapa?", { approve: true }))).toEqual([400, "tidak_valid"]);
      expect(await errorOf(await ask(s, first, "  "))).toEqual([400, "pesan_kosong"]);
      expect(await errorOf(await ask(s, first, "a".repeat(301)))).toEqual([400, "pesan_terlalu_panjang"]);
      expect(await errorOf(await s.service.ask(request("/ask", { message: "Kenapa?" }, { cookie: first.cookie, "sec-fetch-site": "cross-site" }), first.done.runId))).toEqual([403, "asal_ditolak"]);
    });
  });

  describe("another spending limit", () => {
    const budget = async ({ service }: Setup, { done, cookie }: Run, body: object) => service.changeBudget(request("/budget", body, { cookie }), done.runId);
    const costOf = (r: Run) => (r.done.result.status === "usulan_siap" && r.done.result.proposal.action.type === "pesan_sampel" ? r.done.result.proposal.action.cost : NaN);

    it("makes a new proposal with a new approval, and the old one ends", async () => {
      const s = setup();
      const first = await run(s);
      await s.service.movePrice(request("/x", { percent: 4 }, { cookie: first.cookie }), first.done.runId);
      const changed = await (await budget(s, first, { maxCost: costOf(first) + 25_000 })).json();
      expect(changed.proposal.action).toMatchObject({ cost: costOf(first), maxCost: costOf(first) + 25_000 });
      expect(await errorOf(await decide(s, first, true))).toEqual([409, "sudah_diputuskan"]);
      const { token, proposalHash } = changed.approval;
      const decided = await (await s.service.decide(request("/d", { token, proposalHash, approve: true }, { cookie: first.cookie }), changed.runId)).json();
      // The price that moved before the change still counts.
      expect(decided).toMatchObject({ status: "approved", execution: { order: { cost: Math.round(costOf(first) * 1.04) } } });
    });

    it("stays between the price and the owner's own rules", async () => {
      const s = setup();
      const first = await run(s);
      expect(await errorOf(await budget(s, first, { maxCost: costOf(first) - 1 }))).toEqual([409, "batas_terlalu_kecil"]);
      expect(await errorOf(await budget(s, first, { maxCost: 500_001 }))).toEqual([409, "batas_melebihi_aturan"]);
      expect(await errorOf(await budget(s, first, { maxCost: 1.5 }))).toEqual([400, "tidak_valid"]);
      expect(await errorOf(await budget(s, { ...first, cookie: (await run(s)).cookie }, { maxCost: 100_000 }))).toEqual([404, "tidak_ditemukan"]);
      await decide(s, first, true);
      expect(await errorOf(await budget(s, first, { maxCost: costOf(first) + 1 }))).toEqual([409, "sudah_diputuskan"]);
    });

    it("does not revive a proposal that ran out", async () => {
      let time = new Date("2027-01-02T10:00:00Z");
      const s = setup({ now: () => time });
      const first = await run(s);
      time = new Date("2027-01-02T10:30:00Z");
      expect(await errorOf(await budget(s, first, { maxCost: costOf(first) + 1 }))).toEqual([409, "kedaluwarsa"]);
    });
  });

  describe("approving", () => {
    it("records one decision, orders once, and hands over the message to the supplier", async () => {
      const s = setup();
      const first = await run(s);
      const response = await decide(s, first, true);
      expect(await response.json()).toEqual({ status: "approved", action: expect.objectContaining({ type: "pesan_sampel" }), contact: { whatsapp: null, email: null },
        execution: expect.objectContaining({ status: "executed", order: expect.objectContaining({ number: "PO-0001", status: "diproses" }) }) });
      expect(await errorOf(await decide(s, first, true))).toEqual([409, "sudah_diputuskan"]);
    });

    describe("carrying it out", () => {
      const post = (s: Setup, r: Run, method: "execute" | "undo" | "movePrice" | "contactOpened", body: object = {}, cookie = r.cookie) =>
        s.service[method](request("/x", body, { cookie }), r.done.runId);
      const shop = async (s: Setup, cookie: string) => (await s.service.shop(new Request(`${SITE}/api/agent/shop?scenarioId=S1`, { headers: { cookie } }))).json();

      it("does nothing before the approval or after a refusal", async () => {
        const s = setup();
        const first = await run(s);
        expect(await errorOf(await post(s, first, "execute"))).toEqual([403, "belum_disetujui"]);
        expect(await errorOf(await post(s, first, "undo"))).toEqual([409, "belum_dijalankan"]);
        await decide(s, first, false);
        expect(await errorOf(await post(s, first, "execute"))).toEqual([403, "belum_disetujui"]);
        expect(await shop(s, first.cookie)).toMatchObject({ version: 1, active: [], orders: [], history: [{ type: "ditolak" }] });
      });

      it("moves on to another step in the next run, and says so when none is left", async () => {
        const s = setup();
        const seen: unknown[] = [];
        let cookie = "";
        for (let i = 0; i < 6; i++) {
          const next = await run(s, cookie);
          cookie = next.cookie;
          const { result } = next.done;
          const action = result.status === "usulan_siap" ? result.proposal.action : null;
          seen.push(!action ? result : action.type === "aktifkan_promo" ? action.promo : action.type === "jadwalkan_tugas" ? action.task : action.type);
          if (next.done.approval) expect(await (await decide(s, next, true)).json()).toMatchObject({ execution: { status: "executed" } });
        }
        expect(seen).toEqual(["pesan_sampel", "bundle", "promo", "kurangi_limbah", "cek_hasil", expect.objectContaining({ status: "tanpa_usulan", reason: expect.stringContaining("sudah berjalan") })]);
        const { tasks } = await shop(s, cookie);
        expect(tasks.map((t: { task: string }) => t.task)).toEqual(["kurangi_limbah", "cek_hasil"]);
      });

      it("orders once, however often the buttons are pressed", async () => {
        const s = setup();
        const first = await run(s);
        const clicks = await Promise.all([1, 2, 3].map(() => decide(s, first, true)));
        expect(clicks.map((c) => c.status).sort()).toEqual([200, 409, 409]);
        await Promise.all([1, 2, 3].map(() => post(s, first, "execute")));
        expect((await shop(s, first.cookie)).orders).toHaveLength(1);
        const again = await s.service.read(new Request(`${SITE}/x`, { headers: { cookie: first.cookie } }), first.done.runId);
        expect(await again.json()).toMatchObject({ status: "approved", execution: { status: "executed", order: { number: "PO-0001" } } });
      });

      it("keeps strangers, other sites, and unknown fields out", async () => {
        const s = setup();
        const first = await run(s);
        const stranger = (await run(s)).cookie;
        await decide(s, first, true);
        for (const [method, body] of [["execute", {}], ["undo", {}], ["movePrice", { percent: 10 }], ["contactOpened", { channel: "email" }]] as const) {
          expect(await errorOf(await post(s, first, method, body, stranger))).toEqual([404, "tidak_ditemukan"]);
          expect(await errorOf(await post(s, first, method, { ...body, to: "jahat@lain.test" }))).toEqual([400, "tidak_valid"]);
          expect(await errorOf(await s.service[method](request("/x", body, { cookie: first.cookie, "sec-fetch-site": "cross-site" }), first.done.runId))).toEqual([403, "asal_ditolak"]);
        }
        expect((await shop(s, stranger)).orders).toEqual([]);
        expect(await errorOf(await s.service.shop(new Request(`${SITE}/x?scenarioId=__proto__`)))).toEqual([404, "skenario_tidak_ada"]);
      });

      it("holds the order when the price moved, and asks again", async () => {
        const s = setup();
        const first = await run(s);
        const { price } = await (await post(s, first, "movePrice", { percent: 20 })).json();
        const held = await (await decide(s, first, true)).json();
        expect(held).toMatchObject({ status: "perlu_persetujuan_baru", proposal: { action: { cost: price } } });
        expect((await shop(s, first.cookie)).orders).toEqual([]);
        expect(await errorOf(await post(s, first, "execute"))).toEqual([403, "belum_disetujui"]);
        expect(await errorOf(await decide(s, first, true))).toEqual([409, "persetujuan_tidak_cocok"]);
        const { token, proposalHash } = held.approval;
        expect(await (await decide(s, first, true, { token, proposalHash })).json()).toMatchObject({ status: "approved", execution: { order: { cost: price } } });
        expect(await errorOf(await post(s, first, "movePrice", { percent: 20 }))).toEqual([409, "sudah_diputuskan"]);
      });

      it("takes an order back in two steps and notes an opened contact", async () => {
        const s = setup();
        const first = await run(s);
        await decide(s, first, true);
        expect((await post(s, first, "contactOpened", { channel: "whatsapp" })).status).toBe(200);
        const { impact, approval } = await (await post(s, first, "undo")).json();
        expect(impact).toMatchObject({ type: "pesanan", number: "PO-0001", emailStays: false });
        expect(await errorOf(await post(s, first, "undo", { token: "salah", approve: true }))).toEqual([409, "persetujuan_tidak_cocok"]);
        expect(await (await post(s, first, "undo", { token: approval.token, approve: true })).json()).toMatchObject({ execution: { status: "reverted", order: { status: "dibatalkan" } } });
        expect(await errorOf(await revise(s, first, { cause: "usulan_ditolak" }))).toEqual([409, "sudah_disetujui"]);
        expect((await shop(s, first.cookie)).history.map((h: { type: string }) => h.type)).toEqual(
          ["disetujui", "pesanan_dibuat", "selesai", "email", "kontak_dibuka", "minta_dikembalikan", "pesanan_dibatalkan"]);
      });

      it("stops a visitor who keeps pressing buttons", async () => {
        const s = setup();
        const first = await run(s);
        for (let i = 0; i < 100; i++) expect((await post(s, first, "movePrice", { percent: 1 })).status).toBe(200);
        expect(await errorOf(await post(s, first, "movePrice", { percent: 1 }))).toEqual([429, "terlalu_sering"]);
      });

      it("keeps the approval when carrying it out fails, so it can be tried again", async () => {
        const store = newStore();
        const s = setup({ store });
        const first = await run(s);
        const write = vi.spyOn(store, "writeWorld").mockRejectedValue(new Error("db down"));
        expect(await (await decide(s, first, true)).json()).toMatchObject({ status: "approved", execution: null });
        write.mockRestore();
        expect(await (await post(s, first, "execute")).json()).toMatchObject({ execution: { status: "executed", order: { number: "PO-0001" } } });
      });
    });

    it("refuses a wrong token, another proposal's hash, a stranger, and a bad id", async () => {
      const s = setup();
      const first = await run(s);
      const other = await run(s, first.cookie, { scenarioId: "S2" });
      expect(await errorOf(await decide(s, first, true, { token: "salah" }))).toEqual([409, "persetujuan_tidak_cocok"]);
      expect(await errorOf(await decide(s, first, true, { proposalHash: other.done.approval?.proposalHash ?? "x" }))).toEqual([409, "persetujuan_tidak_cocok"]);
      expect(await errorOf(await decide(s, { ...first, cookie: "" }, true))).toEqual([401, "sesi_diperlukan"]);
      expect(await errorOf(await decide(s, { ...first, cookie: (await run(s)).cookie }, true))).toEqual([403, "akses_persetujuan_ditolak"]);
      const { token, proposalHash } = first.done.approval!;
      expect(await errorOf(await s.service.decide(request("/d", { token, proposalHash, approve: true }, { cookie: first.cookie }), "' or 1=1"))).toEqual([404, "tidak_ditemukan"]);
      expect((await decide(s, first, true)).status).toBe(200);
    });

    it("refuses a late answer", async () => {
      let time = new Date("2027-01-02T10:00:00Z");
      const s = setup({ now: () => time });
      const first = await run(s);
      time = new Date("2027-01-02T10:30:00Z");
      expect(await errorOf(await decide(s, first, true))).toEqual([409, "kedaluwarsa"]);
    });

    it("holds on to the monthly budget across runs", async () => {
      const s = setup();
      const rules = { keepPrices: true, keepStaff: true, sampleBeforeSwitch: true, maxSpendPerAction: 500_000, maxSpendPerMonth: 100_000 };
      const first = await run(s, "", { rules });
      const second = await run(s, first.cookie, { rules });
      const cost = (r: Run) => (r.done.result.status === "usulan_siap" && r.done.result.proposal.action.type === "pesan_sampel" ? r.done.result.proposal.action.maxCost : 0);
      expect(cost(first) + cost(second)).toBeGreaterThan(rules.maxSpendPerMonth * 0.5);
      expect((await decide(s, first, true)).status).toBe(200);
      const decision = await decide(s, second, true);
      expect(decision.status).toBe(cost(first) + cost(second) > rules.maxSpendPerMonth ? 409 : 200);
    });
  });

  it("returns audit events for this owner and scenario without private inputs", async () => {
    const s = setup();
    const first = await run(s);
    const read = async (cookie: string, scenarioId: string) =>
      (await s.service.audit(new Request(`${SITE}/api/agent/audit?scenarioId=${scenarioId}&owner=another`, { headers: { cookie } }))).json();
    const { events } = await read(first.cookie, "S1");
    expect(events).toMatchObject([{ runId: first.done.runId, kind: "pending_approval" }]);
    expect(Object.keys(events[0]).sort()).toEqual(["actor", "id", "kind", "occurredAt", "outcome", "runId", "snapshotId", "version"]);
    expect(await read(first.cookie, "S2")).toEqual({ events: [] });
    expect(await read("", "S1")).toEqual({ events: [] });
  });

  describe("the first screen", () => {
    const twin = (s: Setup, id: string) => s.service.twin(new Request(`${SITE}/api/agent/twin?scenarioId=${id}`));

    it("works without a database, a model, or a cookie", async () => {
      const broken = new Proxy({} as AgentStore, { get: () => () => Promise.reject(new Error("db down")) });
      const s = setup({ store: broken, env: { LLM_API_KEY: undefined } });
      const { scenarios } = await s.service.scenarios().json();
      expect(scenarios).toHaveLength(116);
      for (const { id } of [scenarios[0], scenarios.at(-1)]) expect(await (await twin(s, id)).json()).toMatchObject({ scenario: { id } });
    });

    it("shows the same numbers and snapshot as a run", async () => {
      const s = setup();
      const { start } = await run(s);
      expect((await (await twin(s, "S1")).json()).snapshotId).toBe(start.snapshotId);
    });

    it("refuses a business that does not exist", async () => {
      for (const id of ["", "S99", "__proto__", "constructor"]) expect(await errorOf(await twin(setup(), id))).toEqual([404, "skenario_tidak_ada"]);
    });
  });

  describe("starting the demo over", () => {
    const reset = (s: Setup, cookie: string, body: object = { scenarioId: "S1" }, headers = {}) => s.service.reset(request("/api/agent/reset", body, { cookie, ...headers }));
    const shop = async (s: Setup, cookie: string) => (await s.service.shop(new Request(`${SITE}/x?scenarioId=S1`, { headers: { cookie } }))).json();

    it("gives an empty shop and the first proposal again, but no extra tries", async () => {
      const s = setup();
      const first = await run(s);
      await decide(s, first, true);
      expect((await shop(s, first.cookie)).orders).toHaveLength(1);
      expect(await (await reset(s, first.cookie)).json()).toEqual({ ok: true });
      expect(await shop(s, first.cookie)).toMatchObject({ version: 1, active: [], orders: [], history: [] });
      expect(await errorOf(await decide(s, first, true))).toEqual([403, "akses_persetujuan_ditolak"]);
      const again = await run(s, first.cookie);
      expect(again.start.remaining).toBe(first.start.remaining! - 1);
      expect(again.done.result).toMatchObject({ proposal: { action: { type: "pesan_sampel" } } });
    });

    it("leaves other visitors alone and refuses other sites and unknown fields", async () => {
      const s = setup();
      const first = await run(s);
      const stranger = await run(s);
      await decide(s, first, true);
      await reset(s, stranger.cookie);
      await reset(s, "");
      expect((await shop(s, first.cookie)).orders).toHaveLength(1);
      expect(await errorOf(await reset(s, first.cookie, { scenarioId: "S1", owner: "x" }))).toEqual([400, "tidak_valid"]);
      expect(await errorOf(await reset(s, first.cookie, { scenarioId: "S99" }))).toEqual([404, "skenario_tidak_ada"]);
      expect(await errorOf(await reset(s, first.cookie, undefined, { "sec-fetch-site": "cross-site" }))).toEqual([403, "asal_ditolak"]);
      expect((await shop(s, first.cookie)).orders).toHaveLength(1);
    });

    it("waits until a run is over, so no proposal appears after the reset", async () => {
      let letGo = () => {};
      const waiting = new Promise<void>((resolve) => (letGo = resolve));
      const answer = fakeProvider();
      let isSlow = false;
      const s = setup({ fetch: async (url: unknown, init?: RequestInit) => (isSlow && (await waiting), answer(url, init)) });
      const { cookie } = await run(s);
      isSlow = true;
      const response = await s.service.start(request("/api/agent", { goal: GOAL, scenarioId: "S1" }, { cookie }));
      expect(await errorOf(await reset(s, cookie))).toEqual([409, "masih_berjalan"]);
      letGo();
      await eventsOf(response);
      expect((await reset(s, cookie)).status).toBe(200);
    });

    it("can be repeated, also after the storage failed halfway", async () => {
      const store = newStore();
      const s = setup({ store });
      const first = await run(s);
      await decide(s, first, true);
      const write = vi.spyOn(store, "resetScenario").mockRejectedValue(new Error("db down"));
      expect(await errorOf(await reset(s, first.cookie))).toEqual([503, "layanan_terganggu"]);
      expect((await shop(s, first.cookie)).orders).toHaveLength(1);
      write.mockRestore();
      expect((await reset(s, first.cookie)).status).toBe(200);
      expect((await shop(s, first.cookie)).orders).toEqual([]);
    });

    it("stops a visitor who keeps pressing the button", async () => {
      const s = setup();
      const { cookie } = await run(s);
      for (let i = 0; i < 100; i++) expect((await reset(s, cookie)).status).toBe(200);
      expect(await errorOf(await reset(s, cookie))).toEqual([429, "terlalu_sering"]);
    });
  });

  describe("watching the usage", () => {
    const usage = (s: Setup, code?: string) => s.service.usage(new Request(SITE, { headers: code ? { authorization: `Bearer ${code}` } : {} }));

    it("shows counts to the team only, without anybody's words", async () => {
      const s = setup({ env: { DEMO_LIMIT_TOTAL: "2" } });
      await run(s);
      await run(s);
      await s.settled();
      expect((await usage(s)).status).toBe(401);
      expect((await usage(s, "salah")).status).toBe(401);
      expect((await usage(setup({ env: { DEMO_ADMIN_CODE: "pendek" } }), "pendek")).status).toBe(404);
      const body = await (await usage(s, ADMIN)).json();
      expect(body).toMatchObject({ used: { total: 2, judge: 0 }, warnings: ["jatah_demo"], metrics: { run_ai: 2, model_panggilan: 10, token_masuk: 1000, hasil_usulan_siap: 2 } });
      expect(JSON.stringify(body)).not.toContain("laba jadi");
      expect(s.log).toHaveBeenCalledWith("2 of 2 runs used today (public)");
    });
  });
});
