import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chronos, ChronosError, judgeCode } from "@/lib/client/chronos";
import type { StreamEvent } from "@/lib/agent/events";
import { datasetToCsv } from "@/lib/data/csv";
import { generateDataset } from "@/lib/data/generate";
import { agentService } from "@/lib/server/agent-service";
import { readConfig } from "@/lib/server/config";
import { memoryStore } from "@/lib/server/memory-store";

type Service = ReturnType<typeof agentService>;
/** The same table as the folders in src/app/api, so the client is tested against the real service. */
const ROUTES: [method: string, path: RegExp, handler: (s: Service, r: Request, id: string) => Response | Promise<Response>][] = [
  ["GET", /^\/api\/agent\/scenarios$/, (s) => s.scenarios()],
  ["GET", /^\/api\/agent\/audit$/, (s, r) => s.audit(r)],
  ["GET", /^\/api\/agent\/twin$/, (s, r) => s.twin(r)],
  ["GET", /^\/api\/agent\/shop$/, (s, r) => s.shop(r)],
  ["GET", /^\/api\/agent\/quota$/, (s, r) => s.quota(r)],
  ["POST", /^\/api\/agent\/reset$/, (s, r) => s.reset(r)],
  ["POST", /^\/api\/agent$/, (s, r) => s.start(r)],
  ["GET", /^\/api\/agent\/uploads$/, (s, r) => s.uploads(r)],
  ["POST", /^\/api\/agent\/uploads$/, (s, r) => s.upload(r)],
  ["GET", /^\/api\/agent\/uploads\/templates\/(.+)$/, (s, _, name) => s.template(name)],
  ["DELETE", /^\/api\/agent\/uploads\/([^/]+)$/, (s, r, id) => s.deleteUpload(r, id)],
  ["GET", /^\/api\/agent\/monitor$/, (s, r) => s.monitor(r)],
  ["POST", /^\/api\/agent\/monitor\/next-month$/, (s, r) => s.nextMonth(r)],
  ["GET", /^\/api\/agent\/briefing$/, (s, r) => s.briefing(r)],
  ["GET", /^\/api\/agent\/memory$/, (s, r) => s.memory(r)],
  ["DELETE", /^\/api\/agent\/memory$/, (s, r) => s.forget(r)],
  ["GET", /^\/api\/agent\/ideas$/, (s, r) => s.ideas(r)],
  ["GET", /^\/api\/auth\/me$/, (s, r) => s.me(r)],
  ["POST", /^\/api\/auth\/login$/, (s, r) => s.logIn(r)],
  ["POST", /^\/api\/auth\/signup$/, (s, r) => s.signUp(r)],
  ["POST", /^\/api\/auth\/logout$/, (s, r) => s.logOut(r)],
  ["GET", /^\/api\/agent\/runs\/([^/]+)$/, (s, r, id) => s.read(r, id)],
  ["POST", /^\/api\/agent\/runs\/([^/]+)\/ask$/, (s, r, id) => s.ask(r, id)],
  ["POST", /^\/api\/agent\/runs\/([^/]+)\/revise$/, (s, r, id) => s.revise(r, id)],
  ["POST", /^\/api\/agent\/runs\/([^/]+)\/decision$/, (s, r, id) => s.decide(r, id)],
  ["POST", /^\/api\/agent\/runs\/([^/]+)\/budget$/, (s, r, id) => s.changeBudget(r, id)],
  ["POST", /^\/api\/agent\/runs\/([^/]+)\/execute$/, (s, r, id) => s.execute(r, id)],
  ["POST", /^\/api\/agent\/runs\/([^/]+)\/task-done$/, (s, r, id) => s.finishTask(r, id)],
  ["POST", /^\/api\/agent\/runs\/([^/]+)\/contact$/, (s, r, id) => s.contactOpened(r, id)],
  ["POST", /^\/api\/agent\/runs\/([^/]+)\/supplier-price$/, (s, r, id) => s.movePrice(r, id)],
  ["POST", /^\/api\/agent\/runs\/([^/]+)\/undo$/, (s, r, id) => s.undo(r, id)],
];

