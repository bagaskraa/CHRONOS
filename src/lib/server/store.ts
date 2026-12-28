import type { Mode } from "@/lib/agent/events";
import type { AgentModule, Exchange, ProposedAction, Revision, RunResult } from "@/lib/agent/types";
import type { Worry } from "@/lib/agent/welcome";
import type { AssumptionChange } from "@/lib/domain/assumptions";
import type { Assumptions, Dataset, Period } from "@/lib/domain/types";
import type { RunningLever } from "@/lib/engine/reality";
import type { OwnerRules } from "@/lib/policy/echo";
import type { World } from "@/lib/server/world";
import type { OfferCache } from "@/lib/suppliers/web-search";

/** One tool call as the owner may see it. Text the model wrote is left out unless it passed the guard. */
export type StepLog = { tool: string; input: unknown; output: unknown; ok: boolean; ms: number; at: string; snapshotId: string };

export type AuditEvent = {
  id: string; owner: string; scenario: string; generation: number; actor: string;
  run_id: string | null; occurred_at: string; kind: string; snapshot_id: string | null;
  version: number; parameters: Record<string, unknown>; outcome: string;
};

export type Profile = { started?: boolean; worry?: Worry; rules?: OwnerRules };

export type Session = {
  id: string;
  sessionId: string;
  module: AgentModule;
  title: string;
  at: string;
  snapshot: string;
  sourceId?: string;
  status: ApprovalStatus | null;
  tested: boolean;
  proposalId: string | null;
  expiresAt: string | null;
};

export type RunRecord = {
  /** Legacy runs remain readable without assigning a room to them. */
  sessionId?: string;
  module?: AgentModule;
  ingredient?: string;
  sourceId?: string;
  changes?: AssumptionChange[];
  /** Original data before the owner's assumption overrides. */
  dataSnapshotId?: string;
  generation?: number;
  worldVersion?: number;
  id: string;
  /** Whose run it is. Nobody else can read it or decide on it. */
  owner: string;
  createdAt: string;
  scenarioId: string;
  snapshotId: string;
  goal: string;
  targetProfit: number | null;
  assumptions: Assumptions;
  rules: OwnerRules;
  mode: Mode;
  /** The run this one replaces. */
  revisedFrom: { id: string; cause: Revision["cause"] | "batas_biaya_diubah" } | null;
  /** Set when the owner wrote after a result. `proposalId` = the run whose proposal the talk is about. */
  followUp: { id: string; question: string; history: Exchange[]; proposalId: string | null } | null;
  result: RunResult;
  steps: StepLog[];
  /** The backend compares this before it carries out the action. */
  proposalHash: string | null;
};

export type ApprovalStatus = "pending_approval" | "approved" | "rejected" | "superseded" | "reverted";
export type StoredRun = { record: RunRecord; status: ApprovalStatus | null; expiresAt: string | null };
export type Decision = "approved" | "rejected" | "not_found" | "wrong_token" | "already_decided" | "expired" | "over_budget";

export type Quota = { key: string; limit: number };
export type Lease = { key: string; id: string; seconds: number };
export type QuotaResult = { ok: true; used: number[] } | { ok: false; reason: "busy" } | { ok: false; reason: "limit"; key: string };

export type Metrics = Record<string, number>;

export type OutboxJob = {
  expired?: boolean;
  owner: string; scenario: string; run_id: string; idempotency_key: string; generation: number;
  payload: import("./email").Email; status: "queued" | "sending" | "sent" | "held" | "unknown" | "cancelled";
  attempts: number; created_at: string; next_attempt_at: string; holder: string | null; lease_until: string | null;
  message_id: string | null; last_error: string | null; updated_at: string;
};

/** A business the owner uploaded. `measured` = strategies whose effect is already in these numbers. */
export type UploadInfo = { name: string; businessType: string; current: Period; measured: RunningLever[]; savedAt: string };
export type Upload = { info: UploadInfo; dataset: Dataset };
export const MAX_UPLOADS = 5;

