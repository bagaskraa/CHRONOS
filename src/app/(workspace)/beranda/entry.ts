import type { AccountView, AuditView } from "@/lib/agent/events";
import type { Room } from "../ruang/session";

export function entryMode(account: Pick<AccountView, "canLogIn" | "loggedIn">) {
  return account.loggedIn ? "account" : account.canLogIn ? "login" : "demo";
}

/** `activity` counts saved sessions and recorded actions. Runs from before the rooms only left the latter. */
export function shouldWelcome(state: { sample: boolean; canWrite: boolean; started?: boolean; activity: number }) {
  return state.sample && state.canWrite && !state.started && !state.activity;
}

export function resumeLink(run: { module: Room; id: string }) {
  return "/ruang/" + run.module + "?run=" + encodeURIComponent(run.id);
}

// A decision made in another tab invalidates even a locally unexpired token.
export function pendingReviews<T extends {id: string}>(waiting: T[], events: Pick<AuditView["events"][number], "runId" | "kind">[]) {
  // The audit log is newest first. A changed price can reopen an approved ID.
  const resolved = new Map<string, boolean>();
  for (const {kind,runId} of events) {
    if (!runId || resolved.has(runId)) continue;
    if (kind === "pending_approval") resolved.set(runId, false);
    else if (["approved", "rejected", "reverted", "superseded"].includes(kind)) resolved.set(runId, true);
  }
  const seen = new Set<string>();
  return waiting.filter(item => {
    if (resolved.get(item.id) || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

type Identity = Pick<AccountView,"loggedIn"|"email"|"role">;
export function sameAccount(a:Identity, b:Identity) {
  return a.loggedIn === b.loggedIn && a.email === b.email && a.role === b.role;
}
