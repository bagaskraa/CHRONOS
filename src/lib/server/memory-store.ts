import { jakartaDay } from "@/lib/server/clock";
import type { OutboxJob, Profile, Session } from "./store";
import { approvalCost, MAX_UPLOADS, type AgentStore, type AuditEvent, type ApprovalStatus, type Lease, type Metrics, type RunRecord, type Upload } from "@/lib/server/store";
import { emptyWorld, executionOf, type World } from "@/lib/server/world";
import type { CachedOffers } from "@/lib/suppliers/web-search";

type Row = { record: RunRecord; status: ApprovalStatus | null; tokenHash: string | null; expiresAt: Date | null; decidedAt: Date | null };

/** Without a database, old runs have to go before the memory fills up. */
const MAX_RUNS = 500;
const MAX_STORED_UPLOADS = 50;

/** For development and tests. It forgets everything on restart and is not shared between servers. */
export function memoryStore(): AgentStore {
  const used = new Map<string, number>();
  const leases = new Map<string, Lease & { expiresAt: number }>();
  const runs = new Map<string, Row>();
  const profiles = new Map<string, { owner: string; scenarioId: string; profile: Profile }>();
  const jobs = new Map<string, OutboxJob>();
  function cancelOutbox(owner: string, scenarioId: string, apply: boolean, runId?: string) {
    const matching = [...jobs.values()].filter(j => j.owner === owner && j.scenario === scenarioId && (!runId || j.run_id === runId));
    if (matching.some(j => j.status === "sending" || j.status === "unknown")) return false;
    if (apply) for (const j of matching) if (j.status !== "sent") j.status = "cancelled";
    return true;
  }
  const metrics = new Map<string, Metrics>();
  const worlds = new Map<string, { version: number; world: World }>();
  const offers = new Map<string, CachedOffers>();
  const uploads = new Map<string, { owner: string; id: string; upload: Upload }>();

  const audit: AuditEvent[] = [];
  function appendAudit(owner: string, scenario: string, generation: number, kind: string, outcome: string, record?: RunRecord) {
    const action = record?.result.status === "usulan_siap" ? record.result.proposal.action : null;
    audit.push({
      id: crypto.randomUUID(), occurred_at: new Date().toISOString(), owner, scenario, generation, kind, outcome,
      actor: ["approved", "rejected", "reset", "reverted"].includes(kind) ? "owner" : "system",
      run_id: record?.id ?? null, snapshot_id: record?.snapshotId ?? null, version: record?.worldVersion ?? 0,
      parameters: record ? structuredClone({
        rules: record.rules, assumptions: record.assumptions, targetProfit: record.targetProfit,
        action: action?.type, cost: approvalCost(record), schemaVersion: 1,
        ...(action?.type === "pesan_sampel" ? {
          supplierId: action.supplierId, quantity: action.quantity, unit: action.unit,
          quotedCost: action.cost, shippingKnown: action.shippingKnown,
        } : {}),
        ...(action?.type === "aktifkan_promo" ? { promo: action.promo } : {}),
        ...(action?.type === "jadwalkan_tugas" ? { task: action.task, days: action.days } : {}),
      }) : {},
    });
  }
  const logRun = (record: RunRecord, kind: string) =>
    appendAudit(record.owner, record.scenarioId, record.generation ?? 0, kind, kind, record);

  const find = (id: string, owner: string) => {
    const row = runs.get(id);
    return row?.record.owner === owner ? row : undefined;
  };
  const spend = (owner: string, scenarioId: string, now: Date) =>
    [...runs.values()]
      .filter((r) => r.record.owner === owner && r.record.scenarioId === scenarioId && r.status === "approved" && jakartaDay(r.decidedAt!).slice(0, 7) === jakartaDay(now).slice(0, 7))
      .reduce((sum, r) => sum + approvalCost(r.record), 0);

  return {
    async takeQuota({ day, now, quotas, lease }) {
      for (const [key, held] of leases) if (held.expiresAt <= now.getTime()) leases.delete(key);
      if (lease && leases.has(lease.key)) return { ok: false, reason: "busy" };
      const full = quotas.find((q) => (used.get(`${day} ${q.key}`) ?? 0) >= q.limit);
      if (full) return { ok: false, reason: "limit", key: full.key };
      const counts = quotas.map(({ key }) => {
        const count = (used.get(`${day} ${key}`) ?? 0) + 1;
        used.set(`${day} ${key}`, count);
        return count;
      });
      if (lease) leases.set(lease.key, { ...lease, expiresAt: now.getTime() + lease.seconds * 1000 });
      return { ok: true, used: counts };
    },
    async releaseLease({ key, id }) {
      if (leases.get(key)?.id === id) leases.delete(key);
    },
    async readQuota(day, keys) {
      return keys.map((key) => used.get(`${day} ${key}`) ?? 0);
    },
    async readAudit(owner, scenario) {
      const generation = worlds.get(`${owner} ${scenario}`)?.world.generation ?? 0;
      return structuredClone(audit.filter((a) => a.owner === owner && a.scenario === scenario && a.generation === generation).slice(-100).reverse());
    },
    async sessions(owner, scenarioId) {
      const latest = new Map<string, Session>();
      for (const { record, status, expiresAt } of runs.values()) {
        const { sessionId, module, id, sourceId, goal, createdAt, followUp } = record;
        if (!module || !sessionId || record.owner !== owner || record.scenarioId !== scenarioId) continue;
        if ((latest.get(sessionId)?.at ?? "") > createdAt) continue;
        const prior = followUp?.proposalId ? find(followUp.proposalId, owner) : undefined;
        latest.delete(sessionId);
        latest.set(sessionId, {
          id, sessionId, module, title: goal, at: createdAt, snapshot: record.dataSnapshotId ?? record.snapshotId,
          proposalId: status ? id : prior?.record.id ?? null,
          expiresAt: (expiresAt ?? prior?.expiresAt)?.toISOString() ?? null,
          ...(sourceId && { sourceId }), status: status ?? prior?.status ?? null, tested: record.result.tested.length > 0,
        });
      }
      return [...latest.values()].reverse().sort((a, b) => b.at.localeCompare(a.at));
    },
    async profile(owner, scenarioId) {
      return structuredClone(profiles.get(`${owner} ${scenarioId}`)?.profile ?? {});
    },
    async saveProfile(owner, scenarioId, patch) {
      const key = `${owner} ${scenarioId}`;
      const profile = { ...profiles.get(key)?.profile, ...structuredClone(patch) };
      profiles.delete(key);
      profiles.set(key, { owner, scenarioId, profile });
      if (profiles.size > MAX_RUNS) profiles.delete(profiles.keys().next().value!);
      return structuredClone(profile);
    },
    async lastScenario(owner) {
      return [...profiles.values()].findLast((p) => p.owner === owner)?.scenarioId ?? null;
    },
    async revisionFailed(owner, id) {
      const row = find(id, owner);
      if (row) logRun(row.record, "revision_failed");
    },
    async replaceRun(oldId, next, approval) {
      const old = find(oldId, next.owner);
      const current = worlds.get(`${next.owner} ${next.scenarioId}`);
      if (old?.status !== "pending_approval" || old.record.scenarioId !== next.scenarioId ||
          old.record.snapshotId !== next.snapshotId || (old.record.generation ?? 0) !== (next.generation ?? 0) ||
          (next.generation ?? 0) !== (current?.world.generation ?? 0) ||
          (next.worldVersion ?? 0) !== (current?.version ?? 0) ||
          old.expiresAt! <= new Date(next.createdAt)) return false;
      if (runs.has(next.id)) throw new Error("Duplicate run");
      const record = structuredClone(next);
      if (current && oldId in current.world.quotes) {
        current.world.quotes[next.id] = current.world.quotes[oldId];
        record.worldVersion = ++current.version;
      }
      logRun(old.record, "superseded");
      logRun(record, "pending_approval");
      old.status = "superseded";
      runs.set(next.id, { record, ...approval, status: "pending_approval", decidedAt: null });
      if (runs.size > MAX_RUNS) runs.delete(runs.keys().next().value!);
      return true;
    },
    async saveRun(record, approval) {
      const current = worlds.get(`${record.owner} ${record.scenarioId}`);
      if ((record.generation ?? 0) !== (current?.world.generation ?? 0)) throw new Error("Stale demo generation");
      if (runs.has(record.id)) throw new Error("Duplicate run");
      if (approval) logRun(record, "pending_approval");
      runs.set(record.id, {
        record: structuredClone(record),
        status: approval ? "pending_approval" : null,
        tokenHash: approval?.tokenHash ?? null,
        expiresAt: approval?.expiresAt ?? null,
        decidedAt: null,
      });
      if (runs.size > MAX_RUNS) runs.delete(runs.keys().next().value!);
    },
    async getRun(id, owner) {
      const row = find(id, owner);
      return row ? { record: structuredClone(row.record), status: row.status, expiresAt: row.expiresAt?.toISOString() ?? null } : null;
    },
    async decide({ id, owner, tokenHash, now, approve }) {
      const row = find(id, owner);
      if (!row?.status) return "not_found";
      if (row.tokenHash !== tokenHash) return "wrong_token";
      if (row.status !== "pending_approval") return "already_decided";
      if (row.expiresAt! <= now) return "expired";
      const cost = approvalCost(row.record);
      if (approve && cost > 0 && spend(owner, row.record.scenarioId, now) + cost > row.record.rules.maxSpendPerMonth) return "over_budget";
      row.status = approve ? "approved" : "rejected";
      logRun(row.record, row.status);
      row.decidedAt = now;
      return row.status;
    },
    async supersede(id, owner) {
      const row = find(id, owner);
      if (row?.status === "approved" || row?.status === "reverted") return false;
      if (row?.status === "pending_approval") {
        row.status = "superseded";
        logRun(row.record, row.status);
      }
      return true;
    },
    async reopen(record, approval) {
      const row = find(record.id, record.owner);
      if (row?.status !== "approved") return false;
      logRun(record, approval ? "pending_approval" : "superseded");
      Object.assign(row, {
        record: structuredClone(record), status: approval ? "pending_approval" : "superseded", decidedAt: null,
        tokenHash: approval?.tokenHash ?? null, expiresAt: approval?.expiresAt ?? row.expiresAt,
      });
      return true;
    },
    async markReverted(id, owner) {
      const row = find(id, owner);
      if (row?.status === "approved") row.status = "reverted";
    },
    async resetScenario(owner, scenarioId, version, now) {
      const key = `${owner} ${scenarioId}`;
      const previous = worlds.get(key);
      if ((previous?.version ?? 0) !== version) return "conflict";
      if (previous?.world.executions.some(e => e.heldUntil && Date.parse(e.heldUntil) > now.getTime()) ||
          !cancelOutbox(owner, scenarioId, false)) return "busy";
      const generation = previous?.world.generation ?? 0;
      appendAudit(owner, scenarioId, generation, "reset", "ok");
      profiles.delete(key);
      cancelOutbox(owner, scenarioId, true);
      for (const [id, { record }] of runs) if (record.owner === owner && record.scenarioId === scenarioId) runs.delete(id);
      worlds.set(key, { version: version + 1, world: { ...emptyWorld(), generation: generation + 1 } });
      return "ok";
    },
    async commitUndo(record, version, world, tokenHash, now) {
      const { owner, scenarioId, id } = record;
      const key = `${owner} ${scenarioId}`;
      const saved = worlds.get(key);
      const run = find(id, owner);
      if (!saved || saved.version !== version || run?.status !== "approved" || run.record.scenarioId !== scenarioId ||
          (run.record.generation ?? 0) !== (world.generation ?? 0) ||
          (saved.world.generation ?? 0) !== (world.generation ?? 0)) return "conflict";
      const waiting = executionOf(saved.world, id)?.undo;
      if (!waiting || waiting.tokenHash !== tokenHash || Date.parse(waiting.expiresAt) <= now.getTime() ||
          executionOf(world, id)?.status !== "reverted") return "conflict";
      if (!cancelOutbox(owner, scenarioId, false, id)) return "busy";
      const copy = structuredClone(world);
      appendAudit(owner, scenarioId, world.generation ?? 0, "reverted", "reverted", run.record);
      cancelOutbox(owner, scenarioId, true, id);
      worlds.set(key, { version: version + 1, world: copy });
      run.status = "reverted";
      return "ok";
    },
    async readWorld(owner, scenarioId) {
      return structuredClone(worlds.get(`${owner} ${scenarioId}`) ?? null);
    },
    async writeWorld({ owner, scenarioId, version, world }) {
      const key = `${owner} ${scenarioId}`;
      if ((worlds.get(key)?.version ?? 0) !== version ||
          (worlds.get(key)?.world.generation ?? 0) !== (world.generation ?? 0)) return false;
      worlds.set(key, { version: version + 1, world: structuredClone(world) });
      if (worlds.size > MAX_RUNS) worlds.delete(worlds.keys().next().value!);
      return true;
    },
    async monthSpend(owner, scenarioId, now) {
      return spend(owner, scenarioId, now);
    },
    async clearRuns(owner, scenarioId) {
      for (const [id, { record }] of runs) if (record.owner === owner && record.scenarioId === scenarioId) runs.delete(id);
    },
    async commitOrder({ record, version, world, key, email }) {
      const { owner, scenarioId, id } = record;
      const row = find(id, owner);
      if (row?.status !== "approved" || row.record.scenarioId !== scenarioId || !record.proposalHash ||
          (row.record.generation ?? 0) !== (record.generation ?? 0) ||
          row.record.proposalHash !== record.proposalHash) return "conflict";
      if (jobs.has(id)) return jobs.get(id)!.idempotency_key === key ? "existing" : "conflict";
      const shop = owner + " " + scenarioId;
      const current = worlds.get(shop);
      const generation = record.generation ?? 0;
      const order = world.orders.find(o => o.runId === id);
      if (!order || current?.version !== version || (current.world.generation ?? 0) !== generation ||
          (world.generation ?? 0) !== generation || [...jobs.values()].some(j => j.owner === owner && j.idempotency_key === key)) return "conflict";
      const payload = structuredClone(email);
      const next = structuredClone(world);
      appendAudit(owner, scenarioId, generation, "order", "created", { ...record, worldVersion: version + 1 });
      worlds.set(shop, { version: version + 1, world: next });
      jobs.set(id, { owner, scenario: scenarioId, run_id: id, generation, payload, idempotency_key: key,
        status: "queued", attempts: 0, holder: null, lease_until: null, message_id: null, last_error: null,
        created_at: order.createdAt, updated_at: order.createdAt, next_attempt_at: order.createdAt });
      return "created";
    },
    async readJob(owner, runId) {
      const job = jobs.get(runId);
      return job?.owner === owner ? structuredClone(job) : null;
    },
    async claimJobs(now, limit, holder, runId) {
      const claimed: OutboxJob[] = [];
      for (const job of jobs.values()) {
        if (claimed.length >= limit) break;
        if (runId && job.run_id !== runId) continue;
        const expired = (job.status === "sending" && Date.parse(job.lease_until!) <= now.getTime()) ||
          (job.status === "unknown" && Date.parse(job.updated_at) + 15 * 60_000 <= now.getTime());
        if (!expired && (job.status !== "queued" || Date.parse(job.next_attempt_at) > now.getTime())) continue;
        if (!expired) job.attempts++;
        Object.assign(job, { status: "sending", holder, lease_until: new Date(+now + 60_000).toISOString() });
        claimed.push({ ...structuredClone(job), expired });
      }
      return claimed;
    },
    async finishJob({ job, version, world, holder }) {
      const current = jobs.get(job.run_id);
      const shop = job.owner + " " + job.scenario;
      if (!current || current.owner !== job.owner || current.scenario !== job.scenario || current.status === "cancelled" ||
          (holder ? current.holder !== holder : job.status !== "sent") || worlds.get(shop)?.version !== version) return false;
      worlds.set(shop, { version: version + 1, world: structuredClone(world) });
      Object.assign(current, { status: job.status, message_id: job.message_id, updated_at: job.updated_at,
        last_error: job.last_error, next_attempt_at: job.next_attempt_at, holder: null, lease_until: null });
      return true;
    },
    async addMetrics(day, values) {
      const today = metrics.get(day) ?? {};
      for (const [name, value] of Object.entries(values)) today[name] = (today[name] ?? 0) + value;
      metrics.set(day, today);
    },
    async readMetrics(day) {
      return { ...metrics.get(day) };
    },
    async putUpload(owner, id, upload) {
      const key = `${owner} ${id}`;
      if ([...uploads.values()].filter((u) => u.owner === owner && u.id !== id).length >= MAX_UPLOADS) return false;
      uploads.delete(key);
      uploads.set(key, { owner, id, upload: structuredClone(upload) });
      if (uploads.size > MAX_STORED_UPLOADS) {
        const oldest = uploads.keys().next().value!;
        uploads.delete(oldest);
        profiles.delete(oldest);
      }
      return true;
    },
    async getUpload(owner, id) {
      return structuredClone(uploads.get(`${owner} ${id}`)?.upload ?? null);
    },
    async listUploads(owner) {
      return [...uploads.values()].filter((u) => u.owner === owner).map(({ id, upload }) => ({ id, info: upload.info })).reverse();
    },
    async deleteUpload(owner, id) {
      uploads.delete(`${owner} ${id}`);
      profiles.delete(`${owner} ${id}`);
    },
    offerCache: {
      get: async (key) => offers.get(key) ?? null,
      put: async (key, value) => void offers.set(key, value),
    },
  };
}
