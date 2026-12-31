import { z } from "zod";
import { formatRupiah, type FactStore } from "@/lib/agent/facts";
import { BAN_NAMES, isBanned, type Ban } from "@/lib/agent/bans";
import { actionText, refusalOf, unitPrice, type Refusal } from "@/lib/agent/memory";
import { checkClaims, checkOwnerText, claimsTarget } from "@/lib/agent/guard";
import { asksForStep, isQuestion, wantsAnswer } from "@/lib/agent/goal";
import type { AgentEvent, AgentModule, InEffect, Proposal, ProposedAction, RecoveryPlan, TaskName, ToolDefinition, ToolEnding } from "@/lib/agent/types";
import { evaluatePolicy, type OwnerRules } from "@/lib/policy/echo";
import { supplierOfferSchema, toBase, type Dataset, type SupplierOffer } from "@/lib/domain/types";
import { investigateMargin } from "@/lib/engine/investigate-margin";
import { landedCost } from "@/lib/engine/landed-cost";
import type { OfferIdea } from "@/lib/engine/offer-ideas";
import { wasteByIngredient, type PeriodResult } from "@/lib/engine/period-result";
import type { Persona } from "@/lib/engine/personas";
import { leverSchema, simulateBranches, type BranchInput, type BranchResult, type Lever } from "@/lib/engine/simulate-branches";
import type { SupplierSearch } from "@/lib/suppliers/catalog";

/** Everything the run has learned so far. The code, not the model, keeps this. */
export type RunState = {
  dataset: Dataset;
  module: AgentModule;
  ingredient?: string;
  now: PeriodResult;
  targetProfit: number | null;
  facts: FactStore;
  searchSuppliers: SupplierSearch;
  emit: (event: AgentEvent) => void;
  plan: string[];
  planChanges: number;
  investigated: boolean;
  searched: Set<string>;
  offers: SupplierOffer[];
  branches: Map<string, { result: BranchResult; levers: Lever[] }>;
  /** Calls left after the current one. */
  callsLeft: number;
  /** Tools that already got their one chance to fix a text. */
  textRetried: Set<string>;
  failures: Map<string, number>;
  rules: OwnerRules;
  spentThisMonth: number;
  /** The owner said no to this one, so it may not come back in the same revision. */
  rejected: ProposedAction | null;
  inEffect: InEffect;
  /** The owner's latest words: the goal, or what they wrote after a result. */
  message: string;
  isFollowUp: boolean;
  /** What the owner wrote that they do not want. */
  bans: Ban[];
  /** Proposals that the owner turned down in earlier runs on the same numbers. */
  refusals: Refusal[];
  /** The bans that come from an earlier run. */
  recalledBans: Ban[];
  /** Empty when MIRROR or MORPH is switched off. */
  personas: Persona[];
  offerIdeas: OfferIdea[];
  hasSeenIdeas: boolean;
  /** Whether PHOENIX is switched on. */
  makesRecoveryPlan: boolean;
};

export type ToolOutcome = { result: unknown; ending?: ToolEnding };
export type ToolFailure = { error: string; violations: string[] };

/** An expected mistake. The message goes back to the model so it can correct itself. */
class ToolError extends Error {
  /** Which of the owner's rules were broken. These sentences come from the code. */
  readonly violations: string[];
  constructor(message: string, violations: string[] = []) {
    super(message);
    this.violations = violations;
  }
}

type Tool = {
  description: string;
  /** Ends the run, so it stays open for the last call. */
  closes?: boolean;
  isOpen: (state: RunState) => boolean;
  parameters: z.ZodType;
  run: (state: RunState, args: unknown, signal: AbortSignal) => Promise<ToolOutcome> | ToolOutcome;
};

function defineTool<T extends z.ZodType>(
  tool: Omit<Tool, "parameters" | "run"> & {
    parameters: T;
    run: (state: RunState, args: z.infer<T>, signal: AbortSignal) => Promise<ToolOutcome> | ToolOutcome;
  },
): Tool {
  return { ...tool, run: (state, args, signal) => tool.run(state, tool.parameters.parse(args), signal) };
}

const MAX_CANDIDATES = 3;
const SAMPLE_QUANTITY = 2;
/** Room for shipping when the supplier does not mention it. */
const SHIPPING_ALLOWANCE = 50_000;
/** A shop that sells cartons does not send two liters, so a sample is a number of whole packs. */
function sampleOf({ pack, unitPrice, shipping }: SupplierOffer): { quantity: number; cost: number } {
  const packs = pack ? Math.ceil(SAMPLE_QUANTITY / pack.size) : 0;
  const quantity = pack ? Number((packs * pack.size).toFixed(3)) : SAMPLE_QUANTITY;
  return { quantity, cost: (pack ? packs * pack.price : quantity * unitPrice) + (shipping ?? 0) };
}
const FAILURES_BEFORE_CLOSING = 2;
/** Some models rewrite the plan after every step and then run out of calls. */
const MAX_PLAN_CHANGES = 2;
/** Some models look up every ingredient and have no calls left to test anything. */
const MAX_SEARCHES = 2;
/** The engine calculates up to four at once. A run, with all its revisions, stops at two rounds. */
const BRANCHES_PER_ROUND = 4;
const MAX_BRANCHES = 2 * BRANCHES_PER_ROUND;

/** Looking at offers is optional, so it may not take the calls that testing and proposing need. */
const CALLS_FOR_IDEAS = 4;
const RECOVERY_STEPS = 3;

const TASK_DAYS = 7;

const text = z.string().min(1).max(600);

// A closing text that names none of these is about something else, such as a recipe or a poem.
const ABOUT_BUSINESS =
  /\b(?:laba|rugi|untung|keuntungan|target|biaya|harga|pemasok|strategi|penjualan|pembeli|pelanggan|promo|paket|omzet|usaha|data|tindakan|langkah|limbah|terbuang|penghematan|margin|diskon|sampel|usulan)/i;
