import { randomUUID } from "node:crypto";
import { jakartaDay } from "./clock";
import { sendToTeam } from "./email";
import type { EmailEvent } from "./email-status";
import type { ExecutorDeps } from "./execution";
import type { OutboxJob } from "./store";
import { executionOf, log as addEvent, setExecution, type EmailResult } from "./world";

const BACKOFF = [1, 5, 15];
const WINDOW = 23 * 3_600_000;

export function outbox({ config, store, log, now, fetch }: ExecutorDeps) {
  // Save the provider result and the shop's visible copy together. Only retry the write.
  async function save(job: OutboxJob, holder: string | null, result: EmailResult) {
    for (let n = 0; n < 12; n++) {
      const saved = await store.readWorld(job.owner, job.scenario);
      if (!saved || (saved.world.generation ?? 0) !== job.generation) return;
      const previous = executionOf(saved.world, job.run_id);
      if (!previous || (previous.email?.id && previous.email.id !== result.id)) return;
      const known = previous.email?.delivery?.status;
      if (known && (!result.delivery || known === result.delivery.status || known === "terpental" ||
          (known === "sampai" && result.delivery.status === "tertunda"))) return;
      const world = addEvent(setExecution(saved.world, job.run_id, { email: result }), job.run_id,
        "email", new Date(job.updated_at), result.delivery?.status ?? result.status);
      if (await store.finishJob({ job, holder, version: saved.version, world })) return;
      if (holder && (await store.readJob(job.owner, job.run_id))?.holder !== holder) return;
    }
    throw new Error("Could not persist email result");
  }

  async function delivered({ owner, scenarioId, runId, messageId, delivery }: EmailEvent) {
    const job = await store.readJob(owner, runId);
    const escalated = job?.status === "held" && job.last_error === "tidak_pasti";
    if (!job || job.scenario !== scenarioId || (!escalated && !["sent", "sending", "unknown"].includes(job.status)) ||
        (job.message_id && job.message_id !== messageId)) return;
    const at = now().toISOString();
    await save({ ...job, message_id: messageId, updated_at: at, status: "sent", last_error: null }, null,
      { id: messageId, at: job.status === "sent" ? job.updated_at : at, status: "terkirim", delivery: { status: delivery, at } });
  }

  async function processJob(job: OutboxJob) {
    const deadline = Date.parse(job.created_at) + WINDOW;
    let status: EmailResult["status"] = "tidak_diatur";
    let id: string | null = null;
    let retry = false;
    // A dead worker may already have called the provider. Wait for a signed event.
    // A second claim after the webhook grace period only escalates. Never submit it again.
    const needsOwnerReview = job.expired && job.last_error === "tidak_pasti";
    if (job.expired) status = "tidak_pasti";
    else if (+now() >= deadline) status = "gagal";
    else if (config.email) {
      const quotas = [{ key: "email:" + job.owner, limit: 5 }, { key: "email", limit: 90 }];
      const quota = job.attempts > 1 ? { ok: true } : await store.takeQuota({ day: jakartaDay(now()), now: now(), quotas, lease: null });
      if (!quota.ok) status = "jatah_habis";
      else {
        const sent = await sendToTeam(config.email, job.payload, job.idempotency_key, error => log("Email", error), fetch);
        status = sent.status;
        id = sent.id;
        retry = sent.status === "gagal" && !!sent.retry;
      }
    }
    const at = now().toISOString();
    const delayMinutes = BACKOFF[job.attempts - 1];
    const next = delayMinutes === undefined ? deadline : Date.parse(at) + delayMinutes * 60_000;
    job.status = id ? "sent" : status === "tidak_pasti" && !needsOwnerReview ? "unknown" : retry && next < deadline ? "queued" : "held";
    if (job.status === "queued") job.next_attempt_at = new Date(next).toISOString();
    job.updated_at = at;
    job.message_id = id;
    job.last_error = id ? null : status;
    const review = needsOwnerReview ? {
      needsOwnerReview: true,
      ownerMessage: "Pengiriman belum terkonfirmasi. Minta tim memeriksa inbox. Jangan kirim ulang email ini.",
    } : {};
    await save(job, job.holder, { status, id, at, ...review });
  }

  async function drainOutbox(at: Date, limit: number, runId?: string): Promise<number> {
    const jobs = await store.claimJobs(at, limit, randomUUID(), runId);
    await Promise.all(jobs.map(processJob));
    return jobs.length;
  }

  return { delivered, drainOutbox };
}
