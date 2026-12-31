import type { AccountView, Approval, AuditView, Briefing, ExecutionView, LimitedReason, MemoryView, Mode, MonitorView, ScenarioItem, ShopView, StreamEvent, TwinView, UndoImpact, UploadAnswer, UploadItem } from "@/lib/agent/events";
import type { AgentModule, Proposal, ProposedAction } from "@/lib/agent/types";
import type { Worry } from "@/lib/agent/welcome";
import type { CsvName } from "@/lib/data/csv";
import type { Outcome as MonthOutcome } from "@/lib/data/next-month";
import type { UploadFiles, UploadInfo } from "@/lib/data/upload";
import type { AssumptionChange } from "@/lib/domain/assumptions";
import type { OfferIdea } from "@/lib/engine/offer-ideas";
import type { Persona } from "@/lib/engine/personas";
import type { RealityReport } from "@/lib/engine/reality";
import type { OwnerRules } from "@/lib/policy/echo";
import type { ErrorCode } from "@/lib/server/http";
import type { Profile, RunRecord, Session, StoredRun } from "@/lib/server/store";
export type { Profile, Session };

// Everything a page needs to talk to the server. Only types come from server files, so no server code ends up in the browser.

/** `message` is in Indonesian and may be shown as it is. */
export class ChronosError extends Error {
  readonly status: number;
  readonly code: ErrorCode | "tidak_dikenal";
  constructor(status: number, code: ErrorCode | "tidak_dikenal", message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function send(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  return fetch(path, { method, signal, ...(body !== undefined && { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });
}

async function errorFrom(response: Response): Promise<ChronosError> {
  const error = (await response.json().catch(() => null))?.error;
  return new ChronosError(response.status, error?.code ?? "tidak_dikenal", error?.message ?? "Layanan sedang terganggu. Coba lagi sebentar.");
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await send(method, path, body);
  if (!response.ok) throw await errorFrom(response);
  return response.json();
}

const JUDGE = "chronos:judge";
const judgeListeners = new Set<() => void>();

/** The code that lets a judge use the quota kept for judges. It stays in this tab, and goes along with every analysis. */
export const judgeCode = {
  read: () => typeof sessionStorage === "undefined" ? "" : sessionStorage.getItem(JUDGE) ?? "",
  save(code: string) {
    if (code) sessionStorage.setItem(JUDGE, code);
    else sessionStorage.removeItem(JUDGE);
    judgeListeners.forEach(changed => changed());
  },
  watch(changed: () => void) {
    judgeListeners.add(changed);
    return () => { judgeListeners.delete(changed); };
  },
};

/** Calls `onEvent` for every step while the agent works, and ends with the last one. Aborting the signal stops the agent. */
async function stream(path: string, body: object, onEvent: (event: StreamEvent) => void, signal?: AbortSignal): Promise<Done> {
  // The server takes an empty code for a wrong one.
  const code = judgeCode.read();
  const response = await send("POST", path, code ? { ...body, judgeCode: code } : body, signal);
  if (!response.ok) {
    const error = await errorFrom(response);
    // A wrong code would stop every next analysis too.
    if (error.code === "kode_salah") judgeCode.save("");
    throw error;
  }
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  let result: Done | null = null;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    const lines = (rest + part.value).split("\n");
    rest = lines.pop()!;
    for (const line of lines) {
      const event = JSON.parse(line) as StreamEvent;
      if (event.type === "done") result = event;
      onEvent(event);
      if (event.type === "error" && event.code === "sudah_diputuskan") {
        throw new ChronosError(409, event.code, "Usulan ini sudah diputuskan atau sudah diganti.");
      }
    }
  }
  if (!result) throw new ChronosError(500, "tidak_dikenal", "Agen berhenti di tengah jalan. Coba lagi.");
  return result;
}

const run = (runId: string, action = "") => `/api/agent/runs/${encodeURIComponent(runId)}${action}`;
const about = (path: string, scenarioId: string) => `/api/agent/${path}?scenarioId=${encodeURIComponent(scenarioId)}`;

export type Done = Extract<StreamEvent, { type: "done" }>;
export type Goal = {
  goal: string; scenarioId: string; targetProfit?: number; rules?: OwnerRules;
  module?: AgentModule; ingredient?: string; sourceId?: string; changes?: AssumptionChange[];
};
export type DecisionAnswer =
  | { status: "rejected" }
  /** `execution: null` = approved, but the storage did not answer. Offer a button that calls `execute`. */
  | { status: "approved"; action: ProposedAction; contact: { whatsapp: string | null; email: string | null } | null; execution: ExecutionView | null }
  | { status: "perlu_persetujuan_baru"; proposal: Proposal; approval: Approval }
  | { status: "dibatalkan_aturan"; violations: string[]; alternatives?: string[]; contact?: { whatsapp: string | null; email: string | null } | null };
export type RunView = { run: Omit<RunRecord, "owner">; status: StoredRun["status"]; expiresAt: string | null; execution: ExecutionView | null };
type OnEvent = (event: StreamEvent) => void;

export const chronos = {
  sessions: (scenarioId: string) => call<{ sessions: Session[]; profile: Profile }>("GET", about("sessions", scenarioId)),
  saveProfile: (scenarioId: string, profile: Profile) => call<{ profile: Profile }>("POST", "/api/agent/sessions", { scenarioId, profile }),
  lastScenario: () => call<{ scenarioId: string | null }>("GET", "/api/agent/last-scenario"),
  scenarios: () => call<{ scenarios: ScenarioItem[] }>("GET", "/api/agent/scenarios"),
  audit: (scenarioId: string) => call<AuditView>("GET", about("audit", scenarioId)),
  twin: (scenarioId: string) => call<TwinView>("GET", about("twin", scenarioId)),
  /** `worry` is what the owner picked in the welcome. The answer comes back in `hunch`. */
  briefing: (scenarioId: string, worry?: Worry) => call<Briefing>("GET", about("briefing", scenarioId) + (worry ? `&worry=${worry}` : "")),
  shop: (scenarioId: string) => call<ShopView>("GET", about("shop", scenarioId)),
  quota: () => call<{ mode: Mode; reason: LimitedReason | null; remaining: number }>("GET", "/api/agent/quota"),
  reset: (scenarioId: string) => call<{ ok: true }>("POST", "/api/agent/reset", { scenarioId }),

  start: (goal: Goal, onEvent: OnEvent, signal?: AbortSignal) => stream("/api/agent", goal, onEvent, signal),
  ask: (runId: string, message: string, onEvent: OnEvent, signal?: AbortSignal) => stream(run(runId, "/ask"), { message }, onEvent, signal),
  changeAssumptions: (runId: string, changes: AssumptionChange[], onEvent: OnEvent, signal?: AbortSignal) =>
    stream(run(runId, "/revise"), { cause: "asumsi_berubah", changes }, onEvent, signal),
  /** Only after the owner said no to the proposal. */
  askForAnother: (runId: string, onEvent: OnEvent, signal?: AbortSignal) => stream(run(runId, "/revise"), { cause: "usulan_ditolak" }, onEvent, signal),

  read: (runId: string) => call<RunView>("GET", run(runId)),
  decide: (runId: string, { token, proposalHash }: Approval, approve: boolean) => call<DecisionAnswer>("POST", run(runId, "/decision"), { token, proposalHash, approve }),
  changeBudget: (runId: string, maxCost: number) => call<{ runId: string; proposal: Proposal; approval: Approval }>("POST", run(runId, "/budget"), { maxCost }),
  execute: (runId: string) => call<DecisionAnswer>("POST", run(runId, "/execute"), {}),
  finishTask: (runId: string) => call<{ execution: ExecutionView }>("POST", run(runId, "/task-done"), {}),
  contactOpened: (runId: string, channel: "whatsapp" | "email") => call<{ ok: true }>("POST", run(runId, "/contact"), { channel }),
  moveSupplierPrice: (runId: string, percent: number) => call<{ price: number }>("POST", run(runId, "/supplier-price"), { percent }),
  moveSupplierInventory: (runId: string, active: boolean, stock: { availableG: number | null } | { availablePcs: number | null }) =>
    call<{ source: "simulasi"; active: boolean } & typeof stock>("POST", run(runId, "/supplier-price"), { active, ...stock }),
  moveSupplierStock: (runId: string, active: boolean, availableMl: number | null) =>
    call<{ source: "simulasi"; active: boolean; availableMl: number | null }>("POST", run(runId, "/supplier-price"), { active, availableMl }),
  /** Shows what would change. Nothing changes yet. */
  askUndo: (runId: string) => call<{ impact: UndoImpact; approval: { token: string; expiresAt: string } }>("POST", run(runId, "/undo"), {}),
  decideUndo: (runId: string, token: string, approve: boolean) => call<{ execution: ExecutionView }>("POST", run(runId, "/undo"), { token, approve }),

  uploads: () => call<{ uploads: UploadItem[] }>("GET", "/api/agent/uploads"),
  templateUrl: (name: CsvName) => `/api/agent/uploads/templates/${name}`,
  /** Files with mistakes are an answer too: `saved` is false then, and `report` says what to fix. */
  async upload(input: { info: UploadInfo; files: UploadFiles; replaces?: string; dropDuplicates?: boolean }): Promise<UploadAnswer> {
    const response = await send("POST", "/api/agent/uploads", input);
    if (!response.ok && response.status !== 422) throw await errorFrom(response);
    return response.json();
  },
  deleteUpload: (scenarioId: string) => call<{ ok: true }>("DELETE", `/api/agent/uploads/${encodeURIComponent(scenarioId)}`, {}),

  monitor: (scenarioId: string) => call<MonitorView>("GET", about("monitor", scenarioId)),
  nextMonth: (scenarioId: string, outcome: MonthOutcome) => call<{ report: RealityReport }>("POST", "/api/agent/monitor/next-month", { scenarioId, outcome }),
  memory: (scenarioId: string) => call<MemoryView>("GET", about("memory", scenarioId)),
  /** `id` comes from `memory`. */
  forget: (scenarioId: string, id: string) => call<{ ok: true }>("DELETE", "/api/agent/memory", { scenarioId, id }),
  ideas: (scenarioId: string) => call<{ personas: Persona[]; offerIdeas: OfferIdea[] }>("GET", about("ideas", scenarioId)),

  me: () => call<AccountView>("GET", "/api/auth/me"),
  logIn: (email: string, password: string) => call<AccountView>("POST", "/api/auth/login", { email, password }),
  /** `status: "cek_email"` = the owner has to open the link in their inbox first. */
  signUp: (email: string, password: string) => call<AccountView & { status?: "cek_email" }>("POST", "/api/auth/signup", { email, password }),
  logOut: () => call<AccountView>("POST", "/api/auth/logout", {}),
};
