import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Approval, LimitedReason, Mode, StreamEvent } from "@/lib/agent/events";
import { parseLaterTarget, parseTargetProfit } from "@/lib/agent/goal";
import { cleanGoal } from "@/lib/agent/guard";
import { llmModel, llmReader } from "@/lib/agent/llm-model";
import { dropRefusal, learn } from "@/lib/agent/memory";
import { rulePlanner } from "@/lib/agent/rule-planner";
import { runAgent, TIMEOUT_MS } from "@/lib/agent/run";
import { TOOL_NAMES } from "@/lib/agent/tools";
import type { AgentEvent, FollowUp, Model, ProposedAction, Revision, RunResult } from "@/lib/agent/types";
import { WORRIES } from "@/lib/agent/welcome";
import { assumptionChangesSchema, changeAssumptions } from "@/lib/domain/assumptions";
import type { Assumptions, Dataset } from "@/lib/domain/types";
import { computePeriodResult } from "@/lib/engine/period-result";
import { DEFAULT_RULES, evaluatePolicy, ownerRulesSchema, type OwnerRules } from "@/lib/policy/echo";
import { replaceProposal } from "@/lib/server/proposal-service";
import { approvalHash, newToken, proposalHashOf } from "@/lib/server/approval";
import { accountService } from "@/lib/server/account-service";
import { loadBusiness } from "@/lib/server/business";
import { jakartaDay } from "@/lib/server/clock";
import type { ServerConfig } from "@/lib/server/config";
import { dataHandlers } from "@/lib/server/data-service";
import { readEmailEvent } from "@/lib/server/email-status";
import { executor } from "@/lib/server/execution";
import { guard, jsonResponse, parse, readJson, readText, RequestError, streamEvents, type ErrorCode } from "@/lib/server/http";
import type { Logger } from "@/lib/server/log";
import type { AgentStore, Decision, Lease, Metrics, RunRecord, StepLog, StoredRun } from "@/lib/server/store";
import { scenarioList, snapshotIdOf, twinView } from "@/lib/server/twin";
import { identify, isSameSecret, type Visitor } from "@/lib/server/visitor";
import { catalogSearch, type SupplierSearch } from "@/lib/suppliers/catalog";
import { contactLinks } from "@/lib/suppliers/contact";
import { EXTRACT_PROMPT } from "@/lib/suppliers/extract";
import { webSearch } from "@/lib/suppliers/web-search";

/** Longer than any run, so a lease only runs out when a server stopped halfway. */
const LEASE_SECONDS = TIMEOUT_MS / 1000 + 30;
const RESET_LEASE_SECONDS = 30;
const WARN_AT = 0.8;
/** Retries, undoing, and demo controls together. Nobody needs more, and each one is written down. */
const ACTIONS_PER_DEVICE = 100;
/** Follow-ups have a limit of their own, so asking "why?" does not use up a try. They do count for the whole demo. */
const FOLLOW_UPS_PER_TRY = 3;
/** The model only needs the recent part of the talk. */
const MAX_HISTORY = 4;
const MAX_WEBHOOK_BYTES = 64 * 1024;

const newRunSchema = z.strictObject({
  goal: z.string(),
  scenarioId: z.string().max(60),
  module: z.enum(["blackbox", "doppelganger", "chronos", "domino"]).optional(),
  ingredient: z.string().min(1).max(60).optional(),
  sourceId: z.uuid().optional(),
  changes: assumptionChangesSchema.optional(),
  /** The answer to the agent's question about the target. */
  targetProfit: z.int().min(1).max(100_000_000_000).optional(),
  rules: ownerRulesSchema.optional(),
  judgeCode: z.string().max(200).optional(),
}).refine(({ module, ingredient, sourceId, changes }) => {
  if (module === "domino") return !!sourceId && !ingredient;
  if (changes) return false;
  if (module === "doppelganger") return !!ingredient;
  if (module === "chronos") return true;
  return !ingredient && !sourceId;
});
const profileSchema = z.strictObject({
  scenarioId: z.string().max(60),
  profile: z.strictObject({
    started: z.boolean().optional(),
    worry: z.enum(WORRIES).optional(),
    rules: ownerRulesSchema.optional(),
  }),
});
const judgeCode = z.string().max(200).optional();
const revisionSchema = z.discriminatedUnion("cause", [
  z.strictObject({ cause: z.literal("asumsi_berubah"), changes: assumptionChangesSchema, judgeCode }),
  z.strictObject({ cause: z.literal("usulan_ditolak"), judgeCode }),
]);
const followUpSchema = z.strictObject({ message: z.string(), judgeCode });
const budgetSchema = z.strictObject({ maxCost: z.int().min(1).max(100_000_000_000) });
const decisionSchema = z.strictObject({ token: z.string().max(100), proposalHash: z.string().max(100), approve: z.boolean() });
const nothing = z.strictObject({});
const undoSchema = z.union([nothing, z.strictObject({ token: z.string().max(100), approve: z.boolean() })]);
const priceSchema = z.union([
  z.strictObject({ percent: z.int().min(-50).max(100) }),
  z.strictObject({ active: z.boolean(), availableG: z.int().nonnegative().nullable() }),
  z.strictObject({ active: z.boolean(), availablePcs: z.int().nonnegative().nullable() }),
  z.strictObject({ active: z.boolean(), availableMl: z.int().nonnegative().nullable() }),
]);
const resetSchema = z.strictObject({ scenarioId: z.string().max(60) });
const contactSchema = z.strictObject({ channel: z.enum(["whatsapp", "email"]) });

