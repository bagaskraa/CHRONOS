import { createHmac } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Briefing, MemoryView, MonitorView, ShopView, StreamEvent, TwinView, UploadAnswer } from "@/lib/agent/events";
import type { RealityReport } from "@/lib/engine/reality";
import { agentService } from "@/lib/server/agent-service";
import { readConfig } from "@/lib/server/config";
import { memoryStore } from "@/lib/server/memory-store";
import { sqlStore } from "@/lib/server/sql-store";
import type { AgentStore } from "@/lib/server/store";
import { testDatabase } from "@/lib/server/test-database";

const SITE = "https://chronos.test";
const HOOK_SECRET = `whsec_${Buffer.from("rahasia-webhook-untuk-tes").toString("base64")}`;
const AUTH = { SUPABASE_URL: "https://proyek.supabase.test", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" };
const ENV = {
  NODE_ENV: "test", VERCEL: "1", AI_DISABLED: "1", DEMO_SECRET: "x".repeat(32), RESEND_API_KEY: "re_rahasia", TEAM_INBOX: "tim@chronos.test",
  RESEND_WEBHOOK_SECRET: HOOK_SECRET, ...AUTH, DEMO_LIMIT_LIMITED: "1000",
};
const S1 = "Naikkan laba jadi Rp25 juta per bulan";

let time: Date;
beforeEach(() => void (time = new Date("2026-12-26T05:00:00Z")));

let database: Awaited<ReturnType<typeof testDatabase>>;
beforeAll(async () => {
  database = await testDatabase();
}, 60_000);
let newStore: () => AgentStore;

function setup({ env = {}, fetch, store = newStore() }: { env?: Record<string, string | undefined>; fetch?: unknown; store?: AgentStore } = {}) {
  const log = vi.fn();
  const settings: Record<string, string | undefined> = { ...ENV, ...env };
  const config = readConfig(settings, () => "acak".repeat(10));
  // Supabase is only the login here. The data stays in memory.
  const service = agentService({ config, store, log, now: () => time, fetch: (fetch ?? vi.fn(async () => Response.json({ id: "email-1" }))) as typeof globalThis.fetch });
  return { service, log, store };
}
type Service = ReturnType<typeof setup>["service"];

const post = (body: unknown, cookie = "", headers: Record<string, string> = {}) =>
  new Request(`${SITE}/api`, {
    method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", "x-forwarded-for": "203.0.113.7", cookie, ...headers },
  });
const get = (scenarioId = "", cookie = "") => new Request(`${SITE}/api?scenarioId=${encodeURIComponent(scenarioId)}`, { headers: { cookie, "x-forwarded-for": "203.0.113.7" } });
const cookieOf = (response: Response) => response.headers.get("set-cookie")?.split(";")[0] ?? "";
const errorOf = async (response: Response) => [response.status, (await response.json()).error.code];

const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(from) + i * 86_400_000).toISOString().slice(0, 10));
const HEADERS = {
  penjualan: "tanggal,jam,produk,jumlah,harga_satuan,diskon,status", produk_bahan: "produk,bahan,jumlah_per_porsi,satuan",
  pembelian: "tanggal,bahan,pemasok,jumlah,satuan,harga_satuan,ongkir", biaya: "periode,jenis_biaya,nilai", limbah: "tanggal,bahan,jumlah,satuan,alasan",
};
/** A small shop with two products, from October up to and including the last month. `cups` = sold per day in each month. */
function files(cups: Record<string, number>) {
  const months = Object.keys(cups);
  const lengthOf = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).getUTCDate();
  return {
    penjualan: [HEADERS.penjualan, ...months.flatMap((m) => days(`${m}-01`, lengthOf(m)).flatMap((d) => [`${d},9,Kopi Susu,${cups[m]},25000,1000,selesai`, `${d},15,Roti Bakar,10,20000,0,selesai`]))].join("\n"),
    produk_bahan: `${HEADERS.produk_bahan}\nKopi Susu,susu,100,ml\nRoti Bakar,roti,1,pcs`,
    pembelian: [HEADERS.pembelian, ...months.flatMap((m) => [`${m}-01,susu,Toko A,150,L,20000,0`, `${m}-01,roti,Toko A,400,pcs,5000,0`])].join("\n"),
    biaya: [HEADERS.biaya, ...months.map((m) => `${m},sewa,20000000`)].join("\n"),
    limbah: [HEADERS.limbah, ...months.map((m) => `${m}-05,susu,20,L,basi`)].join("\n"),
  };
}
const INFO = { name: "Kedai Saya", businessType: "kedai kopi" };
const TWO_MONTHS = { "2026-10": 45, "2026-11": 40 };