/** Every method is one atomic operation, so several servers can share a store. */
export interface AgentStore {
  /** Takes one from every quota, or from none. */
  takeQuota(input: { day: string; now: Date; quotas: Quota[]; lease: Lease | null }): Promise<QuotaResult>;
  releaseLease(lease: Lease): Promise<void>;
  readQuota(day: string, keys: string[]): Promise<number[]>;
  readAudit(owner: string, scenarioId: string): Promise<AuditEvent[]>;
  sessions(owner: string, scenarioId: string): Promise<Session[]>;
  profile(owner: string, scenarioId: string): Promise<Profile>;
  saveProfile(owner: string, scenarioId: string, patch: Profile): Promise<Profile>;
  lastScenario(owner: string): Promise<string | null>;
  revisionFailed(owner: string, id: string): Promise<void>;
  replaceRun(oldId: string, next: RunRecord, approval: { tokenHash: string; expiresAt: Date }): Promise<boolean>;
  saveRun(record: RunRecord, approval: { tokenHash: string; expiresAt: Date } | null): Promise<void>;
  getRun(id: string, owner: string): Promise<StoredRun | null>;
  decide(input: { id: string; owner: string; tokenHash: string; now: Date; approve: boolean }): Promise<Decision>;
  /** false = already approved, so it cannot be replaced any more. */
  supersede(id: string, owner: string): Promise<boolean>;
  /** The price moved, so an approved run waits again, or is dropped when `approval` is null. false = it was not approved. */
  reopen(record: RunRecord, approval: { tokenHash: string; expiresAt: Date } | null): Promise<boolean>;
  /** An undone action no longer counts towards the monthly budget. */
  markReverted(id: string, owner: string): Promise<void>;
  /** Version 0 means that nothing is stored yet. */
  resetScenario(owner: string, scenarioId: string, version: number, now: Date): Promise<"ok" | "busy" | "conflict">;
  commitUndo(record: RunRecord, version: number, world: World, tokenHash: string, now: Date): Promise<"ok" | "busy" | "conflict">;
  readWorld(owner: string, scenarioId: string): Promise<{ version: number; world: World } | null>;
  /** Saves only when nobody else saved since `version`. */
  writeWorld(input: { owner: string; scenarioId: string; version: number; world: World; now: Date }): Promise<boolean>;
  monthSpend(owner: string, scenarioId: string, now: Date): Promise<number>;
  /** Forgets every run and approval in one example business. Used quotas stay used. */
  clearRuns(owner: string, scenarioId: string): Promise<void>;
  commitOrder(input: { record: RunRecord; version: number; world: World; key: string; email: OutboxJob["payload"] }): Promise<"created" | "existing" | "conflict">;
  readJob(owner: string, runId: string): Promise<OutboxJob | null>;
  claimJobs(now: Date, limit: number, holder: string, runId?: string): Promise<OutboxJob[]>;
  finishJob(input: { job: OutboxJob; version: number; world: World; holder: string | null }): Promise<boolean>;
  addMetrics(day: string, values: Metrics): Promise<void>;
  readMetrics(day: string): Promise<Metrics>;
  /** false = the owner already has `MAX_UPLOADS` others. A known id gets new data. */
  putUpload(owner: string, id: string, upload: Upload): Promise<boolean>;
  getUpload(owner: string, id: string): Promise<Upload | null>;
  listUploads(owner: string): Promise<{ id: string; info: UploadInfo }[]>;
  deleteUpload(owner: string, id: string): Promise<void>;
  offerCache: OfferCache;
}

/** What approving a proposal costs. Only samples cost money. */
export function costOf(action: ProposedAction): number {
  return action.type === "pesan_sampel" ? action.maxCost : 0;
}

export function approvalCost(record: RunRecord): number {
  return record.result.status === "usulan_siap" ? costOf(record.result.proposal.action) : 0;
}
