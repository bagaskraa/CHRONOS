import type { Range } from "@/lib/domain/types";
import type { SupplierOffer } from "@/lib/domain/types";
import type { OfferIdea } from "@/lib/engine/offer-ideas";
import type { Persona } from "@/lib/engine/personas";
import type { BranchResult, Lever, StressResult } from "@/lib/engine/simulate-branches";

export type AgentModule = "blackbox" | "doppelganger" | "chronos" | "domino";

/** `arguments` is the JSON text exactly as the model wrote it. */
export type ToolCall = { id: string; name: string; arguments: string };

export type TokenUsage = { input: number; output: number };

export type ModelTurn = {
  toolCalls: ToolCall[];
  text?: string;
  /** Provider data that must be sent back untouched, such as Gemini thought signatures. */
  raw?: unknown;
  usage?: TokenUsage;
};

export type Message =
  | { role: "system" | "user"; content: string }
  | ({ role: "assistant" } & ModelTurn)
  | { role: "tool"; callId: string; name: string; content: string };

export type ToolDefinition = { name: string; description: string; parameters: unknown };

/** The only thing the agent knows about an LLM. A real provider and a fake one look the same. */
export type Model = {
  next(input: { messages: Message[]; tools: ToolDefinition[]; signal: AbortSignal }): Promise<ModelTurn>;
};

/** `kurangi_limbah` = try to throw away less. `catat_limbah` = write down what is thrown away. `cek_hasil` = look at the profit again. */
export type TaskName = "kurangi_limbah" | "catat_limbah" | "cek_hasil";

export type ProposedAction =
  | {
      type: "pesan_sampel";
      supplierId: string;
      supplierName: string;
      ingredient: string;
      quantity: number;
      unit: string;
      cost: number;
      /** false = shipping is not included in `cost` because it is unknown. */
      shippingKnown: boolean;
      /** What approval allows at most, shipping included. The backend must stop above this. */
      maxCost: number;
    }
  /** `offer` = what exactly goes on the menu. Null when the menu has too little data to work one out. */
  | { type: "aktifkan_promo"; promo: "bundle" | "promo"; offer: OfferIdea | null }
  | { type: "kurangi_diskon" }
  /** Work for the owner and the staff. It costs nothing and lands on the to-do list of the shop. */
  | {
      type: "jadwalkan_tugas";
      task: TaskName;
      /** Where to start. Only for `kurangi_limbah`. */
      ingredient: string | null;
      days: number;
    };

/** Nothing here has been carried out. Only the owner's approval can start the action. */
export type Proposal = {
  status: "menunggu_persetujuan";
  action: ProposedAction;
  reason: string;
  /** null = this step promises no profit by itself, such as writing down waste. Then `stress` is empty too. */
  branchId: string | null;
  branchName: string | null;
  profit: Range | null;
  worstCase: number | null;
  meetsTarget: boolean | null;
  certain: boolean;
  assumptionsUsed: string[];
  dataGaps: string[];
  stress: StressResult[];
};

/** Endings the model chooses by calling a closing tool. */
export type ToolEnding =
  | { status: "usulan_siap"; proposal: Proposal }
  | { status: "butuh_jawaban"; question: string }
  | { status: "tanpa_usulan"; reason: string }
  /** The owner only asked something, so there is nothing to approve. */
  | { status: "jawaban"; answer: string }
  /** The request has nothing to do with the business. The sentence is fixed. */
  | { status: "di_luar_topik"; message: string };

export type Ending =
  | ToolEnding
  | { status: "batas_habis"; limit: "panggilan" | "waktu" | "dibatalkan" }
  /** Why is told to `onModelError` only, because a provider's error can name the server. */
  | { status: "model_gagal" };

export type TestedBranch = BranchResult & { levers: Lever[] };

export type RunResult = Ending & {
  calls: number;
  plan: string[];
  /** What the run is based on, for the comparison on screen and for a later revision. */
  tested: TestedBranch[];
  offers: SupplierOffer[];
  /** MIRROR and MORPH. Empty when they are switched off or the sales say too little. */
  personas: Persona[];
  offerIdeas: OfferIdea[];
  /** PHOENIX. Null when a tested strategy reaches the target. */
  recovery: RecoveryPlan | null;
};

/** Three steps towards a target that is within reach, for when the real one is not. */
export type RecoveryPlan = {
  targetProfit: number;
  /** Null when even the best steps promise nothing certain above today's profit. */
  interimTarget: number | null;
  /** `profit` = the estimate once this step and the ones before it run. Null for steps that promise none. */
  steps: { action: ProposedAction; profit: Range | null }[];
};

/** The owner turned the last proposal down or changed an assumption. Tested work is not repeated. */
export type Revision = {
  cause: "asumsi_berubah" | "usulan_ditolak";
  branches: { name: string; levers: Lever[] }[];
  offers: SupplierOffer[];
  previousAction: ProposedAction | null;
};

/** The owner wrote again after a result. The agent knows what it did before and may test and propose something new. */
export type FollowUp = {
  question: string;
  /** Oldest first. */
  history: Exchange[];
  branches: { name: string; levers: Lever[] }[];
  offers: SupplierOffer[];
  previousAction: ProposedAction | null;
  decision: "menunggu" | "disetujui" | "ditolak" | null;
};
export type Exchange = { question: string; answer: string };

/** What the owner approved earlier and is still going on. Proposing it again would change nothing. */
export type InEffect = { changes: ("bundle" | "promo" | "kurangi_diskon")[]; samples: { supplierName: string; ingredient: string }[]; tasks: TaskName[] };

export type AgentEvent =
  | { type: "plan"; steps: string[]; reason: string }
  | { type: "tool_started"; tool: string }
  /** `input` holds checked choices only. Text the model wrote shows up in `result` or `plan`, after the guard. */
  | { type: "tool_finished"; tool: string; input: unknown; result: unknown; ms: number }
  /** `error` is written for the model and can repeat its words, so do not show it to the owner. */
  | { type: "tool_failed"; tool: string; error: string; violations: string[]; ms: number }
  /** The engine's new numbers after a revision, before the agent has judged them. */
  | { type: "recalculated"; tested: TestedBranch[] }
  | { type: "finished"; result: RunResult };