async function upload(service: Service, body: object = {}, cookie = "") {
  const response = await service.upload(post({ info: INFO, files: files(TWO_MONTHS), ...body }, cookie));
  return { response, cookie: cookieOf(response) || cookie, answer: (await response.clone().json()) as UploadAnswer };
}
async function start(service: Service, scenarioId: string, cookie = "", goal = S1) {
  const response = await service.start(post({ goal, scenarioId }, cookie));
  const events = (await response.text()).trim().split("\n").map((line) => JSON.parse(line) as StreamEvent);
  return { cookie: cookieOf(response) || cookie, done: events.find((e) => e.type === "done")! as Extract<StreamEvent, { type: "done" }> };
}
type Done = Awaited<ReturnType<typeof start>>["done"];
const approve = (service: Service, { runId, approval }: Done, cookie: string) => service.decide(post({ token: approval!.token, proposalHash: approval!.proposalHash, approve: true }, cookie), runId);
async function twin(service: Service, id: string, cookie: string) {
  return (await (await service.twin(get(id, cookie))).json()) as TwinView;
}
async function monitor(service: Service, id: string, cookie: string) {
  return (await (await service.monitor(get(id, cookie))).json()) as MonitorView;
}
async function briefing(service: Service, id: string, cookie = "") {
  return (await (await service.briefing(get(id, cookie))).json()) as Briefing;
}
/** Runs and approves until this kind of action is on. */
async function activate(service: Service, scenarioId: string, cookie: string, wanted: string) {
  for (let i = 0; i < 8; i++) {
    const { done, cookie: known } = await start(service, scenarioId, cookie);
    cookie = known;
    if (done.result.status !== "usulan_siap") break;
    const { action } = done.result.proposal;
    expect((await approve(service, done, cookie)).status).toBe(200);
    if ((action.type === "aktifkan_promo" ? action.promo : action.type) === wanted) return { cookie, runId: done.runId, action };
  }
  throw new Error(`${wanted} was never proposed`);
}