export type ServiceDeps = {
  config: ServerConfig;
  store: AgentStore;
  log: Logger;
  now?: () => Date;
  /** Keeps the server alive until the work is done, even after the visitor left. */
  background?: (work: Promise<void>) => void;
  /** Replaces the network in tests. */
  fetch?: typeof globalThis.fetch;
};

type Admission = { mode: Mode; reason: LimitedReason | null; remaining: number | null; lease: Lease | null };
type SessionFields = Pick<RunRecord, "module" | "sessionId" | "sourceId" | "ingredient" | "changes">;
const sessionOfRun = ({ module, sessionId, sourceId, ingredient, changes }: SessionFields): SessionFields =>
  ({ module, sessionId, sourceId, ingredient, changes });

type Job = SessionFields & {
  sourceOffers?: RunResult["offers"];
  visitor: Visitor;
  admission: Admission;
  goal: string;
  scenarioId: string;
  targetProfit: number | null;
  /** Null = the ones that belong to the numbers. */
  assumptions: Assumptions | null;
  rules: OwnerRules;
  revision?: Revision;
  followUp?: FollowUp;
  revisedFrom: RunRecord["revisedFrom"];
  followedUp: RunRecord["followUp"];
};

const DECISION_ERRORS: Record<Exclude<Decision, "approved" | "rejected">, ErrorCode> = {
  not_found: "tidak_ditemukan",
  wrong_token: "persetujuan_tidak_cocok",
  already_decided: "sudah_diputuskan",
  expired: "kedaluwarsa",
  over_budget: "melebihi_anggaran",
};

/** What the agent said at the end of a run, in the words the owner saw. */
function answerOf(result: RunResult): string {
  switch (result.status) {
    case "usulan_siap": return result.proposal.reason;
    case "tanpa_usulan": return result.reason;
    case "butuh_jawaban": return result.question;
    case "di_luar_topik": return result.message;
    case "jawaban": return result.answer;
    default: return "Belum ada hasil.";
  }
}

const actionIn = ({ result }: RunRecord): ProposedAction | null => (result.status === "usulan_siap" ? result.proposal.action : null);

/** The event as the visitor may see it, or null. Errors written for the model stay on the server. */
function publicEvent(event: AgentEvent): StreamEvent | null {
  switch (event.type) {
    case "finished":
      return null;
    case "tool_started":
      // The model chooses this text, so only names that exist get through.
      return TOOL_NAMES.includes(event.tool) ? event : null;
    case "tool_failed":
      return TOOL_NAMES.includes(event.tool) ? { type: "tool_failed", tool: event.tool, violations: event.violations, ms: event.ms } : null;
    default:
      return event;
  }
}

/** Counts what a run costs. It never sees the goal. */
function meter(model: Model, metrics: Metrics): Model {
  return {
    async next(input) {
      const started = performance.now();
      metrics.model_panggilan = (metrics.model_panggilan ?? 0) + 1;
      try {
        const turn = await model.next(input);
        metrics.token_masuk = (metrics.token_masuk ?? 0) + (turn.usage?.input ?? 0);
        metrics.token_keluar = (metrics.token_keluar ?? 0) + (turn.usage?.output ?? 0);
        return turn;
      } catch (error) {
        metrics.model_gagal = (metrics.model_gagal ?? 0) + 1;
        throw error;
      } finally {
        metrics.model_ms = (metrics.model_ms ?? 0) + Math.round(performance.now() - started);
      }
    },
  };
}

