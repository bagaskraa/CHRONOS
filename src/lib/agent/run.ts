import { ALL_FEATURES, type Features } from "@/lib/agent/features";
import { FactStore } from "@/lib/agent/facts";
import { parseTargetProfit } from "@/lib/agent/goal";
import { cleanGoal } from "@/lib/agent/guard";
import { bansFor, NO_MEMORY, refusalsFor, type OwnerMemory } from "@/lib/agent/memory";
import { openingMessages } from "@/lib/agent/prompt";
import { addOffers, describeInput, describeTools, investigate, openTools, recoveryPlan, runTool, testBranches, type RunState } from "@/lib/agent/tools";
import type { AgentEvent, AgentModule, Ending, FollowUp, InEffect, Message, Model, Revision, RunResult } from "@/lib/agent/types";
import type { Dataset } from "@/lib/domain/types";
import { offerIdeas } from "@/lib/engine/offer-ideas";
import { computePeriodResult } from "@/lib/engine/period-result";
import { personas } from "@/lib/engine/personas";
import type { RealityReport } from "@/lib/engine/reality";
import { DEFAULT_RULES, type OwnerRules } from "@/lib/policy/echo";
import type { SupplierSearch } from "@/lib/suppliers/catalog";

export const MAX_CALLS = 8;
export const TIMEOUT_MS = 90_000;

export type RunInput = {
  dataset: Dataset;
  module?: AgentModule;
  ingredient?: string;
  /** Offers from a supplier comparison validated by the server. */
  sourceOffers?: RunResult["offers"];
  /** The owner's own words. */
  goal: string;
  /** Set when the owner has already given a number, for example as the answer to a question. */
  targetProfit?: number;
  model: Model;
  searchSuppliers: SupplierSearch;
  onEvent?: (event: AgentEvent) => void;
  /** For the server log. Never show this to the user. */
  onModelError?: (error: unknown) => void;
  timeoutMs?: number;
  /** Stops the run, for example when the visitor closes the page. */
  signal?: AbortSignal;
  rules?: OwnerRules;
  spentThisMonth?: number;
  revision?: Revision;
  followUp?: FollowUp;
  inEffect?: InEffect;
  /** How the approved actions turned out this month. */
  report?: RealityReport | null;
  features?: Features;
  /** What the owner said and decided in earlier runs. */
  memory?: OwnerMemory;
};

/** Rejects as soon as time is up, even when the work itself ignores the signal. */
function withDeadline<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    if (signal.aborted) return stop();
    signal.addEventListener("abort", stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}

const elapsed = (started: number) => Math.round(performance.now() - started);

/** Puts the earlier work back in place, calculated again with today's assumptions. */
function revisionMessage(state: RunState, revision: Revision): Message {
  state.investigated = true;
  state.offers = [...revision.offers];
  state.facts.addNames(revision.offers.map((o) => o.name));
  for (const offer of revision.offers) state.searched.add(offer.ingredient);
  if (revision.cause === "usulan_ditolak") state.rejected = revision.previousAction;
  return {
    role: "user",
    content: JSON.stringify({
      revisi: state.module === "domino"
        ? "Bandingkan risiko pada hasil hitung ulang. Uji ini tidak mengubah usulan asal."
        : revision.cause === "usulan_ditolak"
        ? "Pemilik menolak usulan sebelumnya. Ajukan satu tindakan lain dari cabang yang sudah diuji, atau tutup dengan finish."
        : "Pemilik mengubah asumsi. Nilai ulang apakah usulan sebelumnya masih cocok, lalu ajukan usulan yang sesuai angka baru.",
      usulan_sebelumnya: revision.previousAction,
      hasil_hitung_ulang: testBranches(state, revision.branches),
    }),
  };
}

/** Gives the agent back what it knew, so "why supplier C?" needs no new search. */
function followUpMessage(state: RunState, goal: string, followUp: FollowUp): Message {
  const { question, history, branches, offers, previousAction, decision } = followUp;
  if (decision === "ditolak") state.rejected = previousAction;
  const penyebab = state.module === "chronos" || state.module === "blackbox" ? investigate(state) : undefined;
  const ingredients = [...new Set(offers.map((o) => o.ingredient))];
  const pemasok = ingredients
    .filter((ingredient) => state.module === "chronos" || state.module === "domino" || (state.module === "doppelganger" && ingredient === state.ingredient))
    .map((ingredient) => addOffers(state, ingredient, offers));
  const canTest = state.targetProfit !== null && branches.length > 0 && !state.branches.size;
  // Without this the model keeps wondering which of the two amounts counts.
  const isTargetNew = state.targetProfit !== null && state.targetProfit !== parseTargetProfit(goal);
  return {
    role: "user",
    content: JSON.stringify({
      pesan_lanjutan: question,
      ...(isTargetNew && { target_yang_berlaku_sekarang: state.facts.add("goal.profit", state.targetProfit!) }),
      percakapan_sebelumnya: history.slice(-4).map((h) => ({ pemilik: h.question, chronos: h.answer })),
      usulan_sebelumnya: previousAction && { tindakan: previousAction, keputusan_pemilik: decision },
      penyebab,
      pemasok,
      ...(canTest && { hasil_hitung_ulang: testBranches(state, branches) }),
    }),
  };
}

/**
 * The agent loop: the model picks a tool, the code checks and runs it, the model sees the
 * result and picks again. It ends with a proposal, a question, a reason, or a limit, and
 * never carries out an action.
 */
