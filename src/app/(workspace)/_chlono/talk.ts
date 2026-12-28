import type { Briefing } from "@/lib/agent/events";
import type { Goal, Session } from "@/lib/client/chronos";
import type { OwnerRules } from "@/lib/policy/echo";
import { rooms, type Room } from "../ruang/session";

export type Panel = "closed" | "peek" | "open";

/** A look lasts as long as the pointer stays. A click, or anything done inside, keeps the panel open. */
export function nextPanel(now: Panel, event: "enter" | "leave" | "press" | "use" | "close"): Panel {
  switch (event) {
    case "enter": return now === "closed" ? "peek" : now;
    case "leave": return now === "peek" ? "closed" : now;
    case "press": return now === "open" ? "closed" : "open";
    case "use": return "open";
    case "close": return "closed";
  }
}

/** `sessions` come newest first. `chosen` = the owner's own pick, or null for a new talk. Old data cannot be asked about, so it never opens by itself. */
export function openSession<T extends Pick<Session, "sessionId" | "module" | "snapshot">>(sessions: T[], room: Room, snapshot: string, chosen?: string | null) {
  if (chosen === null) return undefined;
  return sessions.find(s => s.module === room && (chosen ? s.sessionId === chosen : s.snapshot === snapshot));
}

/** The server refuses a field that does not belong to the room. */
export function requestFor(room: Room, { goal, ingredient, sourceId, ...base }: {
  scenarioId: string; goal: string; rules: OwnerRules; ingredient?: string; sourceId?: string;
}): Goal {
  return { ...base, module: room, goal: goal.trim(), ...(room === "doppelganger" && { ingredient }), ...(room === "domino" && { sourceId }) };
}

export const roomLink = (room: Room, runId?: string) => "/ruang/" + room + (runId ? "?run=" + encodeURIComponent(runId) : "");

/** The owner's answer when Chlono offers the report. Sent unchanged it opens the report and never reaches the server. */
export const REPORT_REPLY = "Ya, buka laporannya";

/** Words the owner can send as they are. Only a strategy needs a target, and the report may know one. */
export const opening = (room: Room, report?: Pick<Briefing, "goal">) => (room === "chronos" && report?.goal?.text) || rooms[room].example;

/** The message on its way, the one that failed, or the one whose answer was not saved and lives only here. */
export type Turn = {
  room: Room; question: string;
  /** What `openSession` was told when the owner sent it. */
  talk?: string | null;
  snapshot: string; lost?: string;
};
/** It belongs to one talk. An unsaved answer goes with its figures, but the reason for a failure stays. */
export const turnIn = (turn: Turn | undefined, room: Room, talk: string | null | undefined, snapshot: string) =>
  turn?.room === room && turn.talk === talk && (!turn.lost || turn.snapshot === snapshot) ? turn : undefined;
