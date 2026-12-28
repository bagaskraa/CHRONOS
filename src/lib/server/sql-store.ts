import { gunzipSync, gzipSync } from "node:zlib";
import type { OutboxJob, Profile, Session } from "./store";
import type { Dataset } from "@/lib/domain/types";
import type { AgentStore, AuditEvent, ApprovalStatus, Decision, Metrics, QuotaResult, RunRecord, UploadInfo } from "@/lib/server/store";
import { approvalCost, MAX_UPLOADS } from "@/lib/server/store";
import { emptyWorld, type World } from "@/lib/server/world";
import type { CachedOffers } from "@/lib/suppliers/web-search";

/** Calls one database function and returns its JSON. */
export type Rpc = (name: string, args: Record<string, unknown>) => Promise<unknown>;

const TIMEOUT_MS = 5_000;

/** Supabase over its REST API, so no extra package is needed. The key is for servers only. */
export function supabaseRpc(url: string, secretKey: string, fetch = globalThis.fetch): Rpc {
  return async (name, args) => {
    const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: secretKey },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Database function ${name} failed with status ${response.status}`);
    return response.json();
  };
}

const pack = (dataset: Dataset) => gzipSync(JSON.stringify(dataset)).toString("base64");
const unpack = (packed: string) => JSON.parse(gunzipSync(Buffer.from(packed, "base64")).toString("utf8")) as Dataset;

/** The functions live in supabase/migrations. */
export function sqlStore(rpc: Rpc): AgentStore {
  return {
    async takeQuota({ day, now, quotas, lease }) {
      return (await rpc("agent_take_quota", {
        p_day: day, p_now: now.toISOString(),
        p_keys: quotas.map((q) => q.key), p_limits: quotas.map((q) => q.limit),
        p_lease_key: lease?.key ?? null, p_lease_id: lease?.id ?? null, p_lease_seconds: lease?.seconds ?? null,
      })) as QuotaResult;
    },
    async releaseLease({ key, id }) {
      await rpc("agent_release_lease", { p_key: key, p_id: id });
    },
    async readQuota(day, keys) {
      return (await rpc("agent_read_quota", { p_day: day, p_keys: keys })) as number[];
    },
    async readAudit(owner, scenarioId) {
      return await rpc("agent_read_audit", { p_owner: owner, p_scenario: scenarioId }) as AuditEvent[];
    },
    async sessions(owner, scenarioId) {
      return await rpc("agent_sessions", { p_owner: owner, p_scenario: scenarioId }) as Session[];
    },
    async profile(owner, scenarioId) {
      return await rpc("agent_profile_get", { p_owner: owner, p_scenario: scenarioId }) as Profile;
    },
    async saveProfile(owner, scenarioId, patch) {
      return await rpc("agent_profile_save", { p_owner: owner, p_scenario: scenarioId, p_patch: patch }) as Profile;
    },
    async lastScenario(owner) {
      return await rpc("agent_last_scenario", { p_owner: owner }) as string | null;
    },
    async revisionFailed(owner, id) {
      await rpc("agent_revision_failed", { p_owner: owner, p_id: id });
    },
    async replaceRun(oldId, next, approval) {
      return await rpc("agent_replace_run", {
        p_old_id: oldId, p_owner: next.owner, p_data: next,
        p_cost: approvalCost(next), p_month_limit: next.rules.maxSpendPerMonth,
        p_token_hash: approval.tokenHash, p_expires_at: approval.expiresAt.toISOString(),
      }) as boolean;
    },
    async saveRun(record, approval) {
      await rpc("agent_save_run", {
        p_id: record.id, p_owner: record.owner, p_now: record.createdAt, p_data: record,
        p_cost: approvalCost(record), p_month_limit: record.rules.maxSpendPerMonth,
        p_token_hash: approval?.tokenHash ?? null, p_expires_at: approval?.expiresAt.toISOString() ?? null,
      });
    },
    async getRun(id, owner) {
      const row = (await rpc("agent_get_run", { p_id: id, p_owner: owner })) as
        | { data: RunRecord; status: ApprovalStatus | null; expires_at: string | null }
        | null;
      return row && { record: row.data, status: row.status, expiresAt: row.expires_at };
    },
    async decide({ id, owner, tokenHash, now, approve }) {
      return (await rpc("agent_decide", {
        p_id: id, p_owner: owner, p_token_hash: tokenHash, p_now: now.toISOString(), p_approve: approve,
      })) as Decision;
    },
    async supersede(id, owner) {
      return (await rpc("agent_supersede", { p_id: id, p_owner: owner })) as boolean;
    },
    async reopen(record, approval) {
      return (await rpc("agent_reopen", {
        p_id: record.id, p_owner: record.owner, p_data: record, p_cost: approvalCost(record),
        p_token_hash: approval?.tokenHash ?? null, p_expires_at: approval?.expiresAt.toISOString() ?? null,
      })) as boolean;
    },
    async markReverted(id, owner) {
      await rpc("agent_mark_reverted", { p_id: id, p_owner: owner });
    },
    async resetScenario(owner, scenarioId, version, now) {
      return await rpc("agent_reset_scenario", {
        p_owner: owner, p_scenario: scenarioId, p_version: version, p_now: now.toISOString(), p_data: emptyWorld(),
      }) as "ok" | "busy" | "conflict";
    },
    async commitUndo(record, version, world, tokenHash, now) {
      return await rpc("agent_commit_undo", {
        p_owner: record.owner, p_scenario: record.scenarioId, p_id: record.id, p_version: version,
        p_data: world, p_token_hash: tokenHash, p_now: now.toISOString(),
      }) as "ok" | "busy" | "conflict";
    },
    async readWorld(owner, scenarioId) {
      return (await rpc("agent_world_get", { p_owner: owner, p_scenario: scenarioId })) as { version: number; world: World } | null;
    },
    async writeWorld({ owner, scenarioId, version, world, now }) {
      return (await rpc("agent_world_put", {
        p_owner: owner, p_scenario: scenarioId, p_version: version, p_data: world, p_now: now.toISOString(),
      })) as boolean;
    },
    async monthSpend(owner, scenarioId, now) {
      return Number(await rpc("agent_month_spend", { p_owner: owner, p_scenario: scenarioId, p_now: now.toISOString() }));
    },
    async clearRuns(owner, scenarioId) {
      await rpc("agent_clear_runs", { p_owner: owner, p_scenario: scenarioId });
    },
    async commitOrder({ record, version, world, key, email }) {
      return await rpc("agent_commit_order", { p_record: record, p_version: version, p_world: world, p_key: key, p_email: email }) as "created" | "existing" | "conflict";
    },
    async readJob(owner, runId) {
      return await rpc("agent_read_job", { p_owner: owner, p_run: runId }) as OutboxJob | null;
    },
    async claimJobs(now, limit, holder, runId) {
      return await rpc("agent_claim_jobs", { p_now: now.toISOString(), p_limit: limit, p_holder: holder, p_run: runId ?? null }) as OutboxJob[];
    },
    async finishJob({ job, version, world, holder }) {
      return await rpc("agent_finish_job", { p_job: job, p_version: version, p_world: world, p_holder: holder }) as boolean;
    },
    async addMetrics(day, values) {
      await rpc("agent_add_metrics", { p_day: day, p_values: values });
    },
    async readMetrics(day) {
      return (await rpc("agent_read_metrics", { p_day: day })) as Metrics;
    },
    async putUpload(owner, id, { info, dataset }) {
      return (await rpc("agent_upload_put", { p_owner: owner, p_id: id, p_data: { info, dataset: pack(dataset) }, p_max: MAX_UPLOADS, p_now: info.savedAt })) as boolean;
    },
    async getUpload(owner, id) {
      const row = (await rpc("agent_upload_get", { p_owner: owner, p_id: id })) as { info: UploadInfo; dataset: string } | null;
      return row && { info: row.info, dataset: unpack(row.dataset) };
    },
    async listUploads(owner) {
      return (await rpc("agent_upload_list", { p_owner: owner })) as { id: string; info: UploadInfo }[];
    },
    async deleteUpload(owner, id) {
      await rpc("agent_upload_delete", { p_owner: owner, p_id: id });
    },
    offerCache: {
      get: async (key) => (await rpc("agent_cache_get", { p_key: key })) as CachedOffers | null,
      put: async (key, value) => {
        await rpc("agent_cache_put", { p_key: key, p_data: value, p_now: value.savedAt });
      },
    },
  };
}
