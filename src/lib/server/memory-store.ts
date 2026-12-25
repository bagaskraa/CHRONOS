import { jakartaDay } from "@/lib/server/clock";
import { approvalCost, MAX_UPLOADS, type AgentStore, type ApprovalStatus, type Lease, type Metrics, type RunRecord, type Upload } from "@/lib/server/store";
import type { World } from "@/lib/server/world";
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
  const metrics = new Map<string, Metrics>();
  const worlds = new Map<string, { version: number; world: World }>();
  const offers = new Map<string, CachedOffers>();
  const uploads = new Map<string, { owner: string; id: string; upload: Upload }>();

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
    async saveRun(record, approval) {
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
      row.decidedAt = now;
      return row.status;
    },
    async supersede(id, owner) {
      const row = find(id, owner);
      if (row?.status === "approved" || row?.status === "reverted") return false;
      if (row?.status === "pending_approval") row.status = "superseded";
      return true;
    },
    async reopen(record, approval) {
      const row = find(record.id, record.owner);
      if (row?.status !== "approved") return false;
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
    async readWorld(owner, scenarioId) {
      return structuredClone(worlds.get(`${owner} ${scenarioId}`) ?? null);
    },
    async writeWorld({ owner, scenarioId, version, world }) {
      const key = `${owner} ${scenarioId}`;
      if ((worlds.get(key)?.version ?? 0) !== version) return false;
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
      if (uploads.size > MAX_STORED_UPLOADS) uploads.delete(uploads.keys().next().value!);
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
    },
    offerCache: {
      get: async (key) => offers.get(key) ?? null,
      put: async (key, value) => void offers.set(key, value),
    },
  };
}
