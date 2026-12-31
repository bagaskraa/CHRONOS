import type { RunResult, TaskName, TestedBranch } from "@/lib/agent/types";
import type { dataCard, uploadCard } from "@/lib/data/data-card";
import type { UploadReport } from "@/lib/data/upload";
import type { Assumptions, Period } from "@/lib/domain/types";
import type { RealityReport, RunningLever } from "@/lib/engine/reality";
import type { Cause } from "@/lib/engine/investigate-margin";
import type { PeriodResult } from "@/lib/engine/period-result";
import type { OwnerRules } from "@/lib/policy/echo";
import type { CatalogChange, CatalogOffers, CatalogVersion, Execution, ExecutionStatus, EmailResult, HistoryEvent, Order, OrderStatus, Task, TaskStatus } from "@/lib/server/world";

/** `ai` = the agent. `terbatas` = fixed rules without AI, and the screen has to say so. */
export type Mode = "ai" | "terbatas";

export type LimitedReason =
  | "dimatikan"
  | "belum_diatur"
  | "penghitung_belum_siap"
  | "penghitung_tidak_tersedia"
  | "jatah_habis"
  | "jatah_demo_habis"
  | "ai_gagal";

/** Send these back with the decision. The token works once. */
export type Approval = { token: string; proposalHash: string; expiresAt: string };

/** What the browser receives: one JSON object per line. */
export type StreamEvent =
  | { type: "run"; runId: string; mode: Mode; reason: LimitedReason | null; remaining: number | null; snapshotId: string }
  /** The AI gave up halfway. The steps so far no longer count, and new ones follow. */
  | { type: "mode"; mode: "terbatas"; reason: LimitedReason }
  | { type: "plan"; steps: string[]; reason: string }
  | { type: "tool_started"; tool: string }
  | { type: "tool_finished"; tool: string; input: unknown; result: unknown; ms: number }
  | { type: "tool_failed"; tool: string; violations: string[]; ms: number }
  | { type: "recalculated"; tested: TestedBranch[] }
  /** `saved: false` means the run cannot be approved or revised. */
  | { type: "done"; runId: string; mode: Mode; result: RunResult; approval: Approval | null; saved: boolean }
  | { type: "error"; code: "kesalahan_server" | "sudah_diputuskan" };

/** What became of an approved action. */
export type ExecutionView = {
  /** `failed` and `unknown` can be tried again with `/execute`, unless there is a `problem`. */
  status: ExecutionStatus;
  problem: Execution["problem"];
  order: (Omit<Order, "runId" | "cancelledAt"> & { status: OrderStatus }) | null;
  task: (Pick<Task, "task" | "ingredient" | "dueAt"> & { status: TaskStatus }) | null;
  email: EmailResult | null;
  catalogVersion: number | null;
};

/** What taking an action back would change. Sales that already happened always stay. */
export type UndoImpact =
  | { type: "katalog"; change: CatalogChange; version: number; activeAfter: CatalogChange[] }
  | { type: "tugas"; task: TaskName }
  /** `emailStays` = an email went out, and nothing can call it back. */
  | { type: "pesanan"; number: string; cost: number; emailStays: boolean };

/** The demo shop: its menu, what is switched on, and everything that happened. */
export type ShopView = {
  version: number;
  active: CatalogChange[];
  /** Name, products, and price of each package or promo that is on. */
  offers: CatalogOffers;
  products: { name: string; price: number }[];
  versions: CatalogVersion[];
  orders: (Order & { status: OrderStatus })[];
  tasks: (Task & { status: TaskStatus })[];
  history: HistoryEvent[];
};

/** One business to choose from. The last three are only known for the examples. */
export type ScenarioItem = { id: string; name: string; businessType: string; owner: string | null; location: string | null; targetProfit: number | null };

/** Costs that nobody recorded are missing from `profit`, so with `dataGaps` the real profit is lower. */
export type PeriodView = Omit<PeriodResult, "dataGaps"> & {
  /** null = ingredients cost as much as the sales bring in. */
  breakEvenRevenue: number | null;
  dataGaps: { code: string; message: string }[];
};

/** The first screen: how the business does now, before any agent has run. */
export type TwinView = {
  scenario: ScenarioItem;
  snapshotId: string;
  current: PeriodView;
  /** null = the business was not open yet. */
  previous: PeriodView | null;
  /** Per portion. Products with missing data are left out. */
  products: { product: string; price: number; cost: number; margin: number }[];
  /** Used for a run unless the owner sends other rules. */
  defaultRules: OwnerRules;
  /** What the simulation believes each strategy does in a month. The owner may change these after a run. */
  assumptions: Assumptions;
  dataCard: ReturnType<typeof dataCard> | ReturnType<typeof uploadCard>;
};

/** What the agent keeps between runs. Send `id` to forget one part. */
export type MemoryView = {
  items: { id: string; kind: "penolakan" | "larangan"; message: string; since: string | null }[];
};

/** What the agent reports by itself when the page opens. `headline` and every `message` are ready to show. */
export type Briefing = {
  scenarioId: string;
  snapshotId: string;
  period: Period;
  status: "laba_turun" | "rugi" | "hasil_di_bawah" | "menunggu_hasil" | "data_kurang" | "aman";
  headline: string;
  profit: number;
  /** null = the business was not open yet. */
  previousProfit: number | null;
  /** Up to three likely causes of a drop, the biggest first. */
  causes: (Cause & { message: string })[];
  /** How the owner's own hunch holds up against the data. null = no hunch was sent. */
  hunch: string | null;
  /** Start a run with this when the owner clicks. null = nothing to suggest. Without `targetProfit` the agent asks for it. */
  goal: { text: string; targetProfit: number | null } | null;
  dataGaps: { code: string; message: string }[];
};

/** `saved: false` comes with status 422, and `report.problems` says what to fix. */
export type UploadAnswer = {
  saved: boolean;
  scenarioId: string | null;
  snapshotId: string | null;
  report: UploadReport;
  /** Only when a later month replaced an earlier one. */
  reality: RealityReport | null;
};
export type UploadItem = { id: string; name: string; businessType: string; current: Period; savedAt: string };

/** Reality Monitor. The newest report comes first. */
export type MonitorView = {
  current: Period;
  reports: RealityReport[];
  /** Approved, but the numbers of a whole month with it are not in yet. */
  waiting: RunningLever[];
  /** Send `runId` to `/undo` to take the change back. */
  undoable: { change: CatalogChange; runId: string }[];
  canSkipMonth: boolean;
};

/** Who is using the page. Everybody can start without an account. */
export type AccountView = { loggedIn: boolean; email: string | null; role: "owner" | "viewer"; canLogIn: boolean };

/** Owner-facing history. Internal identifiers and decision inputs stay on the server. */
export type AuditView = {
  events: {
    id: string; kind: string; actor: string; outcome: string; runId: string | null;
    occurredAt: string; snapshotId: string | null; version: number;
  }[];
};