// A database may return the same data in another shape, so everything has to work with a real one too.
describe.each<[string, () => AgentStore]>([
  ["memory", memoryStore],
  ["PostgreSQL", () => sqlStore(database.rpc)],
])("with %s", (_, create) => {
  beforeEach(async () => {
    newStore = create;
    await database.clear();
  });

  describe("uploading a business", () => {
    it("saves the data and runs the agent on it, down to an approved action", async () => {
      const { service, log } = setup();
      const { response, cookie, answer } = await upload(service);
      expect(response.status).toBe(200);
      expect(answer).toMatchObject({ saved: true, scenarioId: expect.stringMatching(/^unggahan-/), reality: null, report: { problems: [] } });
      const id = answer.scenarioId!;
      const view = await twin(service, id, cookie);
      expect(view).toMatchObject({ scenario: { id, name: "Kedai Saya", targetProfit: null }, snapshotId: answer.snapshotId, dataCard: { label: expect.stringContaining("unggahan") } });
      const { done } = await start(service, id, cookie, "Naikkan laba jadi Rp40 juta");
      expect(done.result.status).toBe("usulan_siap");
      expect(await (await approve(service, done, cookie)).json()).toMatchObject({ status: "approved", execution: { status: "executed" } });
      const shop = (await (await service.shop(get(id, cookie))).json()) as ShopView;
      expect(shop.products.map((p) => p.name)).toEqual(["Kopi Susu", "Roti Bakar"]);
      expect(await (await service.uploads(get("", cookie))).json()).toMatchObject({ uploads: [{ id, name: "Kedai Saya", current: { start: "2026-11-01", end: "2026-11-30" } }] });
      expect(log).not.toHaveBeenCalled();
    });

    it("does not exist for anybody else", async () => {
      const { service } = setup();
      const { answer } = await upload(service);
      const id = answer.scenarioId!;
      const stranger = (await start(service, "S1")).cookie;
      expect(await errorOf(await service.twin(get(id, stranger)))).toEqual([404, "skenario_tidak_ada"]);
      expect(await errorOf(await service.monitor(get(id, stranger)))).toEqual([404, "skenario_tidak_ada"]);
      expect(await errorOf(await service.ideas(get(id, stranger)))).toEqual([404, "skenario_tidak_ada"]);
      expect(await errorOf(await service.shop(get(id, stranger)))).toEqual([404, "skenario_tidak_ada"]);
      expect(await errorOf(await service.start(post({ goal: S1, scenarioId: id }, stranger)))).toEqual([404, "skenario_tidak_ada"]);
      expect(await errorOf(await service.reset(post({ scenarioId: id }, stranger)))).toEqual([404, "skenario_tidak_ada"]);
      expect(await errorOf(await service.deleteUpload(post({}, stranger), id))).toEqual([404, "skenario_tidak_ada"]);
      expect(await errorOf(await service.upload(post({ info: INFO, files: files(TWO_MONTHS), replaces: id }, stranger)))).toEqual([404, "skenario_tidak_ada"]);
    });

    it("explains what is wrong and saves nothing", async () => {
      const { service } = setup();
      const { response, cookie, answer } = await upload(service, { files: { penjualan: `${HEADERS.penjualan}\n2026-11-01,9,Kopi,satu,25000,0,selesai` } });
      expect(response.status).toBe(422);
      expect(answer).toMatchObject({ saved: false, scenarioId: null });
      expect(answer.report.problems.length).toBeGreaterThan(0);
      expect(await (await service.uploads(get("", cookie))).json()).toEqual({ uploads: [] });
    });

    it.each<[string, unknown, number, string]>([
      ["an unknown field", { info: INFO, files: {}, admin: true }, 400, "tidak_valid"],
      ["an unknown file", { info: INFO, files: { rahasia: "x" } }, 400, "tidak_valid"],
      ["no name", { info: { businessType: "kedai" }, files: {} }, 400, "tidak_valid"],
      ["too much text", { info: INFO, files: { penjualan: "x".repeat(2_100_000) } }, 413, "terlalu_besar"],
      ["a huge body", "x".repeat(4_000_000), 413, "terlalu_besar"],
      ["an example as the one to replace", { info: INFO, files: {}, replaces: "S1" }, 404, "skenario_tidak_ada"],
    ])("refuses %s", async (_, body, status, code) => {
      expect(await errorOf(await setup().service.upload(post(body)))).toEqual([status, code]);
    });

    it("refuses another site", async () => {
      expect(await errorOf(await setup().service.upload(post({ info: INFO, files: {} }, "", { "sec-fetch-site": "cross-site" })))).toEqual([403, "asal_ditolak"]);
    });

    it("allows three a minute and five in total", async () => {
      const { service } = setup();
      let { cookie } = await upload(service);
      for (let i = 0; i < 2; i++) ({ cookie } = await upload(service, {}, cookie));
      expect((await upload(service, {}, cookie)).response.status).toBe(429);
      time = new Date(time.getTime() + 60_000);
      for (let i = 0; i < 2; i++) expect((await upload(service, {}, cookie)).response.status).toBe(200);
      expect(await errorOf((await upload(service, {}, cookie)).response)).toEqual([409, "terlalu_banyak_unggahan"]);
    });

    it("deletes the data and everything that was done with it", async () => {
      const { service } = setup();
      const { cookie, answer } = await upload(service);
      const { done } = await start(service, answer.scenarioId!, cookie);
      expect((await service.deleteUpload(post({}, cookie), answer.scenarioId!)).status).toBe(200);
      expect(await errorOf(await service.twin(get(answer.scenarioId!, cookie)))).toEqual([404, "skenario_tidak_ada"]);
      expect(await errorOf(await service.read(get("", cookie), done.runId))).toEqual([404, "tidak_ditemukan"]);
      expect(await errorOf(await service.deleteUpload(post({}, cookie), "S1"))).toEqual([404, "skenario_tidak_ada"]);
    });

    it("hands out a template for each file", async () => {
      const { service } = setup();
      for (const [name, header] of Object.entries(HEADERS)) {
        const response = await service.template(name);
        expect(response.headers.get("content-disposition")).toContain(`${name}.csv`);
        expect(await response.text()).toContain(header);
      }
      expect((await service.template("../rahasia")).status).toBe(404);
    });
  });

  describe("Reality Monitor for an upload", () => {
    it("compares the next month with the plan", async () => {
      const { service } = setup();
      const first = await upload(service);
      const id = first.answer.scenarioId!;
      const { cookie, action } = await activate(service, id, first.cookie, "bundle");
      expect(action).toMatchObject({ offer: { kind: "bundle" } });
      const before = await monitor(service, id, cookie);
      expect(before).toMatchObject({ reports: [], canSkipMonth: false });
      expect(before.waiting).toContain("bundle");

      time = new Date("2027-01-02T05:00:00Z");
      const worse = await upload(service, { replaces: id, files: files({ ...TWO_MONTHS, "2026-12": 20 }) }, cookie);
      expect(worse.answer).toMatchObject({ scenarioId: id, reality: { source: "unggahan", after: { period: { start: "2026-12-01" } } } });
      // The bundle started on 26 December, so December says nothing about it.
      expect(worse.answer.reality).toMatchObject({ verdict: "belum_bisa_dinilai", advice: "tunggu_data" });

      time = new Date("2027-02-02T05:00:00Z");
      const later = await upload(service, { replaces: id, files: files({ ...TWO_MONTHS, "2026-12": 20, "2027-01": 10 }) }, cookie);
      expect(later.answer.reality).toMatchObject({ verdict: "di_bawah", advice: "pertimbangkan_kembalikan" });
      expect(later.answer.reality!.levers).toContain("bundle");
      const after = await monitor(service, id, cookie);
      expect(after.reports).toHaveLength(2);
      expect(after.reports[0].after.period.start).toBe("2027-01-01");
      expect(after.waiting).toEqual([]);
      expect(after.undoable.map((u) => u.change)).toContain("bundle");
    });

    it("makes no report when the same period is sent again", async () => {
      const { service } = setup();
      const { cookie, answer } = await upload(service);
      const again = await upload(service, { replaces: answer.scenarioId, info: { ...INFO, name: "Kedai Baru" } }, cookie);
      expect(again.answer).toMatchObject({ scenarioId: answer.scenarioId, reality: null });
      expect((await twin(service, answer.scenarioId!, cookie)).scenario.name).toBe("Kedai Baru");
    });
  });

  describe("Reality Monitor for an example", () => {
    const skip = (service: Service, cookie: string, outcome = "sesuai", scenarioId = "S1") => service.nextMonth(post({ scenarioId, outcome }, cookie));
    const reportOf = async (response: Response) => ((await response.json()) as { report: RealityReport }).report;

    it.each(["sesuai", "di_bawah"])("shows a month that goes %s", async (outcome) => {
      const { service } = setup();
      const { cookie, runId } = await activate(service, "S1", "", "bundle");
      const old = await twin(service, "S1", cookie);
      const report = await reportOf(await skip(service, cookie, outcome));
      expect(report).toMatchObject({ source: "sintetis", verdict: outcome, before: { profit: 15_000_000 } });
      const now = await twin(service, "S1", cookie);
      expect(now.snapshotId).not.toBe(old.snapshotId);
      expect(now.current.profit).toBe(report.after.profit);
      const view = await monitor(service, "S1", cookie);
      expect(view).toMatchObject({ waiting: [], canSkipMonth: true, undoable: expect.arrayContaining([{ change: "bundle", runId }]) });
      expect((await service.undo(post({}, cookie), runId)).status).toBe(200);
    });

    it("does not touch another visitor", async () => {
      const { service } = setup();
      const { cookie } = await activate(service, "S1", "", "bundle");
      await skip(service, cookie);
      const other = (await start(service, "S1")).cookie;
      expect((await twin(service, "S1", other)).current.profit).toBe(15_000_000);
    });

    it("ends an approval that was given for the old numbers", async () => {
      const { service } = setup();
      const { done, cookie } = await start(service, "S1");
      expect((await skip(service, cookie)).status).toBe(200);
      expect(await errorOf(await approve(service, done, cookie))).toEqual([409, "data_berubah"]);
      expect(await errorOf(await service.ask(post({ message: "Kenapa?" }, cookie), done.runId))).toEqual([409, "data_berubah"]);
      expect(await errorOf(await service.revise(post({ cause: "asumsi_berubah", changes: [{ field: "wasteSaving", value: 1_000_000 }] }, cookie), done.runId))).toEqual([409, "data_berubah"]);
      // Saying no is always possible.
      const { token, proposalHash } = done.approval!;
      expect((await service.decide(post({ token, proposalHash, approve: false }, cookie), done.runId)).status).toBe(200);
    });

    it("lets the agent see how it went, and goes back to the start after a reset", async () => {
      const { service } = setup();
      const { cookie } = await activate(service, "S1", "", "bundle");
      await skip(service, cookie, "di_bawah");
      expect((await start(service, "S1", cookie)).done.result.status).toBe("usulan_siap");
      expect((await service.reset(post({ scenarioId: "S1" }, cookie))).status).toBe(200);
      expect((await twin(service, "S1", cookie)).current.profit).toBe(15_000_000);
      expect((await monitor(service, "S1", cookie)).reports).toEqual([]);
    });

    it("stops after twelve months, and wants real files for an upload", async () => {
      const { service } = setup();
      let cookie = "";
      for (let i = 0; i < 12; i++) {
        const response = await skip(service, cookie);
        expect(response.status).toBe(200);
        cookie = cookieOf(response) || cookie;
      }
      expect(await errorOf(await skip(service, cookie))).toEqual([409, "bulan_habis"]);
      expect((await monitor(service, "S1", cookie)).canSkipMonth).toBe(false);
      const { answer } = await upload(service, {}, cookie);
      expect(await errorOf(await skip(service, cookie, "sesuai", answer.scenarioId!))).toEqual([409, "khusus_contoh"]);
      expect(await errorOf(await skip(service, cookie, "luar_biasa"))).toEqual([400, "tidak_valid"]);
      expect(await errorOf(await skip(service, cookie, "sesuai", "__proto__"))).toEqual([404, "skenario_tidak_ada"]);
    });

    it("skips one month at a time", async () => {
      const { service } = setup();
      const { cookie } = await start(service, "S1");
      const answers = await Promise.all([skip(service, cookie), skip(service, cookie), skip(service, cookie)]);
      const passed = answers.filter((a) => a.status === 200).length;
      expect(passed).toBeGreaterThan(0);
      expect((await monitor(service, "S1", cookie)).reports).toHaveLength(passed);
    });
  });

  describe("what the agent says first", () => {
    it("names the drop, its cause, and a goal that starts a run", async () => {
      const { service } = setup();
      const first = await briefing(service, "S4");
      expect(first).toMatchObject({ status: "laba_turun", previousProfit: 17_487_400, profit: 12_718_000, causes: [{ kind: "harga_bahan", ingredient: "kopi" }, { kind: "limbah" }] });
      expect(first.headline).toContain("Rp4.769.400");
      expect(first.causes[0].message).toMatch(/^Harga kopi naik dari Rp[\d.]+ ke Rp[\d.]+ per kg\.$/);
      const { done } = await start(service, "S4", "", first.goal!.text);
      expect(done.result.status).toBe("usulan_siap");
    });
    it("does not nag while an approved action is still waiting for its month", async () => {
      const { service } = setup();
      const { cookie } = await activate(service, "S1", "", "bundle");
      expect(await briefing(service, "S1", cookie)).toMatchObject({ status: "menunggu_hasil", goal: null });
      await service.nextMonth(post({ scenarioId: "S1", outcome: "di_bawah" }, cookie));
      const after = await briefing(service, "S1", cookie);
      expect(after.status).toBe("hasil_di_bawah");
      expect(after.goal!.targetProfit).toBeGreaterThan(after.profit);
    });
    it("refuses an unknown hunch", async () => {
      expect(await errorOf(await setup().service.briefing(new Request(`${SITE}/api?scenarioId=S1&worry=ngawur`)))).toEqual([400, "tidak_valid"]);
    });
    it("uses the month before as the goal for uploaded data", async () => {
      const { service } = setup();
      const { answer, cookie } = await upload(service);
      const first = await briefing(service, answer.scenarioId!, cookie);
      expect(first.status).toBe("laba_turun");
      expect(first.goal!.targetProfit).toBe(first.previousProfit);
      expect(await errorOf(await service.briefing(get(answer.scenarioId!)))).toEqual([404, "skenario_tidak_ada"]);
    });
  });

  describe("what the agent remembers", () => {
    const refuse = (service: Service, { runId, approval }: Done, cookie: string) => service.decide(post({ token: approval!.token, proposalHash: approval!.proposalHash, approve: false }, cookie), runId);
    const items = async (service: Service, cookie: string, id = "S1") => ((await (await service.memory(get(id, cookie))).json()) as MemoryView).items;
    const forget = (service: Service, id: string, cookie: string, scenarioId = "S1") => service.forget(post({ scenarioId, id }, cookie));
    const actionOf = ({ result }: Done) => (result.status === "usulan_siap" ? result.proposal.action : null);

    it("does not propose a refused action in a new run, until the owner deletes the refusal", async () => {
      const { service, log } = setup();
      const { done: first, cookie } = await start(service, "S1");
      expect(actionOf(first)?.type).toBe("pesan_sampel");
      expect((await refuse(service, first, cookie)).status).toBe(200);
      const { done: second } = await start(service, "S1", cookie);
      expect(actionOf(second)?.type).not.toBe("pesan_sampel");
      expect(await items(service, cookie)).toEqual([{ id: first.runId, kind: "penolakan", message: expect.stringContaining("sampel susu dari Pemasok B"), since: expect.any(String) }]);
      expect(await items(service, cookie, "S2")).toEqual([]);
      expect((await forget(service, first.runId, cookie)).status).toBe(200);
      expect(actionOf((await start(service, "S1", cookie)).done)?.type).toBe("pesan_sampel");
      expect(log).not.toHaveBeenCalled();
    });
    it("keeps a ban on promos for the next run, until the owner deletes it", async () => {
      const { service } = setup();
      const response = await service.start(post({ goal: `${S1} tanpa promo`, scenarioId: "S1" }));
      const cookie = cookieOf(response);
      await response.text();
      expect((await items(service, cookie)).map((i) => i.id)).toEqual(["promo"]);
      const { done } = await start(service, "S1", cookie);
      expect(JSON.stringify(done.result)).not.toContain("aktifkan_promo");
      await forget(service, "promo", cookie);
      expect(await items(service, cookie)).toEqual([]);
    });
    it("does not take comparing suppliers for a yes to switching", async () => {
      const { service } = setup();
      const response = await service.start(post({ goal: `${S1}. Jangan ganti pemasok`, scenarioId: "S1" }));
      const cookie = cookieOf(response);
      await response.text();
      const room = await service.start(post({ goal: "Cari pemasok yang lebih murah", scenarioId: "S1", module: "doppelganger", ingredient: "susu" }, cookie));
      const { result } = (await room.text()).trim().split("\n").map((line) => JSON.parse(line)).find((e) => e.type === "done");
      expect(result.offers.length).toBeGreaterThan(0);
      expect((await items(service, cookie)).map((i) => i.id)).toEqual(["pemasok"]);
    });
    it("learns from a later message, and forgets everything on a reset", async () => {
      const { service } = setup();
      const { done, cookie } = await start(service, "S1");
      await (await service.ask(post({ message: "Cari cara lain, jangan pakai promo" }, cookie), done.runId)).text();
      expect((await items(service, cookie)).map((i) => i.id)).toEqual(["promo"]);
      await service.reset(post({ scenarioId: "S1" }, cookie));
      expect(await items(service, cookie)).toEqual([]);
    });
    it("remembers other bans, and a question changes nothing", async () => {
      const { service } = setup();
      const response = await service.start(post({ goal: `${S1}. Jangan ganti pemasok, tanpa promo`, scenarioId: "S1" }));
      const cookie = cookieOf(response);
      const { runId } = (await response.text()).trim().split("\n").map((line) => JSON.parse(line)).find((e) => e.type === "done");
      await (await service.ask(post({ message: "Kenapa harus pakai promo?" }, cookie), runId)).text();
      expect((await items(service, cookie)).map((i) => [i.id, i.kind])).toEqual([["promo", "larangan"], ["pemasok", "larangan"]]);
      await forget(service, "pemasok", cookie);
      expect((await items(service, cookie)).map((i) => i.id)).toEqual(["promo"]);
    });
    it("asks again when a new month is in", async () => {
      const { service } = setup();
      const { done, cookie } = await start(service, "S1");
      await refuse(service, done, cookie);
      await service.nextMonth(post({ scenarioId: "S1", outcome: "sesuai" }, cookie));
      expect(await items(service, cookie)).toEqual([]);
    });
    it("belongs to one visitor", async () => {
      const { service } = setup();
      const { done, cookie } = await start(service, "S1");
      await refuse(service, done, cookie);
      const stranger = (await start(service, "S2")).cookie;
      expect(await items(service, stranger)).toEqual([]);
      await forget(service, done.runId, stranger);
      expect(await items(service, cookie)).toHaveLength(1);
    });
  });

  describe("customer groups and offers", () => {
    it("come without a run", async () => {
      const ideas = await (await setup().service.ideas(get("S1"))).json();
      expect(ideas.personas.length).toBeGreaterThanOrEqual(3);
      expect(ideas.offerIdeas).toHaveLength(3);
    });
    it("can be switched off one by one", async () => {
      const { service } = setup({ env: { FEATURES_OFF: "MIRROR, phoenix" } });
      expect(await (await service.ideas(get("S1"))).json()).toMatchObject({ personas: [], offerIdeas: [{}, {}, {}] });
      expect((await start(service, "S1", "", "Laba Rp90 juta")).done.result).toMatchObject({ personas: [], recovery: null });
    });
    it("shows the package that is on in the shop, until it is taken back", async () => {
      const { service } = setup();
      const { cookie, runId, action } = await activate(service, "S1", "", "bundle");
      const shop = async () => (await (await service.shop(get("S1", cookie))).json()) as ShopView;
      expect((await shop()).offers.bundle).toEqual(action.type === "aktifkan_promo" && action.offer);
      const { approval } = await (await service.undo(post({}, cookie), runId)).json();
      await service.undo(post({ token: approval.token, approve: true }, cookie), runId);
      expect((await shop()).offers.bundle).toBeUndefined();
    });
    it("plans a way back when the target is out of reach", async () => {
      const { done } = await start(setup().service, "S1", "", "Naikkan laba jadi Rp90 juta");
      expect(done.result.recovery).toMatchObject({ targetProfit: 90_000_000, steps: [{}, {}, {}] });
    });
  });

  describe("what became of an email", () => {
    const sign = (body: string, { id = "msg_1", at = time, secret = HOOK_SECRET } = {}) => {
      const seconds = Math.floor(at.getTime() / 1000);
      const signature = createHmac("sha256", Buffer.from(secret.replace("whsec_", ""), "base64")).update(`${id}.${seconds}.${body}`).digest("base64");
      return { "svix-id": id, "svix-timestamp": `${seconds}`, "svix-signature": `v1,AAAA v1,${signature}` };
    };
    const hook = (service: Service, event: unknown, options = {}) => {
      const body = JSON.stringify(event);
      return service.emailStatus(new Request(`${SITE}/api/webhooks/resend`, { method: "POST", body, headers: sign(body, options) }));
    };

    async function sent(answer: () => Response = () => Response.json({ id: "email-1" })) {
      const mails: { tags: { name: string; value: string }[] }[] = [];
      const app = setup({ fetch: async (_: unknown, init: RequestInit) => (mails.push(JSON.parse(String(init.body))), answer()) });
      const { service } = app;
      const { cookie, runId } = await activate(service, "S1", "", "pesan_sampel");
      const tags = Object.fromEntries(mails[0].tags.map((t) => [t.name, t.value]));
      const event = (type: string, id = "email-1", changed = {}) => ({ type, created_at: "x", data: { email_id: id, tags: { ...tags, ...changed } } });
      const email = async () => (await (await service.read(get("", cookie), runId)).json()).execution;
      return { ...app, event, email, mails, cookie };
    }

    it("shows that it bounced, and keeps that when an older message comes later", async () => {
      const { service, event, email, mails } = await sent();
      // The mail service only takes these characters.
      for (const { name, value } of mails[0].tags) expect(`${name}${value}`).toMatch(/^[\w-]{1,256}$/);
      expect((await hook(service, event("email.delivery_delayed"))).status).toBe(200);
      expect((await email()).email.delivery.status).toBe("tertunda");
      expect((await hook(service, event("email.bounced"))).status).toBe(200);
      await hook(service, event("email.delivered"));
      expect((await email()).email).toMatchObject({ status: "terkirim", delivery: { status: "terpental" } });
    });

    it("settles an email of which nobody knew whether it went out", async () => {
      const { service, event, email } = await sent(() => new Response("", { status: 500 }));
      expect(await email()).toMatchObject({ status: "executed", email: { status: "tidak_pasti" } });
      await hook(service, event("email.delivered", "email-9"));
      expect(await email()).toMatchObject({ status: "executed", email: { status: "terkirim", id: "email-9", delivery: { status: "sampai" } } });
    });

    it("changes nothing for another email, another run, or another kind of message", async () => {
      const { service, event, email } = await sent();
      for (const e of [event("email.bounced", "email-2"), event("email.bounced", "email-1", { run: "lain" }), event("email.bounced", "email-1", { owner: "orang-lain" }), event("email.opened"), event("toString"), { type: "email.bounced" }, []]) {
        expect((await hook(service, e)).status).toBe(200);
      }
      expect((await email()).email.delivery).toBeUndefined();
    });

    it("refuses a wrong, missing, or old signature, and is closed without a secret", async () => {
      const { service, event, email } = await sent();
      const old = new Date(time.getTime() - 6 * 60_000);
      expect((await hook(service, event("email.bounced"), { secret: "whsec_c2FsYWg=" })).status).toBe(401);
      expect((await hook(service, event("email.bounced"), { at: old })).status).toBe(401);
      expect((await service.emailStatus(new Request(SITE, { method: "POST", body: "{}" }))).status).toBe(401);
      const body = JSON.stringify(event("email.bounced"));
      expect((await service.emailStatus(new Request(SITE, { method: "POST", body: `${body} `, headers: sign(body) }))).status).toBe(401);
      expect((await email()).email.delivery).toBeUndefined();
      expect((await hook(setup({ env: { RESEND_WEBHOOK_SECRET: undefined } }).service, event("email.bounced"))).status).toBe(404);
    });
  });

  describe("accounts", () => {
    const RINA = "11111111-1111-4111-8111-111111111111";
    const users: Record<string, { id: string; app_metadata?: object }> = {
      "rina@chronos.test": { id: RINA },
      "budi@chronos.test": { id: "22222222-2222-4222-8222-222222222222" },
      "juri@chronos.test": { id: "33333333-3333-4333-8333-333333333333", app_metadata: { role: "viewer", owner_id: RINA } },
      "salah@chronos.test": { id: "44444444-4444-4444-8444-444444444444", app_metadata: { role: "viewer", owner_id: "bukan-id" } },
    };
    /** Answers the way Supabase Auth does. */
    const supabase = () => vi.fn(async (url: string, init: RequestInit) => {
      const { email, password } = JSON.parse(String(init.body));
      if (url.endsWith("/signup")) {
        if (users[email]) return Response.json({ code: 422, error_code: "user_already_exists", msg: "rahasia" }, { status: 422 });
        return Response.json(email.startsWith("cek") ? { id: RINA, email } : { access_token: "token-supabase", user: { id: "55555555-5555-4555-8555-555555555555", email } });
      }
      if (password === "belum-konfirmasi") return Response.json({ error_code: "email_not_confirmed" }, { status: 400 });
      if (!users[email] || password !== "kata-sandi-1") return Response.json({ error_code: "invalid_credentials" }, { status: 400 });
      return Response.json({ access_token: "token-supabase", refresh_token: "r", user: { ...users[email], email } });
    });
    const app = () => {
      const fetch = supabase();
      return { ...setup({ fetch }), fetch };
    };
    const logIn = async (service: Service, email: string, password = "kata-sandi-1") => {
      const response = await service.logIn(post({ email, password }));
      return { response, cookie: cookieOf(response) };
    };
    const who = async (service: Service, cookie: string) => (await service.me(get("", cookie))).json();

    it("follows the owner to another device, and shows no token of Supabase", async () => {
      const { service, fetch } = app();
      const { response, cookie } = await logIn(service, "rina@chronos.test");
      expect(await response.clone().json()).toEqual({ loggedIn: true, email: "rina@chronos.test", role: "owner", canLogIn: true });
      expect(response.headers.get("set-cookie")).toMatch(/^chronos_session=.*HttpOnly; SameSite=Lax; Secure$/);
      expect(`${await response.text()}${response.headers.get("set-cookie")}`).not.toContain("token-supabase");
      expect(fetch.mock.calls[0][0]).toBe("https://proyek.supabase.test/auth/v1/token?grant_type=password");
      const headers = new Headers(fetch.mock.calls[0][1].headers);
      expect(headers.get("apikey")).toBe("sb_publishable_test");
      expect(headers.has("authorization")).toBe(false);
      const { answer } = await upload(service, {}, cookie);
      const elsewhere = (await logIn(service, "rina@chronos.test")).cookie;
      expect((await twin(service, answer.scenarioId!, elsewhere)).scenario.name).toBe("Kedai Saya");
      const other = (await logIn(service, "budi@chronos.test")).cookie;
      expect((await service.twin(get(answer.scenarioId!, other))).status).toBe(404);
    });

    it("lets a viewer look but never change anything", async () => {
      const { service } = app();
      const owner = (await logIn(service, "rina@chronos.test")).cookie;
      const { answer } = await upload(service, {}, owner);
      const id = answer.scenarioId!;
      const { done } = await start(service, id, owner);
      const viewer = (await logIn(service, "juri@chronos.test")).cookie;
      expect(await who(service, viewer)).toMatchObject({ role: "viewer" });
      expect((await twin(service, id, viewer)).scenario.name).toBe("Kedai Saya");
      expect((await service.read(get("", viewer), done.runId)).status).toBe(200);
      const { token, proposalHash } = done.approval!;
      const writes: [string, Promise<Response>][] = [
        ["profile", service.saveProfile(post({ scenarioId: id, profile: { started: true } }, viewer))],
        ["start", service.start(post({ goal: S1, scenarioId: id }, viewer))],
        ["decide", service.decide(post({ token, proposalHash, approve: true }, viewer), done.runId)],
        ["revise", service.revise(post({ cause: "asumsi_berubah", changes: [{ field: "wasteSaving", value: 1_000_000 }] }, viewer), done.runId)],
        ["ask", service.ask(post({ message: "Kenapa?" }, viewer), done.runId)],
        ["budget", service.changeBudget(post({ maxCost: 100_000 }, viewer), done.runId)],
        ["execute", service.execute(post({}, viewer), done.runId)],
        ["undo", service.undo(post({}, viewer), done.runId)],
        ["task", service.finishTask(post({}, viewer), done.runId)],
        ["price", service.movePrice(post({ percent: 10 }, viewer), done.runId)],
        ["contact", service.contactOpened(post({ channel: "email" }, viewer), done.runId)],
        ["reset", service.reset(post({ scenarioId: id }, viewer))],
        ["forget", service.forget(post({ scenarioId: id, id: "promo" }, viewer))],
        ["upload", service.upload(post({ info: INFO, files: files(TWO_MONTHS) }, viewer))],
        ["delete", service.deleteUpload(post({}, viewer), id)],
        ["month", service.nextMonth(post({ scenarioId: "S1", outcome: "sesuai" }, viewer))],
      ];
      for (const [name, answer] of writes) expect([name, ...(await errorOf(await answer))]).toEqual([name, 403, "hanya_melihat"]);
      // A viewer of nobody sees an empty business of their own, not that of somebody else.
      const lost = (await logIn(service, "salah@chronos.test")).cookie;
      expect((await service.twin(get(id, lost))).status).toBe(404);
    });

    it("does not believe a cookie that somebody changed, or an old one", async () => {
      const { service } = app();
      const { cookie } = await logIn(service, "juri@chronos.test");
      const [name, value] = cookie.split("=");
      const [text, signature] = value.split(".");
      const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(text, "base64url").toString()), role: "owner" })).toString("base64url");
      for (const bad of [`${forged}.${signature}`, text, `${text}.`, `.${signature}`, `${text}.${signature}.x`, "x.y"]) expect(await who(service, `${name}=${bad}`)).toMatchObject({ loggedIn: false });
      expect(await who(service, cookie)).toMatchObject({ loggedIn: true });
      time = new Date(time.getTime() + 24 * 3_600_000 + 1);
      expect(await who(service, cookie)).toMatchObject({ loggedIn: false });
    });

    it("says what went wrong without the words of Supabase", async () => {
      const { service } = app();
      expect(await errorOf((await logIn(service, "rina@chronos.test", "salah-sandi")).response)).toEqual([401, "login_salah"]);
      // The same answer for an address that is not known.
      expect(await errorOf((await logIn(service, "siapa@chronos.test")).response)).toEqual([401, "login_salah"]);
      expect(await errorOf((await logIn(service, "rina@chronos.test", "belum-konfirmasi")).response)).toEqual([403, "email_belum_dikonfirmasi"]);
      expect(await errorOf((await logIn(service, "bukan-email")).response)).toEqual([400, "tidak_valid"]);
      const taken = await service.signUp(post({ email: "rina@chronos.test", password: "kata-sandi-1" }));
      expect(taken.status).toBe(409);
      expect(await taken.text()).not.toContain("rahasia");
    });

    it("signs up, with or without a confirmation email", async () => {
      const { service } = app();
      const direct = await service.signUp(post({ email: "baru@chronos.test", password: "kata-sandi-1" }));
      expect(await who(service, cookieOf(direct))).toMatchObject({ loggedIn: true, email: "baru@chronos.test", role: "owner" });
      const waiting = await service.signUp(post({ email: "cek@chronos.test", password: "kata-sandi-1" }));
      expect(waiting.headers.get("set-cookie")).toBeNull();
      expect(await waiting.json()).toMatchObject({ loggedIn: false, status: "cek_email" });
    });

    it("logs out", async () => {
      const { service } = app();
      const { cookie } = await logIn(service, "rina@chronos.test");
      const response = await service.logOut(post({}, cookie));
      expect(response.headers.get("set-cookie")).toContain("chronos_session=; Path=/; Max-Age=0");
    });

    it("stops somebody who keeps guessing", async () => {
      const { service, fetch } = app();
      for (let i = 0; i < 50; i++) await logIn(service, "rina@chronos.test", `tebakan-${i}`);
      expect(await errorOf((await logIn(service, "rina@chronos.test")).response)).toEqual([429, "terlalu_sering"]);
      expect(fetch).toHaveBeenCalledTimes(50);
    });

    it("works without accounts when Supabase is not set up, and stays vague when it is down", async () => {
      const without = setup({ env: { SUPABASE_PUBLISHABLE_KEY: undefined } });
      expect(await who(without.service, "")).toEqual({ loggedIn: false, email: null, role: "owner", canLogIn: false });
      expect(await errorOf((await logIn(without.service, "rina@chronos.test")).response)).toEqual([404, "login_belum_diatur"]);
      const down = setup({ fetch: async () => new Response("<html>proyek.supabase.test", { status: 502 }) });
      const { response } = await logIn(down.service, "rina@chronos.test");
      expect(response.status).toBe(503);
      expect(await response.text()).not.toContain("supabase");
    });
  });
});
