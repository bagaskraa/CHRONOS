import { expect, it } from "vitest";
import { nextPanel, opening, openSession, requestFor, turnIn, type Panel } from "./talk";

const after = (...events: Parameters<typeof nextPanel>[1][]) => events.reduce<Panel>(nextPanel, "closed");

it("shows the chat for as long as the pointer stays, and keeps it after a click", () => {
  expect(after("enter")).toBe("peek");
  expect(after("enter", "leave")).toBe("closed");
  expect(after("enter", "press")).toBe("open");
  expect(after("enter", "press", "leave")).toBe("open");
  expect(after("enter", "use", "leave")).toBe("open");
});
it("closes on a second click and does not open again under a resting pointer", () => {
  expect(after("press")).toBe("open");
  expect(after("press", "press")).toBe("closed");
  expect(after("press", "enter")).toBe("open");
  expect(after("enter", "use", "close")).toBe("closed");
});

const session = (sessionId: string, module: "blackbox" | "chronos", snapshot = "v2") => ({ id: sessionId + "-latest", sessionId, module, snapshot });
const sessions = [session("c", "chronos"), session("b", "blackbox"), session("a", "blackbox", "v1")];
it("continues the newest talk about today's data in the same room", () => {
  expect(openSession(sessions, "blackbox", "v2")?.sessionId).toBe("b");
  expect(openSession(sessions, "domino", "v2")).toBeUndefined();
  expect(openSession(sessions, "blackbox", "v3")).toBeUndefined();
});
it("opens an older talk only when the owner picks it, and never one from another room", () => {
  expect(openSession(sessions, "blackbox", "v2", "a")?.sessionId).toBe("a");
  expect(openSession(sessions, "blackbox", "v2", null)).toBeUndefined();
  expect(openSession(sessions, "blackbox", "v2", "c")).toBeUndefined();
});

it("sends each room only the fields its server contract accepts", () => {
  const rules = { keepPrices: true, keepStaff: true, sampleBeforeSwitch: true, maxSpendPerAction: 1, maxSpendPerMonth: 2 };
  const base = { scenarioId: "S1", goal: "Cek", rules };
  const given = { ...base, goal: " Cek ", ingredient: "susu", sourceId: "run" };
  expect(requestFor("blackbox", given)).toEqual({ ...base, module: "blackbox" });
  expect(requestFor("chronos", given)).toEqual({ ...base, module: "chronos" });
  expect(requestFor("doppelganger", given)).toEqual({ ...base, module: "doppelganger", ingredient: "susu" });
  expect(requestFor("domino", given)).toEqual({ ...base, module: "domino", sourceId: "run" });
});

it("suggests the target from the report, or else the room's own example", () => {
  const goal = { text: "Naikkan laba jadi Rp25.000.000 per bulan", targetProfit: 25_000_000 };
  expect(opening("chronos", { goal })).toBe(goal.text);
  expect(opening("chronos", { goal: null })).toBe("Naikkan laba tanpa menaikkan harga jual.");
  expect(opening("blackbox", { goal })).toBe("Kenapa laba saya berubah dibanding periode sebelumnya?");
});

it("keeps an unfinished message in its own talk, and drops an unsaved answer once the data changes", () => {
  const turn = { room: "blackbox" as const, question: "Kenapa?", talk: null, snapshot: "v1" };
  expect(turnIn(turn, "blackbox", null, "v1")).toBe(turn);
  expect(turnIn(turn, "chronos", null, "v1")).toBeUndefined();
  expect(turnIn(turn, "blackbox", "older", "v1")).toBeUndefined();
  // The server may refuse a message because the data changed. The owner still has to read why.
  expect(turnIn(turn, "blackbox", null, "v2")).toBe(turn);
  expect(turnIn({ ...turn, lost: "Laba turun." }, "blackbox", null, "v2")).toBeUndefined();
  expect(turnIn(undefined, "blackbox", null, "v1")).toBeUndefined();
});
