import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { chronos } from "@/lib/client/chronos";
import { agentService } from "@/lib/server/agent-service";
import { readConfig } from "@/lib/server/config";
import { memoryStore } from "@/lib/server/memory-store";
import { ingredientToCompare, type Room } from "../ruang/session";
import { opening, openSession, requestFor } from "./talk";

beforeEach(() => {
  const config = readConfig({ NODE_ENV: "test", AI_DISABLED: "1", DEMO_SECRET: "x".repeat(32) }, () => "");
  const service = agentService({ config, store: memoryStore(), log: () => {}, now: () => new Date("2027-01-02T05:00:00Z") });
  let cookie = "";
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    const url = new URL(path, "http://localhost:3000");
    const request = new Request(url, { ...init, headers: { ...(init.headers as object), cookie, "sec-fetch-site": "same-origin" } });
    const [, id, ask] = /^\/api\/agent\/runs\/([^/]+)(\/ask)?$/.exec(url.pathname) ?? [];
    const response = await (id ? ask ? service.ask(request, id) : service.read(request, id)
      : url.pathname.endsWith("/sessions") ? service.sessions(request)
      : url.pathname.endsWith("/twin") ? service.twin(request)
      : url.pathname.endsWith("/briefing") ? service.briefing(request) : service.start(request));
    cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return response;
  });
});
afterEach(() => void vi.unstubAllGlobals());

async function say(room: Room, goal: string, more: { ingredient?: string; sourceId?: string } = {}) {
  const twin = await chronos.twin("S1");
  return chronos.start(requestFor(room, { scenarioId: "S1", goal, rules: twin.defaultRules, ...more }), () => {});
}

it("is understood by the server in every room, with the words it suggests itself", async () => {
  const [twin, report] = await Promise.all([chronos.twin("S1"), chronos.briefing("S1")]);
  const ingredient = ingredientToCompare(twin.current.ingredients, twin.previous?.ingredients);
  expect((await say("blackbox", opening("blackbox", report))).result.status).toBe("jawaban");
  expect((await say("doppelganger", opening("doppelganger", report), { ingredient })).result.status).toBe("jawaban");
  const strategy = await say("chronos", opening("chronos", report));
  expect(strategy.result.status).toBe("usulan_siap");
  expect((await say("domino", opening("domino", report), { sourceId: strategy.runId })).result.status).toBe("jawaban");
});

it("asks for the target and goes on in the same talk once the owner names it", async () => {
  const first = await say("chronos", "Naikkan laba tanpa menaikkan harga jual.");
  expect(first.result.status).toBe("butuh_jawaban");
  const second = await chronos.ask(first.runId, "25 juta aja", () => {});
  expect(second.result.status).toBe("usulan_siap");
  const { sessions } = await chronos.sessions("S1");
  const { snapshotId } = await chronos.twin("S1");
  expect(sessions).toHaveLength(1);
  expect(openSession(sessions, "chronos", snapshotId)).toMatchObject({ sessionId: first.runId, id: second.runId, status: "pending_approval" });
});