export function agentService(deps: ServiceDeps) {
  const { config, store, log } = deps;
  const now = deps.now ?? (() => new Date());
  const { limits } = config;
  const actions = executor({ config, store, log, now, fetch: deps.fetch });

  const isSecure = (request: Request) => request.url.startsWith("https:") || request.headers.get("x-forwarded-proto") === "https";
  const visitorOf = (request: Request) => identify(request.headers, now(), config, isSecure(request));
  /** For everything that changes something. A viewer may only look. */
  const writerOf = (request: Request) => {
    const visitor = visitorOf(request);
    if (!visitor.canWrite) throw new RequestError("hanya_melihat");
    return visitor;
  };
  const business = (owner: string, scenarioId: string) => loadBusiness({ store, log }, owner, scenarioId);
  /** An approval counts for the numbers it was given for. After a new month or a new file there is nothing left to approve. */
  async function mustBeCurrent({ owner, scenarioId, assumptions, snapshotId, dataSnapshotId }: RunRecord): Promise<void> {
    const { dataset } = await business(owner, scenarioId);
    const current = dataSnapshotId ? snapshotIdOf(dataset) === dataSnapshotId : snapshotIdOf({ ...dataset, assumptions }) === snapshotId;
    if (!current) throw new RequestError("data_berubah");
  }
  const cookieHeaders = (visitor: Visitor): Record<string, string> => (visitor.setCookie ? { "set-cookie": visitor.setCookie } : {});

  const publicQuotas = (visitor: Visitor) => [
    { key: `device:${visitor.owner}`, limit: limits.device },
    { key: `address:${visitor.addressKey}`, limit: limits.ip },
    { key: "total", limit: limits.total },
  ];
  const followUpQuotas = (visitor: Visitor) => [
    { key: `ask:${visitor.owner}`, limit: limits.device * FOLLOW_UPS_PER_TRY },
    { key: `ask-address:${visitor.addressKey}`, limit: limits.ip * FOLLOW_UPS_PER_TRY },
    { key: "total", limit: limits.total },
  ];

  /** Decides between AI and limited mode, and takes the quota before any model is called. */
  async function admit(visitor: Visitor, givenCode: string | undefined, ownQuotas = publicQuotas): Promise<Admission> {
    const isJudge = givenCode !== undefined && config.judgeCode !== null && isSameSecret(givenCode, config.judgeCode);
    if (givenCode !== undefined && !isJudge) throw new RequestError("kode_salah");

    const day = jakartaDay(now());
    const lease: Lease = { key: `run:${visitor.owner}`, id: randomUUID(), seconds: LEASE_SECONDS };
    let reason: LimitedReason | null = config.aiBlocked;
    let remaining: number | null = null;
    try {
      if (!reason) {
        const quotas = isJudge ? [{ key: "judge", limit: limits.judge }] : ownQuotas(visitor);
        const taken = await store.takeQuota({ day, now: now(), quotas, lease });
        if (taken.ok) {
          const usedToday = taken.used.at(-1)!;
          const limit = quotas.at(-1)!.limit;
          if (usedToday === Math.ceil(limit * WARN_AT)) log(`${usedToday} of ${limit} runs used today (${isJudge ? "judges" : "public"})`);
          return { mode: "ai", reason: null, remaining: Math.min(...quotas.map((q, i) => q.limit - taken.used[i])), lease };
        }
        if (taken.reason === "busy") throw new RequestError("masih_berjalan");
        reason = taken.key === "total" ? "jatah_demo_habis" : "jatah_habis";
        remaining = 0;
      }
      const quotas = [{ key: `limited:${visitor.addressKey}`, limit: limits.limited }];
      const taken = await store.takeQuota({ day, now: now(), quotas, lease });
      if (!taken.ok) throw new RequestError(taken.reason === "busy" ? "masih_berjalan" : "terlalu_sering");
      return { mode: "terbatas", reason, remaining, lease };
    } catch (error) {
      if (error instanceof RequestError) throw error;
      // Without a counter the model stays off. The calculation engine costs nothing, so it may run.
      log("Quota store failed", error);
      return { mode: "terbatas", reason: reason ?? "penghitung_tidak_tersedia", remaining, lease: null };
    }
  }

  const release = async ({ lease }: Admission) => {
    if (lease) await store.releaseLease(lease).catch((error) => log("Lease was not released", error));
  };

  /** Unknown spending counts as too much, because the policy refuses a missing amount. */
  const spentThisMonth = (owner: string, scenarioId: string) =>
    store.monthSpend(owner, scenarioId, now()).catch((error) => {
      log("Monthly spending is unknown", error);
      return NaN;
    });

  function searchFor(dataset: Dataset, metrics: Metrics): SupplierSearch {
    const { llm, searchKeys } = config;
    if (!llm || !searchKeys) return catalogSearch(dataset);
    const read = llmReader({ ...llm, fetch: deps.fetch }, EXTRACT_PROMPT, (usage) => {
      metrics.token_masuk = (metrics.token_masuk ?? 0) + usage.input;
      metrics.token_keluar = (metrics.token_keluar ?? 0) + usage.output;
    });
    return webSearch({
      dataset,
      keys: searchKeys,
      cache: store.offerCache,
      fetch: deps.fetch,
      now,
      onError: (error) => log("Supplier search", error),
      read: (pages, signal) => {
        metrics.model_panggilan = (metrics.model_panggilan ?? 0) + 1;
        return read(pages, signal);
      },
    });
  }

  async function execute(job: Job, send: (event: StreamEvent) => void, signal: AbortSignal): Promise<void> {
    const { visitor, admission } = job;
    const started = performance.now();
    const metrics: Metrics = {};
    const runId = randomUUID();
    let revisionSaved = false;
    let mode = admission.mode;
    try {
      const state = await store.readWorld(visitor.owner, job.scenarioId).catch((error) => {
        log("World version unavailable", error);
        return undefined;
      });
      const { dataset: known, report } = await business(visitor.owner, job.scenarioId);
      const dataset = { ...known, assumptions: job.assumptions ?? known.assumptions };
      const snapshotId = snapshotIdOf(dataset);
      send({ type: "run", runId, mode, reason: admission.reason, remaining: admission.remaining, snapshotId });
      const [spent, inEffect] = await Promise.all([
        spentThisMonth(visitor.owner, job.scenarioId),
        // Not knowing this can only lead to a proposal that has no effect, so the run goes on.
        actions.inEffect(visitor.owner, job.scenarioId).catch((error) => (log("Earlier actions are unknown", error), undefined)),
      ]);

      let steps: StepLog[] = [];
      const attempt = (model: Model, searchSuppliers: SupplierSearch): Promise<RunResult> => {
        steps = [];
        return runAgent({
          dataset,
          module: job.module,
          ingredient: job.ingredient,
          sourceOffers: job.sourceOffers,
          goal: job.goal,
          targetProfit: job.targetProfit ?? undefined,
          rules: job.rules,
          spentThisMonth: spent,
          revision: job.revision,
          followUp: job.followUp,
          inEffect,
          report,
          features: config.features,
          memory: state?.world.memory,
          model,
          searchSuppliers,
          signal,
          onModelError: (error) => log("Model failed", error),
          onEvent: (event) => {
            const visible = publicEvent(event);
            if (!visible) return;
            if (visible.type === "tool_finished" || visible.type === "tool_failed") {
              const ok = visible.type === "tool_finished";
              steps.push({
                tool: visible.tool,
                input: ok ? visible.input : null,
                output: ok ? visible.result : { violations: visible.violations },
                ok,
                ms: visible.ms,
                at: now().toISOString(),
                snapshotId,
              });
            }
            send(visible);
          },
        });
      };

      let result: RunResult | null = null;
      if (mode === "ai") {
        const model = llmModel({ ...config.llm!, fetch: deps.fetch });
        result = await attempt(meter(model, metrics), searchFor(dataset, metrics));
        const gaveUp = result.status === "model_gagal" || result.status === "batas_habis";
        if (gaveUp && !signal.aborted) {
          mode = "terbatas";
          send({ type: "mode", mode, reason: "ai_gagal" });
          result = null;
        }
      }
      result ??= await attempt(rulePlanner(), catalogSearch(dataset));
      metrics[`hasil_${result.status}`] = 1;
      if (signal.aborted) return;

      const proposalHash = result.status === "usulan_siap" ? proposalHashOf(snapshotId, job.rules, result.proposal) : null;
      const { token, expiresAt } = newToken(now());
      const record: RunRecord = {
        id: runId,
        ...sessionOfRun(job),
        sessionId: job.sessionId ?? runId,
        dataSnapshotId: job.assumptions ? snapshotIdOf(known) : snapshotId,
        generation: state?.world.generation ?? 0,
        worldVersion: state?.version ?? 0,
        owner: visitor.owner,
        createdAt: now().toISOString(),
        scenarioId: job.scenarioId,
        snapshotId,
        goal: job.goal,
        targetProfit: job.targetProfit,
        assumptions: dataset.assumptions,
        rules: job.rules,
        mode,
        revisedFrom: job.revisedFrom,
        followUp: job.followedUp,
        result,
        steps,
        proposalHash,
      };
      // An answer leaves the waiting proposal alone, and a new proposal takes its place.
      const replaced = proposalHash ? job.followedUp?.proposalId : null;
      const credentials = proposalHash ? { tokenHash: approvalHash(token, proposalHash), expiresAt } : null;
      let saved = false;
      if (state !== undefined) {
        try {
          if (replaced && credentials) await replaceProposal(store, replaced, record, credentials);
          else await store.saveRun(record, credentials);
          saved = true;
          revisionSaved = result.status !== "model_gagal" && result.status !== "batas_habis";
        } catch (error) {
          if (error instanceof RequestError && error.code === "sudah_diputuskan") {
            send({ type: "error", code: error.code });
            return;
          }
          log("Run was not saved", error);
        }
      }
      const approval: Approval | null = saved && proposalHash ? { token, proposalHash, expiresAt: expiresAt.toISOString() } : null;
      // A new run may start as soon as the visitor sees the result.
      await release(admission);
      send({ type: "done", runId, mode, result, approval, saved });
    } finally {
      await release(admission);
      if (job.revisedFrom?.cause === "asumsi_berubah" && !revisionSaved) {
        await store.revisionFailed(visitor.owner, job.revisedFrom.id).catch((error) => log("Revision failure not saved", error));
      }
      metrics[`run_${mode}`] = 1;
      metrics.run_ms = Math.round(performance.now() - started);
      if (signal.aborted) metrics.run_ditinggal = 1;
      await store.addMetrics(jakartaDay(now()), metrics).catch((error) => log("Metrics were not saved", error));
    }
  }

  /** Keeps what the owner just ruled out or allowed. A run goes on without it when the storage does not answer. */
  const learnFrom = (owner: string, scenarioId: string, message: string) =>
    actions.changeMemory(owner, scenarioId, (memory) => learn(memory, message, now().toISOString()))
      .catch((error) => log("Memory was not saved", error));

  const stream = (request: Request, job: Job) =>
    streamEvents({
      visitorGone: request.signal,
      headers: cookieHeaders(job.visitor),
      work: (send, signal) => execute(job, send, signal),
      onError: (error) => log("Run crashed", error),
      background: deps.background ?? (() => {}),
    });

  const guarded = (work: () => Promise<Response>) => guard(log, work);

  async function ownRun(id: string, visitor: Visitor): Promise<StoredRun> {
    const stored = z.uuid().safeParse(id).success && !visitor.setCookie ? await store.getRun(id, visitor.owner) : null;
    if (!stored) throw new RequestError("tidak_ditemukan");
    return stored;
  }

  /** An answer has no proposal of its own, so the talk is still about the one before. */
  async function proposalRun(stored: StoredRun, visitor: Visitor): Promise<StoredRun> {
    const { result, followUp } = stored.record;
    if (result.status === "usulan_siap" || !followUp?.proposalId) return stored;
    return ownRun(followUp.proposalId, visitor);
  }

  /** Only a stored result can supply offers or branches. A handoff never inherits its chat or approval. */
  async function handoff(visitor: Visitor, id: string, scenarioId: string, destination: RunRecord["module"]) {
    const selected = await ownRun(id, visitor);
    // An explanation may be the newest message. Test the same proposal that revise() will replace.
    const stored = destination === "domino" ? await proposalRun(selected, visitor) : selected;
    const { record } = stored;
    if (record.scenarioId !== scenarioId || record.sessionId !== selected.record.sessionId) throw new RequestError("tidak_ditemukan");
    const { module, result } = record;
    const valid = (module === "blackbox" && (destination === "doppelganger" || destination === "chronos")) ||
      (module === "doppelganger" && destination === "chronos" && record.ingredient && result.offers.length > 0) ||
      (module === "chronos" && destination === "domino" && record.targetProfit && result.tested.length > 0);
    if (!valid || ["model_gagal", "batas_habis", "butuh_jawaban", "di_luar_topik"].includes(result.status)) {
      throw new RequestError("belum_ada_hasil");
    }
    if (stored.status === "superseded") throw new RequestError("sudah_diganti");
    await mustBeCurrent(record);
    return record;
  }

  async function countAction(visitor: Visitor, lease: Lease | null = null): Promise<void> {
    const quotas = [{ key: `action:${visitor.owner}`, limit: ACTIONS_PER_DEVICE }];
    const taken = await store.takeQuota({ day: jakartaDay(now()), now: now(), quotas, lease });
    if (!taken.ok) throw new RequestError(taken.reason === "busy" ? "masih_berjalan" : "terlalu_sering");
  }

  async function ownRunForAction(request: Request, id: string): Promise<StoredRun> {
    const visitor = writerOf(request);
    const stored = await ownRun(id, visitor);
    await countAction(visitor);
    return stored;
  }

  const accounts = accountService({ config, store, log, now, isSecure, addressKeyOf: (request) => visitorOf(request).addressKey, fetch: deps.fetch });
  const data = dataHandlers({ config, store, log, now, actions, guarded, visitorOf, writerOf, cookieHeaders, countAction });

  return {
    ...accounts,
    ...data,

    lastScenario: (request: Request) =>
      guarded(async () => {
        const visitor = visitorOf(request);
        const scenarioId = visitor.setCookie ? null : await store.lastScenario(visitor.owner);
        return jsonResponse({ scenarioId }, 200, cookieHeaders(visitor));
      }),

    sessions: (request: Request) =>
      guarded(async () => {
        const visitor = visitorOf(request);
        const { owner } = visitor;
        const { scenarioId } = parse(resetSchema, { scenarioId: new URL(request.url).searchParams.get("scenarioId") });
        await business(owner, scenarioId);
        const [sessions, profile] = await Promise.all([store.sessions(owner, scenarioId), store.profile(owner, scenarioId)]);
        return jsonResponse({ sessions, profile }, 200, cookieHeaders(visitor));
      }),

    saveProfile: (request: Request) =>
      guarded(async () => {
        const visitor = writerOf(request);
        const { scenarioId, profile } = parse(profileSchema, await readJson(request));
        await business(visitor.owner, scenarioId);
        await countAction(visitor);
        const saved = await store.saveProfile(visitor.owner, scenarioId, profile);
        return jsonResponse({ profile: saved }, 200, cookieHeaders(visitor));
      }),

    start: (request: Request) =>
      guarded(async () => {
        const body = parse(newRunSchema, await readJson(request));
        const checked = cleanGoal(body.goal);
        if (!checked.ok) throw new RequestError(checked.reason === "kosong" ? "tujuan_kosong" : "tujuan_terlalu_panjang");
        const visitor = writerOf(request);
        const { dataset } = await business(visitor.owner, body.scenarioId);
        const { module, scenarioId, sourceId, changes } = body;
        const source = sourceId ? await handoff(visitor, sourceId, scenarioId, module) : null;
        const risk = module === "domino" ? source : null;
        const ingredient = source?.ingredient ?? body.ingredient;
        if (ingredient && ((body.ingredient && body.ingredient !== ingredient) ||
            !computePeriodResult(dataset, dataset.current).ingredients.some((item) => item.ingredient === ingredient))) {
          throw new RequestError("tidak_valid");
        }
        const rules = risk?.rules ?? body.rules ?? (module && (await store.profile(visitor.owner, scenarioId)).rules) ?? DEFAULT_RULES;
        const strategy = !module || module === "chronos";
        const admission = await admit(visitor, body.judgeCode);
        // Comparing suppliers is not a yes to switching, so only the strategy room changes the memory.
        if (strategy) await learnFrom(visitor.owner, scenarioId, checked.goal);
        return stream(request, {
          visitor,
          admission,
          goal: checked.goal,
          scenarioId, module, ingredient, sourceId: source?.id, changes,
          targetProfit: strategy ? body.targetProfit ?? parseTargetProfit(checked.goal) : risk?.targetProfit ?? null,
          assumptions: risk && changes ? changeAssumptions(risk.assumptions, changes) : risk?.assumptions ?? null,
          rules,
          sourceOffers: source?.module === "doppelganger" ? source.result.offers : undefined,
          revision: risk ? {
            cause: "asumsi_berubah",
            branches: risk.result.tested.map(({ name, levers }) => ({ name, levers })),
            offers: risk.result.offers,
            previousAction: null,
          } : undefined,
          revisedFrom: null,
          followedUp: null,
        });
      }),

    /** Works out the numbers again and asks the agent whether its proposal still fits. */
    revise: (request: Request, givenId: string) =>
      guarded(async () => {
        const body = parse(revisionSchema, await readJson(request));
        const visitor = writerOf(request);
        const { record, status } = await proposalRun(await ownRun(givenId, visitor), visitor);
        const { id } = record;
        const { result } = record;
        if (record.module && record.module !== "chronos") throw new RequestError("belum_ada_hasil");
        if (status === "superseded") throw new RequestError("sudah_diganti");
        if (status === "approved" || status === "reverted") throw new RequestError("sudah_disetujui");
        if (result.tested.length === 0 || record.targetProfit === null) throw new RequestError("belum_ada_hasil");
        if (body.cause === "usulan_ditolak") {
          if (status !== "rejected") throw new RequestError("belum_ditolak");
          if (record.revisedFrom?.cause === "usulan_ditolak") throw new RequestError("sudah_pernah_diganti");
        }
        await mustBeCurrent(record);

        const admission = await admit(visitor, body.judgeCode);
        try {
          // The old numbers no longer hold, so nobody may approve them from here on.
          if (!(await store.supersede(id, visitor.owner))) throw new RequestError("sudah_disetujui");
        } catch (error) {
          await release(admission);
          throw error;
        }
        return stream(request, {
          visitor,
          admission,
          ...sessionOfRun(record),
          changes: body.cause === "asumsi_berubah" ? body.changes : record.changes,
          goal: record.goal,
          scenarioId: record.scenarioId,
          targetProfit: record.targetProfit,
          assumptions: body.cause === "asumsi_berubah" ? changeAssumptions(record.assumptions, body.changes) : record.assumptions,
          rules: record.rules,
          revisedFrom: { id, cause: body.cause },
          followedUp: null,
          revision: {
            cause: body.cause,
            branches: result.tested.map(({ name, levers }) => ({ name, levers })),
            offers: result.offers,
            previousAction: actionIn(record),
          },
        });
      }),

    /** The owner writes again after a result. It is a full run that knows the earlier ones, so it can also end in a new proposal. */
    ask: (request: Request, id: string) =>
      guarded(async () => {
        const body = parse(followUpSchema, await readJson(request));
        const checked = cleanGoal(body.message);
        if (!checked.ok) throw new RequestError(checked.reason === "kosong" ? "pesan_kosong" : "pesan_terlalu_panjang");
        const visitor = writerOf(request);
        const stored = await ownRun(id, visitor);
        const { record } = stored;
        const about = await proposalRun(stored, visitor);
        if (about.status === "superseded") throw new RequestError("sudah_diganti");
        await mustBeCurrent(record);

        const question = checked.goal;
        const history = [...(record.followUp?.history ?? []), { question: record.followUp?.question ?? record.goal, answer: answerOf(record.result) }].slice(-MAX_HISTORY);
        const decision = ({ pending_approval: "menunggu", approved: "disetujui", rejected: "ditolak", reverted: null } as const)[about.status ?? "reverted"];
        // A run that only answered may have tested nothing, and then the numbers of the proposal still count.
        const known = record.result.tested.length > 0 ? record : about.record;
        const admission = await admit(visitor, body.judgeCode, followUpQuotas);
        if (!record.module || record.module === "chronos") await learnFrom(visitor.owner, record.scenarioId, question);
        return stream(request, {
          visitor,
          admission,
          ...sessionOfRun(record),
          goal: record.goal,
          scenarioId: record.scenarioId,
          targetProfit: !record.module || record.module === "chronos"
            ? parseLaterTarget(question, record.result.status === "butuh_jawaban") ?? record.targetProfit
            : record.targetProfit,
          assumptions: record.assumptions,
          rules: record.rules,
          revisedFrom: null,
          followedUp: { id, question, history, proposalId: actionIn(about.record) ? about.record.id : null },
          followUp: {
            question,
            history,
            branches: known.result.tested.map(({ name, levers }) => ({ name, levers })),
            offers: known.result.offers,
            previousAction: actionIn(about.record),
            decision,
          },
        });
      }),

    /** The owner sets another spending limit. That is a new proposal, so the old approval ends. */
    changeBudget: (request: Request, id: string) =>
      guarded(async () => {
        const { maxCost } = parse(budgetSchema, await readJson(request));
        const { record, status, expiresAt } = await ownRunForAction(request, id);
        const { result, owner, scenarioId } = record;
        if (result.status !== "usulan_siap" || result.proposal.action.type !== "pesan_sampel") throw new RequestError("bukan_sampel");
        if (status !== "pending_approval") throw new RequestError("sudah_diputuskan");
        if (Date.parse(expiresAt ?? "") <= now().getTime()) throw new RequestError("kedaluwarsa");
        await mustBeCurrent(record);
        if (maxCost < result.proposal.action.cost) throw new RequestError("batas_terlalu_kecil");
        const proposal = { ...result.proposal, action: { ...result.proposal.action, maxCost } };
        if (evaluatePolicy(proposal.action, await spentThisMonth(owner, scenarioId), record.rules).length > 0) throw new RequestError("batas_melebihi_aturan");

        const proposalHash = proposalHashOf(record.snapshotId, record.rules, proposal);
        const current = await store.readWorld(owner, scenarioId);
        const next: RunRecord = {
          ...record, worldVersion: current?.version ?? 0, id: randomUUID(), createdAt: now().toISOString(), revisedFrom: { id, cause: "batas_biaya_diubah" }, result: { ...result, proposal }, proposalHash,
        };
        const approval = newToken(now());
        await replaceProposal(store, id, next, { tokenHash: approvalHash(approval.token, proposalHash), expiresAt: approval.expiresAt });
        return jsonResponse({ runId: next.id, proposal, approval: { token: approval.token, proposalHash, expiresAt: approval.expiresAt.toISOString() } });
      }),

    /** The owner's yes carries the action out right away. The agent has no way to get here. */
    decide: (request: Request, id: string) =>
      guarded(async () => {
        const { token, proposalHash, approve } = parse(decisionSchema, await readJson(request));
        const visitor = writerOf(request);
        if (visitor.setCookie) throw new RequestError("sesi_diperlukan");
        if (!z.uuid().safeParse(id).success) throw new RequestError("tidak_ditemukan");
        // Missing and foreign IDs have the same response, including after a reset.
        const stored = await store.getRun(id, visitor.owner);
        if (!stored) throw new RequestError("akses_persetujuan_ditolak");
        const { record } = stored;
        if (approve) await mustBeCurrent(record);
        const decision = await store.decide({ id, owner: visitor.owner, tokenHash: approvalHash(token, proposalHash), now: now(), approve });
        if (decision !== "approved" && decision !== "rejected") throw new RequestError(DECISION_ERRORS[decision]);
        const { result } = record;
        if (decision === "rejected" || result.status !== "usulan_siap") {
          const periodEnd = await business(visitor.owner, record.scenarioId).then((b) => b.dataset.current.end, () => null);
          await actions.refuse(record, periodEnd).catch((error) => log("Refusal is missing from the history", error));
          return jsonResponse({ status: decision });
        }
        await actions.changeMemory(visitor.owner, record.scenarioId, (memory) => dropRefusal(memory, result.proposal.action)).catch((error) => log("Memory was not saved", error));
        // The decision stands even when carrying it out fails. `execution: null` tells the screen to call /execute.
        const outcome = await ownRun(id, visitor).then(actions.carryOut).catch((error) => (log("Execution stopped", error), null));
        if (outcome && outcome.status !== "approved") return jsonResponse(outcome);
        const { action } = result.proposal;
        const offer = action.type === "pesan_sampel" ? result.offers.find((o) => o.id === action.supplierId) : undefined;
        const contact = offer && action.type === "pesan_sampel" ? contactLinks({ offer, quantity: action.quantity }) : null;
        return jsonResponse({ status: decision, action, contact, execution: outcome?.execution ?? null });
      }),

    read: (request: Request, id: string) =>
      guarded(async () => {
        const { record, status, expiresAt } = await ownRun(id, visitorOf(request));
        return jsonResponse({ run: { ...record, owner: undefined }, status, expiresAt, execution: await actions.view(record) });
      }),

    /** Tries an approved action again. It cannot approve anything, and what is done stays done. */
    execute: (request: Request, id: string) =>
      guarded(async () => {
        parse(nothing, await readJson(request));
        return jsonResponse(await actions.carryOut(await ownRunForAction(request, id)));
      }),

    /** REWIND: an empty body asks what would change, and the token from that answer confirms it. */
    undo: (request: Request, id: string) =>
      guarded(async () => {
        const body = parse(undoSchema, await readJson(request));
        const { record } = await ownRunForAction(request, id);
        if (!("token" in body)) return jsonResponse(await actions.askUndo(record));
        return jsonResponse({ execution: await actions.decideUndo(record, body.token, body.approve) });
      }),

    finishTask: (request: Request, id: string) =>
      guarded(async () => {
        parse(nothing, await readJson(request));
        return jsonResponse({ execution: await actions.finishTask((await ownRunForAction(request, id)).record) });
      }),

    movePrice: (request: Request, id: string) =>
      guarded(async () => {
        const adjustment = parse(priceSchema, await readJson(request));
        const { record, status } = await ownRunForAction(request, id);
        if (status !== "pending_approval") throw new RequestError("sudah_diputuskan");
        if ("percent" in adjustment) return jsonResponse({ price: await actions.movePrice(record, adjustment.percent) });
        return jsonResponse(await actions.moveSupply(record, adjustment));
      }),

    /** The owner opened their own app. Whether they sent anything is unknown, so nothing else is claimed. */
    contactOpened: (request: Request, id: string) =>
      guarded(async () => {
        const { channel } = parse(contactSchema, await readJson(request));
        const { record } = await ownRunForAction(request, id);
        const { result } = record;
        if (result.status !== "usulan_siap" || result.proposal.action.type !== "pesan_sampel") throw new RequestError("bukan_sampel");
        await actions.note(record, "kontak_dibuka", channel);
        return jsonResponse({ ok: true });
      }),

    /** Resend tells what became of an email. Only its signature counts here, because no visitor sends this. */
    emailStatus: (request: Request) =>
      guarded(async () => {
        if (!config.emailWebhookSecret) throw new RequestError("tidak_ditemukan");
        const event = readEmailEvent(request.headers, await readText(request, MAX_WEBHOOK_BYTES), config.emailWebhookSecret, now());
        if (event) await actions.delivered(event);
        return jsonResponse({ ok: true });
      }),

    scenarios: () => jsonResponse({ scenarios: scenarioList() }),

    audit: (request: Request) =>
      guarded(async () => {
        const { owner } = writerOf(request);
        const { scenarioId } = parse(resetSchema, { scenarioId: new URL(request.url).searchParams.get("scenarioId") });
        await business(owner, scenarioId);
        const rows = await store.readAudit(owner, scenarioId);
        return jsonResponse({
          events: rows.map(({ id, kind, actor, outcome, run_id, occurred_at, snapshot_id, version }) => ({
            id, kind, actor, outcome, runId: run_id, occurredAt: occurred_at, snapshotId: snapshot_id, version,
          })),
        });
      }),

    twin: (request: Request) =>
      guarded(async () => {
        const { dataset, item } = await business(visitorOf(request).owner, new URL(request.url).searchParams.get("scenarioId") ?? "");
        return jsonResponse(twinView(dataset, item));
      }),

    /** Clears one example business for this device. The tries used today stay used. */
    reset: (request: Request) =>
      guarded(async () => {
        const { scenarioId } = parse(resetSchema, await readJson(request));
        const visitor = writerOf(request);
        await business(visitor.owner, scenarioId);
        // A new visitor has nothing to clear.
        if (visitor.setCookie) return jsonResponse({ ok: true });
        // The same lease as a run, because a run that is still going would save its proposal after the reset.
        const lease: Lease = { key: `run:${visitor.owner}`, id: randomUUID(), seconds: RESET_LEASE_SECONDS };
        await countAction(visitor, lease);
        try {
          await actions.reset(visitor.owner, scenarioId);
        } finally {
          await store.releaseLease(lease).catch((error) => log("Lease was not released", error));
        }
        return jsonResponse({ ok: true });
      }),

    shop: (request: Request) =>
      guarded(async () => {
        const scenarioId = new URL(request.url).searchParams.get("scenarioId") ?? "";
        const { owner } = visitorOf(request);
        const { dataset } = await business(owner, scenarioId);
        return jsonResponse(await actions.shop(owner, scenarioId, dataset));
      }),

    /** What is left today, so the screen can say so before the visitor starts. */
    quota: (request: Request) =>
      guarded(async () => {
        const answer = (mode: Mode, reason: LimitedReason | null, remaining: number) => jsonResponse({ mode, reason, remaining });
        if (config.aiBlocked) return answer("terbatas", config.aiBlocked, 0);
        const quotas = publicQuotas(visitorOf(request));
        try {
          const used = await store.readQuota(jakartaDay(now()), quotas.map((q) => q.key));
          const left = quotas.map((q, i) => Math.max(0, q.limit - used[i]));
          const remaining = Math.min(...left);
          return remaining > 0 ? answer("ai", null, remaining) : answer("terbatas", left[2] === 0 ? "jatah_demo_habis" : "jatah_habis", 0);
        } catch (error) {
          log("Quota store failed", error);
          return answer("terbatas", "penghitung_tidak_tersedia", 0);
        }
      }),

    /** For the team only. */
    usage: (request: Request) =>
      guarded(async () => {
        const given = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
        if (!config.adminCode) throw new RequestError("tidak_ditemukan");
        if (!given || !isSameSecret(given, config.adminCode)) throw new RequestError("tidak_berwenang");
        const day = jakartaDay(now());
        const [metrics, [total, judge]] = await Promise.all([store.readMetrics(day), store.readQuota(day, ["total", "judge"])]);
        const warnings = [
          ...(total >= limits.total * WARN_AT ? ["jatah_demo"] : []),
          ...(judge >= limits.judge * WARN_AT ? ["jatah_juri"] : []),
        ];
        return jsonResponse({ day, aiBlocked: config.aiBlocked, used: { total, judge }, limits, warnings, metrics });
      }),
  };
}
