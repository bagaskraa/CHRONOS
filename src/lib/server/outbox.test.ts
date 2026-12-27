import { describe, expect, it, vi } from "vitest";
import { memoryStore } from "./memory-store";
import { outbox } from "./outbox";
import type { OutboxJob } from "./store";
import { emptyWorld, setExecution } from "./world";

const time = new Date("2026-12-30T05:00:00Z");
const at = time.toISOString();

async function setup(answer: () => Response, attempts = 1) {
  const store = memoryStore();
  const job: OutboxJob = {
    owner: "u", run_id: "id", scenario: "s", generation: 0, idempotency_key: "fixed",
    created_at: at, updated_at: at, next_attempt_at: at, message_id: null, last_error: null,
    attempts, status: "sending", holder: "worker", lease_until: new Date(+time + 60_000).toISOString(),
    payload: { subject: "PO", text: "sample", tags: {} },
  };
  await store.writeWorld({ owner: "u", scenarioId: "s", version: 0, world: setExecution(emptyWorld(), "id", { status: "executed" }), now: time });
  vi.spyOn(store, "claimJobs").mockResolvedValueOnce([job]).mockResolvedValue([]);
  vi.spyOn(store, "finishJob").mockResolvedValue(true);
  vi.spyOn(store, "readJob").mockImplementation(async () => job);
  const fetch = vi.fn(async () => answer());
  const worker = outbox({ store, now: () => time, config: { email: { inbox: ["team@example.org"], from: "team@example.org", apiKey: "fake" } }, log: vi.fn(), fetch });
  return { worker, fetch, store, job };
}

describe("email worker", () => {
  it.each([[1, 1], [2, 5], [3, 15], [4, 0]])("backs off after attempt %i", async (attempt, minutes) => {
    const { job, worker } = await setup(() => Response.json({ name: "rate_limit_exceeded" }, { status: 429 }), attempt);
    await worker.drainOutbox(time, 1);
    expect(job.status).toBe(minutes ? "queued" : "held");
    expect(Date.parse(job.next_attempt_at)).toBe(+time + minutes * 60_000);
  });

  it("holds mail when provider quota exhausted", async () => {
    const { job, worker } = await setup(() => Response.json({ name: "daily_quota_exceeded" }, { status: 429 }));
    await worker.drainOutbox(time, 1);
    expect(job).toMatchObject({ status: "held", last_error: "jatah_habis" });
  });

  it("resolves unknown delivery by late webhook without a blind resend", async () => {
    const { worker, job, fetch, store } = await setup(() => { throw new Error("timeout"); });
    await worker.drainOutbox(time, 1);
    expect(job.status).toBe("unknown");
    await worker.drainOutbox(time, 1);
    expect(fetch).toHaveBeenCalledOnce();
    await worker.delivered({ owner: "u", scenarioId: "s", runId: "id", messageId: "mail", delivery: "sampai" });
    expect(store.finishJob).toHaveBeenLastCalledWith(expect.objectContaining({ job: expect.objectContaining({ status: "sent", message_id: "mail" }) }));
  });

  it("does not resend on an expired lease or outside the retry window", async () => {
    for (const expired of [true, false]) {
      const { worker, job, fetch } = await setup(() => Response.json({ id: "never" }));
      job.expired = expired;
      if (!expired) job.created_at = new Date(+time - 23 * 3_600_000).toISOString();
      await worker.drainOutbox(time, 1);
      expect(fetch).not.toHaveBeenCalled();
      expect(job.status).toBe(expired ? "unknown" : "held");
    }
  });
});