export async function runAgent(input: RunInput): Promise<RunResult> {
  const { dataset, model, module = "chronos", ingredient } = input;
  const checked = cleanGoal(input.goal);
  if (!checked.ok) throw new Error(`Goal refused: ${checked.reason}`);
  const { goal } = checked;
  const emit = (event: AgentEvent) => {
    try {
      input.onEvent?.(event);
    } catch (error) {
      // A broken screen must not stop the run.
      console.error("Agent event listener failed", error);
    }
  };

  const now = computePeriodResult(dataset, dataset.current);
  const features = input.features ?? ALL_FEATURES;
  const strategy = module === "chronos";
  const memory = input.memory ?? NO_MEMORY;
  // The other rooms explain or compare. A refusal must not hide a supplier or change a saved strategy there.
  const { bans, recalled } = strategy
    ? bansFor(memory, [goal, ...(input.followUp ? [...input.followUp.history.map((h) => h.question), input.followUp.question] : [])])
    : { bans: [], recalled: [] };
  const ideas = strategy && features.morph && !bans.includes("promo") ? offerIdeas(dataset) : [];
  const state: RunState = {
    dataset,
    module,
    ingredient,
    now,
    targetProfit: strategy || module === "domino" ? input.targetProfit ?? parseTargetProfit(goal) : null,
    facts: new FactStore([...dataset.recipes.flatMap((r) => [r.product, r.ingredient]), ...ideas.map((i) => i.name)]),
    searchSuppliers: input.searchSuppliers,
    emit,
    plan: [],
    planChanges: 0,
    investigated: false,
    searched: new Set(),
    offers: [],
    branches: new Map(),
    callsLeft: MAX_CALLS,
    textRetried: new Set(),
    failures: new Map(),
    rules: input.rules ?? DEFAULT_RULES,
    spentThisMonth: input.spentThisMonth ?? 0,
    rejected: null,
    inEffect: input.inEffect ?? { changes: [], samples: [], tasks: [] },
    message: input.followUp?.question ?? goal,
    isFollowUp: input.followUp !== undefined,
    bans,
    refusals: strategy ? refusalsFor(memory, dataset.current.end) : [],
    recalledBans: recalled,
    personas: strategy && features.mirror ? personas(dataset) : [],
    offerIdeas: ideas,
    hasSeenIdeas: false,
    makesRecoveryPlan: strategy && features.phoenix,
  };
  const comparison = strategy && ingredient && input.sourceOffers?.length && !input.followUp && !input.revision
    ? addOffers(state, ingredient, input.sourceOffers) : null;
  const messages = openingMessages(dataset, goal, state.targetProfit, now, state, input.report ?? null, comparison);
  if (input.revision && state.targetProfit !== null) messages.push(revisionMessage(state, input.revision));
  if (input.followUp) messages.push(followUpMessage(state, goal, input.followUp));
  const tested = () => [...state.branches.values()].map(({ result, levers }) => ({ ...result, levers }));
  if (input.revision && state.branches.size > 0) emit({ type: "recalculated", tested: tested() });

  const timeout = AbortSignal.timeout(input.timeoutMs ?? TIMEOUT_MS);
  const signal = input.signal ? AbortSignal.any([input.signal, timeout]) : timeout;
  const outOfTime = () => end({ status: "batas_habis", limit: input.signal?.aborted ? "dibatalkan" : "waktu" });
  let calls = 0;

  const end = (ending: Ending): RunResult => {
    const result: RunResult = {
      ...ending,
      calls,
      plan: state.plan,
      tested: tested(),
      offers: state.offers,
      personas: state.personas,
      offerIdeas: state.offerIdeas,
      recovery: recoveryPlan(state),
    };
    emit({ type: "finished", result });
    return result;
  };

  while (calls < MAX_CALLS) {
    const tools = describeTools(openTools(state, calls === MAX_CALLS - 1), module);
    let turn;
    try {
      turn = await withDeadline(model.next({ messages, tools, signal }), signal);
    } catch (error) {
      if (signal.aborted) return outOfTime();
      input.onModelError?.(error);
      return end({ status: "model_gagal" });
    }
    messages.push({ role: "assistant", ...turn });

    if (turn.toolCalls.length === 0) {
      // Talking without acting costs a call too, so it cannot go on forever.
      calls += 1;
      messages.push({ role: "user", content: "Pilih salah satu alat yang tersedia untuk melanjutkan." });
      continue;
    }

    for (const call of turn.toolCalls) {
      if (calls === MAX_CALLS) break;
      const isLastCall = calls === MAX_CALLS - 1;
      calls += 1;
      state.callsLeft = MAX_CALLS - calls;
      emit({ type: "tool_started", tool: call.name });
      const started = performance.now();
      let outcome;
      try {
        outcome = await withDeadline(runTool(state, call, isLastCall, signal), signal);
      } catch (error) {
        if (signal.aborted) return outOfTime();
        throw error;
      }

      if ("error" in outcome) {
        emit({ type: "tool_failed", tool: call.name, ...outcome, ms: elapsed(started) });
      } else {
        emit({ type: "tool_finished", tool: call.name, input: describeInput(call.name, call.arguments), result: outcome.result, ms: elapsed(started) });
        if (outcome.ending) return end(outcome.ending);
      }
      messages.push({
        role: "tool",
        callId: call.id,
        name: call.name,
        content: JSON.stringify("error" in outcome ? { error: outcome.error } : outcome.result),
      });
    }
  }
  return end({ status: "batas_habis", limit: "panggilan" });
}