beforeEach(() => {
  const config = readConfig({ NODE_ENV: "test", AI_DISABLED: "1", DEMO_SECRET: "x".repeat(32) }, () => "");
  const service = agentService({ config, store: memoryStore(), log: () => {}, now: () => new Date("2027-01-02T05:00:00Z") });
  let cookie = "";
  // A browser: it fills in the address, and it keeps the cookie.
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    const url = new URL(path, "http://localhost:3000");
    const request = new Request(url, { ...init, headers: { ...(init.headers as object), cookie, "sec-fetch-site": "same-origin" } });
    const route = ROUTES.find(([method, pattern]) => method === init.method && pattern.test(url.pathname));
    if (!route) throw new Error(`No route for ${init.method} ${path}`);
    const response = await route[2](service, request, route[1].exec(url.pathname)![1]);
    cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return response;
  });
});
afterEach(() => void vi.unstubAllGlobals());

describe("the client", () => {
  it("surfaces a streamed proposal conflict as a 409", async () => {
    vi.stubGlobal("fetch", async () => new Response('{"type":"error","code":"sudah_diputuskan"}\n'));
    await expect(chronos.start({ goal: "Laba Rp25 juta", scenarioId: "S1" }, () => {}))
      .rejects.toMatchObject({ status: 409, code: "sudah_diputuskan" });
  });

  it("sends the judge code with every analysis, and drops one the server refuses", async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    });
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string));
      return Response.json({ error: { code: bodies.length > 4 ? "kode_salah" : "terlalu_sering", message: "" } }, { status: 403 });
    });
    const goal = { goal: "Laba Rp25 juta", scenarioId: "S1" };
    judgeCode.save("kode-juri");
    await expect(chronos.start(goal, () => {})).rejects.toThrow();
    await expect(chronos.ask("r", "Kenapa?", () => {})).rejects.toThrow();
    await expect(chronos.changeAssumptions("r", [], () => {})).rejects.toThrow();
    await expect(chronos.askForAnother("r", () => {})).rejects.toThrow();
    expect(bodies.map((b) => b.judgeCode)).toEqual(Array(4).fill("kode-juri"));
    expect(judgeCode.read()).toBe("kode-juri");

    await expect(chronos.start(goal, () => {})).rejects.toMatchObject({ code: "kode_salah" });
    expect(judgeCode.read()).toBe("");
    await expect(chronos.start(goal, () => {})).rejects.toThrow();
    expect(bodies.at(-1)).toEqual(goal);
  });

  it("goes through a whole month with an example", async () => {
    expect((await chronos.scenarios()).scenarios).toHaveLength(116);
    expect((await chronos.twin("S1")).current.profit).toBe(15_000_000);
    expect(await chronos.briefing("S1")).toMatchObject({ status: "laba_turun", hunch: null, goal: { targetProfit: 25_000_000 } });
    expect((await chronos.briefing("S1", "pembeli_sepi")).hunch).toContain("Harga susu naik");
    expect(await chronos.quota()).toMatchObject({ mode: "terbatas" });
    const events: StreamEvent[] = [];
    let done = await chronos.start({ goal: "Naikkan laba jadi Rp25 juta", scenarioId: "S1" }, (e) => events.push(e));
    expect(events[0].type).toBe("run");
    expect(events.at(-1)).toBe(done);
    expect((await chronos.audit("S1")).events[0]).toMatchObject({ runId: done.runId, kind: "pending_approval" });

    done = await chronos.changeAssumptions(done.runId, [{ field: "wasteSaving", value: 1_000_000 }], () => {});
    await chronos.moveSupplierPrice(done.runId, 1);
    expect(await chronos.moveSupplierStock(done.runId, true, 2000)).toEqual({ source: "simulasi", active: true, availableMl: 2000 });
    const budget = await chronos.changeBudget(done.runId, 200_000);
    expect(await chronos.decide(budget.runId, budget.approval, true)).toMatchObject({ status: "approved", execution: { status: "executed" } });
    expect(await chronos.execute(budget.runId)).toMatchObject({ status: "approved" });
    await chronos.contactOpened(budget.runId, "email");
    expect((await chronos.read(budget.runId)).status).toBe("approved");
    expect((await chronos.shop("S1")).orders).toHaveLength(1);
    const { impact, approval } = await chronos.askUndo(budget.runId);
    expect(impact.type).toBe("pesanan");
    expect((await chronos.decideUndo(budget.runId, approval.token, true)).execution.status).toBe("reverted");

    const second = await chronos.start({ goal: "Naikkan laba jadi Rp25 juta", scenarioId: "S1" }, () => {});
    expect(await chronos.decide(second.runId, second.approval!, false)).toEqual({ status: "rejected" });
    const [refused] = (await chronos.memory("S1")).items;
    expect(refused).toMatchObject({ id: second.runId, kind: "penolakan" });
    await chronos.forget("S1", refused.id);
    expect((await chronos.memory("S1")).items).toEqual([]);
    const other = await chronos.askForAnother(second.runId, () => {});
    expect(other.result.status).toBe("usulan_siap");
    expect((await chronos.ask(other.runId, "Kenapa itu?", () => {})).result.status).toBe("jawaban");
    await chronos.decide(other.runId, other.approval!, true);
    expect((await chronos.nextMonth("S1", "sesuai")).report.verdict).toBe("sesuai");
    expect((await chronos.monitor("S1")).reports).toHaveLength(1);
    expect((await chronos.ideas("S1")).offerIdeas).toHaveLength(3);
    expect(await chronos.reset("S1")).toEqual({ ok: true });
  });

  it("ticks off a task", async () => {
    // The order, the package, and the promo come first.
    let done = await chronos.start({ goal: "Laba Rp25 juta", scenarioId: "S1" }, () => {});
    for (let i = 0; i < 3; i++) {
      await chronos.decide(done.runId, done.approval!, true);
      done = await chronos.start({ goal: "Laba Rp25 juta", scenarioId: "S1" }, () => {});
    }
    await chronos.decide(done.runId, done.approval!, true);
    expect((await chronos.finishTask(done.runId)).execution.task?.status).toBe("selesai");
  });

  it("uploads the files of an example, and returns a report when they are wrong", async () => {
    const info = { name: "Kedai Saya", businessType: "kedai kopi" };
    const { saved, scenarioId } = await chronos.upload({ info, files: datasetToCsv(generateDataset("S1", 1)) });
    expect(saved).toBe(true);
    expect((await chronos.twin(scenarioId!)).current.profit).toBe(15_000_000);
    expect((await chronos.uploads()).uploads).toHaveLength(1);
    await chronos.deleteUpload(scenarioId!);
    expect((await chronos.uploads()).uploads).toEqual([]);
    expect(await chronos.upload({ info, files: { penjualan: "salah" } })).toMatchObject({ saved: false });
    expect(await (await fetch(chronos.templateUrl("penjualan"), { method: "GET" })).text()).toContain("tanggal,jam");
  });

  it("turns a refusal into an error that can be shown", async () => {
    const error = await chronos.twin("tidak-ada").catch((e) => e);
    expect(error).toBeInstanceOf(ChronosError);
    expect(error).toMatchObject({ status: 404, code: "skenario_tidak_ada" });
    await expect(chronos.logIn("a@b.co", "kata-sandi")).rejects.toMatchObject({ code: "login_belum_diatur" });
    await expect(chronos.signUp("a@b.co", "kata-sandi")).rejects.toMatchObject({ code: "login_belum_diatur" });
    expect(await chronos.me()).toMatchObject({ canLogIn: false });
    expect(await chronos.logOut()).toMatchObject({ loggedIn: false });
  });
});
