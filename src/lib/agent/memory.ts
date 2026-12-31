import { BANS, decided, saidNow, type Ban } from "@/lib/agent/bans";
import type { ProposedAction } from "@/lib/agent/types";

/** One proposal that the owner turned down. */
export type Refusal = {
  runId: string;
  action: ProposedAction;
  /** The last day of the numbers it was based on. A new month is a reason to ask again. */
  periodEnd: string;
  at: string;
};

/**
 * What the owner said or decided, kept for later runs. Only their own words and clicks get in here.
 * Nothing is guessed from a pattern, and the owner can see and delete each part.
 * Their limits are not in here: those are in the profile, under "Aturan usaha".
 */
export type OwnerMemory = {
  refusals: Refusal[];
  /** What the owner ruled out in their own words, and since when. */
  bans: Partial<Record<Ban, string>>;
};

export const NO_MEMORY: OwnerMemory = { refusals: [], bans: {} };

/** The same offer at a price that is lower by this share is worth showing again. */
const CHEAPER = 0.05;
const MAX_REFUSALS = 20;

/** Ids of suppliers from the web change with every search, so their name counts. */
function isSame(a: ProposedAction, b: ProposedAction): boolean {
  if (a.type === "pesan_sampel") return b.type === a.type && a.supplierName === b.supplierName && a.ingredient === b.ingredient;
  if (a.type === "aktifkan_promo") return b.type === a.type && a.promo === b.promo;
  if (a.type === "jadwalkan_tugas") return b.type === a.type && a.task === b.task;
  return a.type === b.type;
}

type Sample = Extract<ProposedAction, { type: "pesan_sampel" }>;
export const unitPrice = ({ cost, quantity }: Sample) => Math.round(cost / quantity);

/** The earlier no to this action, and whether it still counts. */
export function refusalOf(refusals: Refusal[], action: ProposedAction): { refusal: Refusal; counts: boolean } | null {
  const refusal = refusals.find((r) => isSame(r.action, action));
  if (!refusal) return null;
  const isCheaper = refusal.action.type === "pesan_sampel" && action.type === "pesan_sampel" && refusal.action.unit === action.unit
    && unitPrice(action) <= unitPrice(refusal.action) * (1 - CHEAPER);
  return { refusal, counts: !isCheaper };
}

export const refusalsFor = (memory: OwnerMemory, periodEnd: string) => memory.refusals.filter((r) => r.periodEnd === periodEnd);

/** Refusals of an earlier month no longer count, so they go. */
export const addRefusal = (memory: OwnerMemory, refusal: Refusal): OwnerMemory => ({
  ...memory,
  refusals: [refusal, ...refusalsFor(memory, refusal.periodEnd).filter((r) => !isSame(r.action, refusal.action))].slice(0, MAX_REFUSALS),
});

/** A yes to the same action takes the earlier no back. */
export const dropRefusal = (memory: OwnerMemory, action: ProposedAction): OwnerMemory =>
  memory.refusals.some((r) => isSame(r.action, action)) ? { ...memory, refusals: memory.refusals.filter((r) => !isSame(r.action, action)) } : memory;

/** Takes over what the owner wrote. Returns the same object when there is nothing new. */
export function learn(memory: OwnerMemory, message: string, at: string): OwnerMemory {
  const bans = { ...memory.bans };
  for (const ban of BANS) {
    const verdict = decided(message, ban);
    if (verdict === true) bans[ban] ??= at;
    if (verdict === false) delete bans[ban];
  }
  return BANS.every((ban) => bans[ban] === memory.bans[ban]) ? memory : { ...memory, bans };
}

/** What the owner says in this run comes first. `recalled` = only known from an earlier run. */
export function bansFor(memory: OwnerMemory, messages: string[]): { bans: Ban[]; recalled: Ban[] } {
  const recalled = BANS.filter((ban) => memory.bans[ban] && saidNow(messages, ban) === null);
  return { bans: BANS.filter((ban) => recalled.includes(ban) || saidNow(messages, ban) === true), recalled };
}

const TASKS = { kurangi_limbah: "uji coba mengurangi bahan terbuang", catat_limbah: "mencatat bahan terbuang", cek_hasil: "mengecek hasil lagi" };

/** "Kamu pernah menolak ..." */
export function actionText(action: ProposedAction): string {
  switch (action.type) {
    case "pesan_sampel": return `sampel ${action.ingredient.replaceAll("_", " ")} dari ${action.supplierName}`;
    case "aktifkan_promo": return action.promo === "bundle" ? "paket hemat" : "promo jam sepi";
    case "kurangi_diskon": return "mengurangi diskon";
    case "jadwalkan_tugas": return TASKS[action.task];
  }
}

/** `id` as shown to the owner: the run of a refusal, or a ban. */
export function forget(memory: OwnerMemory, id: string): OwnerMemory {
  const ban = BANS.find((b) => b === id);
  if (ban) return { ...memory, bans: { ...memory.bans, [ban]: undefined } };
  return { ...memory, refusals: memory.refusals.filter((r) => r.runId !== id) };
}