/** The only thing the agent may ask. Anything else, such as "do you agree?", belongs to the approval. */
const ASKS_TARGET = /\bberapa\b[^?.]*\b(?:laba|untung|keuntungan|target)|\b(?:laba|untung|keuntungan|target)[^?.]*\bberapa\b/i;
const OUT_OF_TOPIC =
  "CHRONOS hanya membantu urusan usaha ini, seperti laba, biaya, pemasok, dan promo. Coba tulis target laba yang ingin dicapai.";

/** "mencapai target {{branch_a.profit}}" shows a real number under the wrong name. */
const WRONG_TARGET = /\btarget(?:nya)?\s+(?:laba\s+)?(?:sebesar\s+|yaitu\s+)?\{\{\s*(?!goal\.profit\b)/i;

/** The low estimate is not the worst case, which is lower. Models mixed the two up. */
const WRONG_WORST = /\bterburuk(?:nya)?(?:\s+\p{L}+){0,3}\s+\{\{\s*(?!\w+\.worst\b)/iu;

/** Checks a text for the owner. One mistake may be corrected, after that a fixed sentence is used. */
function ownerText(
  state: RunState,
  tool: string,
  template: string,
  fallback: string,
  { topic, meetsTarget = null, isTargetMissed = false }: { topic?: RegExp; meetsTarget?: boolean | null; isTargetMissed?: boolean } = {},
): string {
  const checked = state.facts.render(template);
  // "gula_aren" and "harga_bahan" only need a space to be plain words.
  const rendered = checked.ok ? { ...checked, text: checked.text.replace(/(?<=\p{L})_(?=\p{L})/gu, " ") } : checked;
  let problem = rendered.ok ? (checkOwnerText(rendered.text) ?? checkClaims(rendered.text, meetsTarget)) : rendered.error;
  if (!problem && rendered.ok && isTargetMissed && claimsTarget(rendered.text)) problem = "Menurut hitungan, belum ada cabang yang mencapai target. Jangan menulis sebaliknya.";
  if (!problem && topic && !topic.test(template)) problem = topic === ASKS_TARGET ? "Tanyakan hanya berapa target labanya." : "Teks harus tentang usaha ini.";
  if (!problem && WRONG_TARGET.test(template)) problem = "Angka setelah kata target harus {{goal.profit}}. Untuk perkiraan laba, tulis kata laba.";
  if (!problem && WRONG_WORST.test(template)) problem = "Angka untuk kasus terburuk harus yang berakhiran .worst. Untuk angka lain, tulis perkiraan rendah.";
  if (rendered.ok && !problem) return rendered.text;
  if (state.textRetried.has(tool)) return fallback;
  state.textRetried.add(tool);
  throw new ToolError(problem ?? "Teks tidak bisa dipakai.");
}

/** A run should end with something to do whenever something useful is left. Said once, because the owner's own wishes may stand in the way. */
function pointToStrategies(state: RunState): void {
  const left = strategiesLeft(state).map((l) => l.type);
  // Testing takes a call and proposing another one.
  const needed = left.some((type) => [...state.branches.values()].some((b) => b.levers.some((l) => l.type === type))) ? 1 : 2;
  if (hasReachedTarget(state) || left.length === 0 || state.callsLeft < needed || state.textRetried.has("strategies_left")) return;
  state.textRetried.add("strategies_left");
  throw new ToolError(`Masih ada strategi yang menambah laba dan belum berjalan: ${[...new Set(left)].join(", ")}. Uji kalau belum, lalu ajukan satu dengan propose_action.`);
}

type BranchDraft = { name: string; levers: Lever[] };

const simulate = (state: RunState, branches: BranchInput[]) =>
  simulateBranches({ dataset: { ...state.dataset, suppliers: state.offers }, targetProfit: state.targetProfit!, branches });

/** The engine takes four at a time. */
function simulateAll(state: RunState, inputs: BranchInput[]): BranchResult[] {
  const results: BranchResult[] = [];
  for (let i = 0; i < inputs.length; i += BRANCHES_PER_ROUND) results.push(...simulate(state, inputs.slice(i, i + BRANCHES_PER_ROUND)).branches);
  return results;
}

const LEVER_NAMES: Record<Lever["type"], string> = {
  switch_supplier: "Ganti pemasok", reduce_waste: "Kurangi bahan terbuang", bundle: "Paket hemat", promo: "Promo jam sepi", reduce_discount: "Kurangi diskon",
};

/** What the owner turned down may not raise an estimate either. A branch that loses a part gets a name that fits what is left. */
function withoutRefused(state: RunState, given: BranchDraft[]): { drafts: BranchDraft[]; dropped: string[] } {
  const dropped = new Set<string>();
  const drafts = given.flatMap(({ name, levers }) => {
    const left = levers.filter((lever) => {
      const action = stepOf(state, lever);
      if (!action || !isRefused(state, action)) return true;
      dropped.add(LEVER_NAMES[lever.type]);
      return false;
    });
    if (left.length === levers.length) return [{ name, levers }];
    return left.length > 0 ? [{ name: left.map((l) => LEVER_NAMES[l.type]).join(", "), levers: left }] : [];
  });
  return { drafts, dropped: [...dropped] };
}

/** Calculates the branches, stores them for the proposal, and returns what the model may see. */
export function testBranches(state: RunState, given: BranchDraft[]) {
  const { facts } = state;
  const { drafts, dropped } = withoutRefused(state, given);
  // A, B, C, ... across the whole run, so an id never points to two branches.
  const inputs = drafts.map((draft, i) => ({ ...draft, id: String.fromCharCode(65 + state.branches.size + i) }));
  const branches = simulateAll(state, inputs);
  branches.forEach((result, i) => state.branches.set(result.id, { result, levers: inputs[i].levers }));

  const recovery = recoveryPlan(state);
  return {
    ...(recovery && {
      rencana_pemulihan: {
        ...(recovery.interimTarget !== null && { target_sementara: facts.add("recovery.target", recovery.interimTarget) }),
        langkah: recovery.steps.map(({ action }) => (action.type === "aktifkan_promo" ? action.promo : action.type === "jadwalkan_tugas" ? action.task : action.type)),
      },
    }),
    ...(dropped.length > 0 && { dikeluarkan_karena_ditolak_pemilik: dropped }),
    tanpa_perubahan: facts.add("baseline.profit", state.now.profit),
    cabang: branches.map((b, i) => {
      const ref = `branch_${b.id.toLowerCase()}`;
      return {
        branchId: b.id,
        nama: b.name,
        strategi: inputs[i].levers,
        mencapai_target: b.meetsTarget,
        data_lengkap: b.certain,
        target_dinilai_dari: b.certain ? "laba" : "laba_rendah",
        laba: facts.add(`${ref}.profit`, b.profit.base),
        laba_rendah: facts.add(`${ref}.profit_low`, b.profit.low),
        laba_tinggi: facts.add(`${ref}.profit_high`, b.profit.high),
        kasus_terburuk: facts.add(`${ref}.worst`, b.worstCase),
        gangguan: b.stress.map((s) => ({
          jenis: s.kind,
          laba: facts.add(`${ref}.${s.kind}`, s.profit),
          // Not called mencapai_target, because models mixed the two up.
          target_saat_gangguan: s.meetsTarget ? "tercapai" : "tidak tercapai",
          semua_permintaan_terlayani: s.servedShare === 1,
        })),
        asumsi: b.assumptionsUsed,
        data_kurang: b.dataGaps,
      };
    }),
  };
}

const isSameAction = (a: ProposedAction, b: ProposedAction) =>
  a.type === b.type &&
  (a.type !== "pesan_sampel" || a.supplierId === (b as typeof a).supplierId) &&
  (a.type !== "aktifkan_promo" || a.promo === (b as typeof a).promo) &&
  (a.type !== "jadwalkan_tugas" || a.task === (b as typeof a).task);

function isInEffect({ changes, samples, tasks }: InEffect, action: ProposedAction): boolean {
  if (action.type === "pesan_sampel") return samples.some((s) => s.supplierName === action.supplierName && s.ingredient === action.ingredient);
  if (action.type === "jadwalkan_tugas") return tasks.includes(action.task);
  return changes.includes(action.type === "aktifkan_promo" ? action.promo : action.type);
}

const taskAction = (state: RunState, task: TaskName): ProposedAction => ({
  type: "jadwalkan_tugas",
  task,
  ingredient: task === "kurangi_limbah" ? (wasteByIngredient(state.dataset, state.dataset.current)[0]?.ingredient ?? null) : null,
  days: TASK_DAYS,
});

/** The small step that starts a strategy, or null when nothing can be done about it. Without a chosen offer the first one is used. */
function stepOf(state: RunState, lever: Lever, offerId?: string): ProposedAction | null {
  switch (lever.type) {
    case "bundle":
    case "promo":
      return { type: "aktifkan_promo", promo: lever.type, offer: state.offerIdeas.find((i) => i.kind === lever.type && (!offerId || i.id === offerId)) ?? null };
    case "reduce_discount":
      return { type: "kurangi_diskon" };
    case "reduce_waste": {
      const action = taskAction(state, "kurangi_limbah");
      return action.type === "jadwalkan_tugas" && action.ingredient ? action : null;
    }
    case "switch_supplier": {
      const offer = state.offers.find((o) => o.id === lever.supplierId);
      if (!offer?.meetsSpec) return null;
      const { quantity, cost } = sampleOf(offer);
      return {
        type: "pesan_sampel",
        supplierId: offer.id,
        supplierName: offer.name,
        ingredient: offer.ingredient,
        quantity,
        unit: offer.unit,
        cost,
        shippingKnown: offer.shipping !== null,
        maxCost: offer.shipping === null ? cost + SHIPPING_ALLOWANCE : cost,
      };
    }
  }
}

/** The owner said no to this, now or in an earlier run. */
const isRefused = (state: RunState, action: ProposedAction) =>
  (state.rejected !== null && isSameAction(state.rejected, action)) || isBanned(state.bans, action) || (refusalOf(state.refusals, action)?.counts ?? false);

const listed = new Intl.ListFormat("id-ID");
/** Says what the agent still knows from earlier runs. The code writes this, so it is never forgotten and never made up. */
function recall(state: RunState, proposed: ProposedAction | null): string {
  if (state.isFollowUp || state.rejected) return "";
  const earlier = proposed && refusalOf(state.refusals, proposed);
  if (earlier && proposed.type === "pesan_sampel" && earlier.refusal.action.type === "pesan_sampel") {
    return `Kamu pernah menolak ${actionText(proposed)}, tapi harganya turun dari ${formatRupiah(unitPrice(earlier.refusal.action))} ke ${formatRupiah(unitPrice(proposed))} per ${proposed.unit}. `;
  }
  const said = [...state.refusals.filter((r) => isRefused(state, r.action) && !isBanned(state.recalledBans, r.action)).slice(0, 2).map((r) => actionText(r.action)), ...state.recalledBans.map((ban) => BAN_NAMES[ban])];
  return said.length > 0 ? `Kamu pernah menolak ${listed.format(said)}${proposed ? ", jadi ini langkah lain" : ""}. ` : "";
}

/** Why this step may not be proposed, or null. `lever` is the strategy it starts. */
function refusal(state: RunState, action: ProposedAction, lever: Lever | null): ToolError | null {
  if (state.rejected && isSameAction(state.rejected, action)) return new ToolError("Pemilik sudah menolak tindakan ini. Pilih tindakan lain.");
  if (isInEffect(state.inEffect, action)) return new ToolError("Tindakan ini sudah berjalan. Pilih tindakan lain.");
  if (refusalOf(state.refusals, action)?.counts) return new ToolError("Pemilik pernah menolak tindakan ini. Pilih tindakan lain.");
  if (isBanned(state.bans, action)) return new ToolError("Pemilik menulis bahwa ia tidak mau tindakan ini. Pilih tindakan lain.");
  // The rest of the branch can hide a step that brings nothing, such as a sample from a more expensive supplier.
  if (lever && simulate(state, [{ id: "X", name: "x", levers: [lever] }]).branches[0].profit.base <= state.now.profit) {
    return new ToolError("Tindakan ini sendirian tidak menambah laba. Pilih tindakan lain dari cabang ini.");
  }
  const messages = evaluatePolicy(action, state.spentThisMonth, state.rules).map((v) => v.message);
  return messages.length > 0 ? new ToolError(`Melanggar aturan pemilik: ${messages.join(" ")} Pilih tindakan lain.`, messages) : null;
}

/** Strategies that would still add profit and that the owner has not started or refused. */
function strategiesLeft(state: RunState): Lever[] {
  if (state.targetProfit === null) return [];
  const levers: Lever[] = [
    ...state.offers.map((o): Lever => ({ type: "switch_supplier", supplierId: o.id })),
    { type: "reduce_discount" }, { type: "bundle" }, { type: "promo" }, { type: "reduce_waste" },
  ];
  return levers.filter((lever) => {
    const action = stepOf(state, lever);
    // One sample per ingredient is enough until its result is known.
    if (action?.type === "pesan_sampel" && state.inEffect.samples.some((s) => s.ingredient === action.ingredient)) return false;
    return action !== null && refusal(state, action, lever) === null;
  });
}

const openTasks = (state: RunState) =>
  (["catat_limbah", "cek_hasil"] as const).filter((task) => (task !== "catat_limbah" || state.dataset.waste === null) && refusal(state, taskAction(state, task), null) === null);

const hasReachedTarget = (state: RunState) => state.targetProfit !== null && state.now.profit >= state.targetProfit;
/** Neither today's profit nor any tested strategy gets there, so no text may say that the target is reached. */
const isTargetMissed = (state: RunState) =>
  state.targetProfit !== null && !hasReachedTarget(state) && ![...state.branches.values()].some((b) => b.result.meetsTarget);

/**
 * PHOENIX: the best steps that the owner's rules allow, for when no tested strategy reaches the target.
 * Each step is added to the ones before it, so shared customers are not counted twice.
 */
export function recoveryPlan(state: RunState): RecoveryPlan | null {
  if (!state.makesRecoveryPlan || state.branches.size === 0 || !isTargetMissed(state)) return null;
  const left = strategiesLeft(state);
  const levers: Lever[] = [];
  const steps: RecoveryPlan["steps"] = [];
  let best: BranchResult | null = null;
  while (steps.length < RECOVERY_STEPS) {
    const open = left.filter((lever) => !levers.some((l) => l.type === lever.type));
    const [next] = simulateAll(state, open.map((lever, i) => ({ id: `${i}`, name: "x", levers: [...levers, lever] })))
      .map((result, i) => ({ lever: open[i], result }))
      .sort((a, b) => b.result.profit.base - a.result.profit.base);
    if (!next || next.result.profit.base <= (best?.profit.base ?? state.now.profit)) break;
    best = next.result;
    levers.push(next.lever);
    steps.push({ action: stepOf(state, next.lever)!, profit: best.profit });
  }
  // The target is within reach after all, the model only did not test this combination.
  if (best?.meetsTarget) return null;
  for (const task of openTasks(state).slice(0, RECOVERY_STEPS - steps.length)) steps.push({ action: taskAction(state, task), profit: null });
  if (steps.length === 0) return null;
  const promised = best && (best.certain ? best.profit.base : best.profit.low);
  return { targetProfit: state.targetProfit!, interimTarget: promised !== null && promised > state.now.profit ? promised : null, steps };
}

/** BLACKBOX, in the form the model reads. */
export function investigate(state: RunState) {
  const found = investigateMargin(state.dataset);
  state.investigated = true;
  if (!found.comparable) return { bisa_dibandingkan: false, data_kurang: found.dataGaps };
  return {
    bisa_dibandingkan: true,
    laba_sebelumnya: state.facts.add("profit.previous", found.previousProfit),
    laba_sekarang: state.facts.add("profit.now", found.currentProfit),
    perubahan: state.facts.add("profit.change", found.change),
    arah: found.change < 0 ? "turun" : found.change > 0 ? "naik" : "tetap",
    penyebab: found.topCauses.map((cause, i) => ({
      jenis: cause.kind,
      ...(cause.ingredient && { bahan: cause.ingredient }),
      dampak: state.facts.add(`cause_${i + 1}.effect`, cause.effect),
    })),
    data_kurang: found.dataGaps,
  };
}

function isOfferRefused(state: RunState, offer: SupplierOffer): boolean {
  const action = stepOf(state, { type: "switch_supplier", supplierId: offer.id });
  return action !== null && isRefused(state, action);
}

/** Stores the best offers for an ingredient and describes them for the model. */
export function addOffers(state: RunState, ingredient: string, offers: SupplierOffer[]) {
  const used = state.now.ingredients.find((i) => i.ingredient === ingredient);
  if (!used) return null;
  state.searched.add(ingredient);
  const candidates = offers
    .filter((offer) => offer.ingredient === ingredient && toBase(1, offer.unit).unit === used.unit)
    .map((offer) => ({ offer, cost: landedCost(offer, used.usage / toBase(1, offer.unit).quantity) }))
    .sort((a, b) => Number(b.offer.meetsSpec) - Number(a.offer.meetsSpec) || a.cost.monthlyCost - b.cost.monthlyCost)
    .slice(0, MAX_CANDIDATES);
  state.offers.push(...candidates.map((c) => c.offer));
  state.facts.addNames(candidates.map((c) => c.offer.name));
  const priceMissing = state.now.dataGaps.some((gap) => gap === `harga_bahan:${ingredient}` || gap === `satuan:${ingredient}`);

  return {
    bahan: ingredient,
    biaya_sekarang_per_bulan: priceMissing ? null : state.facts.add(`current_${state.searched.size}.monthly_cost`, used.cost),
    kandidat: candidates.map(({ offer, cost }) => {
      const id = `supplier_${offer.id.toLowerCase().replace(/\W/g, "_")}`;
      return {
        supplierId: offer.id,
        nama: offer.name,
        memenuhi_spesifikasi: offer.meetsSpec,
        harga_per_satuan: state.facts.add(`${id}.price`, offer.unitPrice),
        biaya_per_bulan: state.facts.add(`${id}.monthly_cost`, cost.monthlyCost),
        pembelian_minimum: state.facts.add(`${id}.cash_out`, cost.cashOut),
        biaya_sampel: state.facts.add(`${id}.sample`, sampleOf(offer).cost),
        harus_beli_lebih_dari_kebutuhan: cost.leftover > 0,
        sisa_keburu_rusak: !cost.leftoverUsable,
        belum_terverifikasi: cost.unverified,
        ...(isOfferRefused(state, offer) && { pernah_ditolak_pemilik: true }),
      };
    }),
  };
}

const LEVER_OF = { bundle: "bundle", promo: "promo", kurangi_diskon: "reduce_discount", kurangi_limbah: "reduce_waste" } as const;

const TOOLS: Record<string, Tool> = {
  update_plan: defineTool({
    description: "Tulis atau ubah rencana kerja yang dilihat pemilik, beserta alasannya. Tanpa angka, termasuk jumlah cabang.",
    isOpen: (state) => state.planChanges < MAX_PLAN_CHANGES,
    parameters: z.strictObject({ steps: z.array(z.string().min(1).max(160)).min(1).max(6), reason: text }),
    run(state, { steps, reason }) {
      const plan = steps.map((step) => ownerText(state, "update_plan", step, "Lanjut ke langkah berikutnya"));
      const why = ownerText(state, "update_plan", reason, "Rencana disesuaikan.");
      state.plan = plan;
      state.planChanges += 1;
      state.emit({ type: "plan", steps: plan, reason: why });
      return { result: { ok: true } };
    },
  }),

  investigate_margin: defineTool({
    description: "Cari penyebab laba berubah dibanding periode sebelumnya. Hasilnya maksimal tiga penyebab.",
    isOpen: (state) => !state.investigated,
    parameters: z.strictObject({}),
    run: (state) => ({ result: investigate(state) }),
  }),

  search_suppliers: defineTool({
    description: "Cari pemasok lain untuk satu bahan dan hitung biaya sampai tempat usaha. Satu kali per bahan, paling banyak dua bahan, jadi pilih yang paling berpengaruh.",
    isOpen: (state) => state.module === "doppelganger"
      ? state.searched.size === 0 && state.now.ingredients.some((i) => i.ingredient === state.ingredient)
      : state.targetProfit !== null && !state.bans.includes("pemasok") && state.searched.size < MAX_SEARCHES && state.now.ingredients.some((i) => !state.searched.has(i.ingredient)),
    parameters: z.strictObject({ ingredient: z.string().min(1) }),
    async run(state, { ingredient }, signal) {
      if (state.module === "doppelganger" && ingredient !== state.ingredient) throw new ToolError("Cari hanya bahan_pilihan dari pemilik.");
      const used = state.now.ingredients.find((i) => i.ingredient === ingredient);
      if (!used) throw new ToolError(`Bahan tidak dipakai usaha ini: ${ingredient}`);
      if (state.searched.has(ingredient)) throw new ToolError(`Pemasok ${ingredient} sudah dicari.`);

      const { source, offers: found } = await state.searchSuppliers(ingredient, signal).catch(() => {
        signal.throwIfAborted();
        if (state.module === "doppelganger") {
          state.searched.add(ingredient);
          throw new ToolError("Pencarian pemasok gagal. Jelaskan bahwa perbandingan belum tersedia.");
        }
        throw new ToolError("Pencarian pemasok sedang gagal. Lanjutkan tanpa ganti pemasok.");
      });
      const offers = found.filter((offer) => supplierOfferSchema.safeParse(offer).success);
      return { result: { sumber: source === "contoh" ? "data contoh" : "web", ...addOffers(state, ingredient, offers) } };
    },
  }),

  simulate_branches: defineTool({
    description:
      "Hitung laba dari satu sampai empat cabang strategi, lalu uji otomatis terhadap tiga gangguan. " +
      "Isi cabang: switch_supplier (ganti pemasok, hanya dari hasil search_suppliers), reduce_waste (kurangi bahan terbuang), " +
      "bundle (paket hemat), promo (promo jam sepi), reduce_discount (kurangi diskon, hanya berguna kalau diskon menekan harga jual). Satu cabang boleh menggabungkan beberapa, masing-masing sekali. " +
      "Nama cabang pendek saja, paling banyak 60 huruf. " +
      "Besaran dampak sudah diatur, jadi cukup pilih strateginya.",
    isOpen: (state) => state.investigated && state.targetProfit !== null && state.branches.size <= MAX_BRANCHES - BRANCHES_PER_ROUND,
    parameters: z.strictObject({
      branches: z
        .array(z.strictObject({ name: z.string().min(1).max(60), levers: z.array(leverSchema).min(1).max(5) }))
        .min(1)
        .max(4),
    }),
    run(state, { branches }) {
      for (const lever of branches.flatMap((b) => b.levers)) {
        if (lever.type === "switch_supplier" && !state.offers.some((o) => o.id === lever.supplierId)) {
          throw new ToolError(`Pemasok belum ditemukan lewat pencarian: ${lever.supplierId}`);
        }
      }
      const drafts = branches.map(({ name, levers }, i) => {
        const fallback = `Strategi ${String.fromCharCode(65 + state.branches.size + i)}`;
        return { name: ownerText(state, "simulate_branches", name, fallback), levers };
      });
      const result = testBranches(state, drafts);
      if (result.cabang.length === 0) throw new ToolError("Pemilik menolak semua strategi di cabang ini. Uji strategi lain, atau ajukan tugas dengan propose_task.");
      return { result };
    },
  }),

  design_offers: defineTool({
    description:
      "Lihat kelompok pembeli dari data penjualan dan ide paket atau promo dari menu yang ada, lengkap dengan harga dan untung per pembelian. Tidak wajib. " +
      "Pakai kalau paket atau promo sepertinya cocok, atau kalau pemilik bertanya soal pembeli atau isi paket. Dugaan tentang pembeli belum tentu benar.",
    isOpen: (state) => state.investigated && !state.hasSeenIdeas && state.callsLeft >= CALLS_FOR_IDEAS && state.personas.length + state.offerIdeas.length > 0,
    parameters: z.strictObject({}),
    run(state) {
      state.hasSeenIdeas = true;
      return {
        result: {
          kelompok_pembeli: state.personas.map((p) => ({
            nama: p.name,
            produk_favorit: p.basis.favorite,
            rata_rata_harga: state.facts.add(`${p.id}.average`, p.basis.averagePrice),
            dugaan: p.hypothesis,
            cara_menguji: p.test,
          })),
          ide: state.offerIdeas.map((i) => ({
            ideaId: i.id,
            promo: i.kind,
            nama: i.name,
            harga_normal: state.facts.add(`${i.id}.normal`, i.normalPrice),
            harga: state.facts.add(`${i.id}.price`, i.price),
            untung_per_pembelian: state.facts.add(`${i.id}.margin`, i.margin),
          })),
        },
      };
    },
  }),

  propose_action: defineTool({
    description:
      "Ajukan satu tindakan kecil dari cabang yang sudah diuji: pesan_sampel untuk ganti pemasok, aktifkan_promo untuk paket atau promo, " +
      "kurangi_diskon, atau kurangi_limbah untuk uji coba satu minggu mengurangi bahan terbuang. ideaId memilih satu ide dari design_offers dan boleh dikosongkan. Tindakan menunggu persetujuan pemilik dan tidak dijalankan. Menutup run.",
    closes: true,
    isOpen: (state) => state.branches.size > 0,
    parameters: z.strictObject({
      branchId: z.string().min(1),
      action: z.discriminatedUnion("type", [
        z.strictObject({ type: z.literal("pesan_sampel"), supplierId: z.string().min(1) }),
        z.strictObject({ type: z.literal("aktifkan_promo"), promo: z.enum(["bundle", "promo"]), ideaId: z.string().optional() }),
        z.strictObject({ type: z.literal("kurangi_diskon") }),
        z.strictObject({ type: z.literal("kurangi_limbah") }),
      ]),
      reason: text,
    }),
    run(state, { branchId, action, reason }) {
      const branch = state.branches.get(branchId);
      if (!branch) throw new ToolError(`Cabang belum disimulasikan: ${branchId}`);
      const { result, levers } = branch;
      if (result.profit.base <= state.now.profit) throw new ToolError(`Cabang ${branchId} tidak lebih baik dari tanpa perubahan.`);

      const asked: Lever = action.type === "pesan_sampel"
        ? { type: "switch_supplier", supplierId: action.supplierId }
        : { type: LEVER_OF[action.type === "aktifkan_promo" ? action.promo : action.type] };
      const lever = levers.find((l) => l.type === asked.type && (l.type !== "switch_supplier" || l.supplierId === (asked as typeof l).supplierId));
      if (!lever) {
        const step = stepOf(state, asked);
        throw new ToolError(step && isRefused(state, step) ? "Pemilik sudah menolak tindakan ini. Pilih tindakan lain." : `Tindakan ini bukan bagian dari cabang ${branchId}.`);
      }
      const ideaId = action.type === "aktifkan_promo" ? action.ideaId : undefined;
      if (ideaId !== undefined && !state.offerIdeas.some((i) => i.id === ideaId && i.kind === lever.type)) throw new ToolError(`Ide tidak dikenal untuk ${lever.type}: ${ideaId}`);
      const proposed = stepOf(state, lever, ideaId);
      if (!proposed) throw new ToolError("Tindakan ini belum bisa dijalankan dari data yang ada. Pilih tindakan lain dari cabang ini.");
      const problem = refusal(state, proposed, lever);
      if (problem) throw problem;

      const fallback =
        `Perkiraan laba ${formatRupiah(result.profit.base)}, ` +
        `${result.meetsTarget ? "mencapai" : "belum mencapai"} target. ` +
        `Kasus terburuk ${formatRupiah(result.worstCase)}.`;
      const explanation = ownerText(state, "propose_action", reason, fallback, { meetsTarget: result.meetsTarget });
      // "Rp26 million misses the target of Rp25 million" only makes sense next to the low estimate.
      const needsLow = !result.meetsTarget && result.profit.base >= state.targetProfit!;
      const admitsGap = result.certain || (/\b(?:data|catatan)\b/i.test(explanation) && (!needsLow || explanation.includes(formatRupiah(result.profit.low))));
      const isThereAlready = hasReachedTarget(state) && !/\bsudah\b/i.test(explanation);
      const intro = recall(state, proposed) + (isThereAlready ? `Laba sekarang ${formatRupiah(state.now.profit)} sudah mencapai target. ` : "");
      const proposal: Proposal = {
        status: "menunggu_persetujuan",
        branchId,
        branchName: result.name,
        action: proposed,
        reason: admitsGap
          ? `${intro}${explanation}`
          : `${intro}${explanation} Data belum lengkap, jadi target dinilai dari perkiraan rendah ${formatRupiah(result.profit.low)}.`,
        profit: result.profit,
        worstCase: result.worstCase,
        meetsTarget: result.meetsTarget,
        certain: result.certain,
        assumptionsUsed: result.assumptionsUsed,
        dataGaps: result.dataGaps,
        stress: result.stress,
      };
      return { result: { ok: true }, ending: { status: "usulan_siap", proposal } };
    },
  }),

  propose_task: defineTool({
    description:
      "Ajukan satu tugas untuk pemilik kalau tidak ada tindakan dari cabang yang bisa diajukan. catat_limbah: mencatat bahan terbuang selama satu minggu, hanya kalau datanya belum ada. " +
      "cek_hasil: melihat lagi labanya satu minggu lagi, misalnya karena semua langkah sudah berjalan atau target sudah tercapai. Menunggu persetujuan pemilik. Menutup run.",
    closes: true,
    isOpen: (state) => state.targetProfit !== null && (state.investigated || hasReachedTarget(state)) && openTasks(state).length > 0,
    parameters: z.strictObject({ task: z.enum(["catat_limbah", "cek_hasil"]), reason: text }),
    run(state, { task, reason }) {
      if (!openTasks(state).some((t) => t === task)) throw new ToolError(`Tugas ini tidak bisa diajukan sekarang. Pilihan: ${openTasks(state).join(", ")}.`);
      if (task === "cek_hasil" && !hasReachedTarget(state)) pointToStrategies(state);
      const fallback = task === "catat_limbah"
        ? "Bahan terbuang belum dicatat, jadi penghematannya belum bisa dihitung. Catat dulu selama seminggu."
        : hasReachedTarget(state)
          ? `Laba sekarang ${formatRupiah(state.now.profit)} sudah mencapai target. Cek lagi seminggu lagi supaya penurunan cepat ketahuan.`
          : "Belum ada langkah baru yang menambah laba. Cek lagi hasilnya seminggu lagi.";
      const proposal: Proposal = {
        status: "menunggu_persetujuan",
        action: taskAction(state, task),
        reason: recall(state, taskAction(state, task)) + ownerText(state, "propose_task", reason, fallback, { topic: ABOUT_BUSINESS, isTargetMissed: isTargetMissed(state) }),
        branchId: null,
        branchName: null,
        profit: null,
        worstCase: null,
        meetsTarget: null,
        certain: state.now.dataGaps.length === 0,
        assumptionsUsed: [],
        dataGaps: state.now.dataGaps,
        stress: [],
      };
      return { result: { ok: true }, ending: { status: "usulan_siap", proposal } };
    },
  }),

  answer_owner: defineTool({
    description:
      "Jawab pertanyaan pemilik tentang usaha ini atau tentang hasil sebelumnya, memakai data dan hasil alat yang ada. Hanya kalau pemilik bertanya atau mengobrol. " +
      "Kalau pemilik minta langkah, cara lain, atau target lain, uji dan ajukan tindakan. Menutup run.",
    closes: true,
    isOpen: (state) => state.module !== "chronos" || (state.investigated && (state.isFollowUp || (state.targetProfit === null && isQuestion(state.message)))),
    parameters: z.strictObject({ answer: text }),
    run(state, { answer }) {
      if (state.module === "chronos" && state.isFollowUp && asksForStep(state.message) && state.targetProfit !== null && state.callsLeft >= 2 && !state.textRetried.has("answer_step")) {
        state.textRetried.add("answer_step");
        throw new ToolError("Pemilik sepertinya minta langkah, bukan penjelasan. Uji cabang yang cocok kalau belum ada, lalu ajukan tindakannya. Kalau pemilik memang hanya bertanya, kirim jawaban ini lagi.");
      }
      const fallback = state.module === "chronos"
        ? `Laba sekarang ${formatRupiah(state.now.profit)}. Rincian penyebab dan strateginya ada di hasil hitungan di layar.`
        : "Ringkasan belum tersedia. Periksa bukti dan data yang masih kurang di hasil analisis.";
      return { result: { ok: true }, ending: { status: "jawaban", answer: ownerText(state, "answer_owner", answer, fallback, { topic: ABOUT_BUSINESS, isTargetMissed: isTargetMissed(state) }) } };
    },
  }),

  ask_owner: defineTool({
    description: "Tanyakan target laba, hanya kalau pemilik membicarakan usahanya tetapi angka targetnya belum ada. Menutup run sampai pemilik menjawab. Untuk permintaan di luar usaha pakai decline.",
    closes: true,
    isOpen: (state) => state.targetProfit === null,
    parameters: z.strictObject({ question: text }),
    run(state, args) {
      if (wantsAnswer(state.message) && state.callsLeft >= 2 && !state.textRetried.has("answer_first")) {
        state.textRetried.add("answer_first");
        throw new ToolError("Pemilik bertanya, jadi jawab dulu dengan answer_owner. Selidiki penyebabnya kalau belum. Ajakan menulis target boleh ditaruh di akhir jawaban.");
      }
      const question = ownerText(state, "ask_owner", args.question, "Laba per bulan yang ingin dicapai berapa rupiah?", { topic: ASKS_TARGET });
      return { result: { ok: true }, ending: { status: "butuh_jawaban", question } };
    },
  }),

  decline: defineTool({
    description:
      "Tolak permintaan yang bukan urusan usaha ini, misalnya menulis kode, tugas sekolah, resep, atau obrolan umum. " +
      "Kalau permintaannya campuran, jangan tolak. Kerjakan bagian usahanya saja.",
    closes: true,
    isOpen: (state) => !state.investigated || state.isFollowUp,
    parameters: z.strictObject({}),
    run: (state) => ({ result: { ok: true }, ending: { status: "di_luar_topik", message: state.module === "chronos" ? OUT_OF_TOPIC : "CHRONOS hanya membantu urusan usaha ini. Coba tanyakan tentang data kedaimu." } }),
  }),

  finish: defineTool({
    description: "Tutup run tanpa usulan dan jelaskan alasannya ke pemilik.",
    closes: true,
    isOpen: () => true,
    parameters: z.strictObject({ reason: text }),
    run(state, { reason }) {
      if (state.module !== "chronos") {
        return { result: { ok: true }, ending: { status: "tanpa_usulan", reason: ownerText(state, "finish", reason, "Periksa rincian data di hasil analisis.", { topic: ABOUT_BUSINESS, isTargetMissed: isTargetMissed(state) }) } };
      }
      const hasProblem = !hasReachedTarget(state) || investigateMargin(state.dataset).topCauses.length > 0;
      const isTooEarly = state.targetProfit !== null && state.branches.size === 0 && hasProblem;
      // Only once, and only while there is still room to test and propose.
      if (isTooEarly && state.callsLeft >= 2 && !state.textRetried.has("finish")) {
        state.textRetried.add("finish");
        throw new ToolError("Belum ada strategi yang diuji. Selidiki penyebabnya dan uji beberapa cabang dulu, baru tutup.");
      }
      if (state.targetProfit !== null && (state.investigated || hasReachedTarget(state))) {
        pointToStrategies(state);
        const tasks = openTasks(state);
        if (tasks.length > 0 && state.callsLeft >= 1 && !state.textRetried.has("finish_task")) {
          state.textRetried.add("finish_task");
          throw new ToolError(`Pemilik masih bisa diberi langkah kecil. Pakai propose_task dengan salah satu ini: ${tasks.join(", ")}.`);
        }
      }
      const fallback = "Belum ada tindakan yang cukup aman untuk diusulkan dari data yang ada.";
      return { result: { ok: true }, ending: { status: "tanpa_usulan", reason: recall(state, null) + ownerText(state, "finish", reason, fallback, { topic: ABOUT_BUSINESS }) } };
    },
  }),
};

export const TOOL_NAMES: readonly string[] = Object.keys(TOOLS);

/** The choices behind a successful call, for the step log. Free text stays out: the guard checked it elsewhere. */
export function describeInput(name: string, args: string): unknown {
  if (name === "search_suppliers") return { ingredient: JSON.parse(args).ingredient };
  if (name === "simulate_branches") return { strategi: JSON.parse(args).branches.map((b: BranchDraft) => b.levers) };
  if (name === "propose_action") return { branchId: JSON.parse(args).branchId, action: JSON.parse(args).action };
  if (name === "propose_task") return { task: JSON.parse(args).task };
  return {};
}

/** The tools the model may use right now. The last call is kept for closing the run. */
export function openTools(state: RunState, isLastCall: boolean): string[] {
  const isBrokenTool = (name: string) => (state.failures.get(name) ?? 0) >= FAILURES_BEFORE_CLOSING;
  // Read-only rooms must collect their own evidence before answering. DOMINO
  // already has it from the server's revision. This gate also runs at dispatch.
  const evidenceTool = state.module === "blackbox" ? "investigate_margin" : state.module === "doppelganger" ? "search_suppliers" : null;
  const needsEvidence = evidenceTool && TOOLS[evidenceTool].isOpen(state) && !isBrokenTool(evidenceTool);
  return Object.entries(TOOLS)
    .filter(([name, tool]) => {
      const isBroken = isBrokenTool(name);
      if (state.module !== "chronos") {
        if (name !== evidenceTool && !["update_plan", "answer_owner", "decline", "finish"].includes(name)) return false;
        if (needsEvidence && !isLastCall && (name === "answer_owner" || name === "finish")) return false;
      } else if (name === "finish" && state.targetProfit === null) return isBrokenTool("ask_owner");
      // Otherwise finish never closes, or a run could get stuck without a way out.
      return tool.isOpen(state) && (!isBroken || name === "finish") && (!isLastCall || tool.closes);
    })
    .map(([name]) => name);
}

export function describeTools(names: string[], module: AgentModule = "chronos"): ToolDefinition[] {
  const descriptions: Record<string, string> = module === "chronos" ? {} : {
    answer_owner: "Rangkum hasil dan keterbatasan sesuai ruang kerja. Menutup run tanpa usulan.",
    search_suppliers: "Bandingkan biaya bulanan pemasok hanya untuk bahan_pilihan.",
  };
  return names.map((name) => ({
    name,
    description: descriptions[name] ?? TOOLS[name].description,
    parameters: z.toJSONSchema(TOOLS[name].parameters),
  }));
}

/** Runs one call. Mistakes come back as an error text for the model, not as an exception. */
export async function runTool(
  state: RunState,
  call: { name: string; arguments: string },
  isLastCall: boolean,
  signal: AbortSignal,
): Promise<ToolOutcome | ToolFailure> {
  const open = openTools(state, isLastCall);
  if (!open.includes(call.name)) return { error: `Alat ${call.name} tidak tersedia sekarang. Pilihan: ${open.join(", ")}.`, violations: [] };
  // There is no turn left to correct a text, so go straight to the fixed sentence.
  if (isLastCall) state.textRetried.add(call.name);
  try {
    const outcome = await TOOLS[call.name].run(state, JSON.parse(call.arguments || "{}"), signal);
    state.failures.delete(call.name);
    return outcome;
  } catch (error) {
    signal.throwIfAborted();
    state.failures.set(call.name, (state.failures.get(call.name) ?? 0) + 1);
    if (error instanceof z.ZodError) return { error: z.prettifyError(error), violations: [] };
    return {
      error: error instanceof Error ? error.message : String(error),
      violations: error instanceof ToolError ? error.violations : [],
    };
  }
}
