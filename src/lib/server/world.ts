import type { ProposedAction, TaskName } from "@/lib/agent/types";
import type { OwnerMemory } from "@/lib/agent/memory";
import { stockAmount, type Supply } from "./supplier-check";
import type { MonthEffects } from "@/lib/data/next-month";
import type { OfferIdea } from "@/lib/engine/offer-ideas";
import type { RealityReport, RunningLever } from "@/lib/engine/reality";

/**
 * What approved actions changed: orders at the stand-in supplier, the demo catalog, and the log.
 * One per device and example business. The functions here are pure. `execution.ts` stores the outcome.
 */
export type World = {
  /** Advances on reset. Existing worlds start at generation zero. */
  generation?: number;
  orders: Order[];
  /** Work the owner agreed to do. */
  tasks: Task[];
  /** The first version, without any change, is not in the list. */
  catalog: CatalogVersion[];
  executions: Execution[];
  /** Only ever added to. */
  history: HistoryEvent[];
  /** Prices per supplier and quantity. Older snapshots used the run id. */
  quotes: Record<string, number>;
  /** Demo stock is shared across runs in this scenario. Older worlds have no overrides. */
  supplies?: Record<string, Supply>;
  /** Example businesses only: the months that the demo has skipped ahead. */
  months: MonthEffects[];
  /** Reality Monitor, one per month, the newest last. */
  reports: RealityReport[];
  /** What the owner said and refused. Missing in older worlds. */
  memory?: OwnerMemory;
};

export type Order = {
  number: string;
  runId: string;
  supplierName: string;
  ingredient: string;
  quantity: number;
  unit: string;
  cost: number;
  shippingKnown: boolean;
  createdAt: string;
  cancelledAt: string | null;
};
export type OrderStatus = "diproses" | "dikirim" | "dibatalkan";

export type Task = {
  runId: string;
  task: TaskName;
  ingredient: string | null;
  createdAt: string;
  dueAt: string;
  doneAt: string | null;
  cancelledAt: string | null;
};
export type TaskStatus = "berjalan" | "jatuh_tempo" | "selesai" | "dibatalkan";

export type CatalogChange = "bundle" | "promo" | "kurangi_diskon";
/** What the shop window shows for a package or promo. */
export type CatalogOffers = Partial<Record<CatalogChange, OfferIdea>>;
export type CatalogVersion = { version: number; active: CatalogChange[]; offers: CatalogOffers; runId: string; cause: "disetujui" | "dikembalikan"; at: string };

export type EmailResult = {
  /** `tidak_pasti` = no answer from the mail service, so it may or may not have gone out. */
  status: "terkirim" | "gagal" | "tidak_pasti" | "tidak_diatur" | "jatah_habis";
  id: string | null;
  at: string;
  needsOwnerReview?: boolean;
  ownerMessage?: string;
  /** What the mail service told us later. `terpental` = the inbox refused it. */
  delivery?: { status: Delivery; at: string };
};
export type Delivery = "sampai" | "tertunda" | "terpental";

export type ExecutionStatus = "executing" | "executed" | "failed" | "unknown" | "reverted";
export type Execution = {
  runId: string;
  status: ExecutionStatus;
  /** Another request may take over after this, because the server that held it is gone. */
  heldUntil: string | null;
  holder: string | null;
  email: EmailResult | null;
  /** Why nothing happened, when it failed for good. */
  problem: "sudah_aktif" | null;
  /** A waiting request to undo this. */
  undo: { tokenHash: string; expiresAt: string } | null;
};

export type HistoryType =
  | "disetujui" | "ditolak" | "butuh_persetujuan_baru" | "dibatalkan_aturan" | "pesanan_dibuat" | "katalog_diubah" | "email" | "selesai"
  | "gagal" | "belum_pasti" | "minta_dikembalikan" | "batal_dikembalikan" | "pesanan_dibatalkan" | "katalog_dikembalikan" | "kontak_dibuka"
  | "tugas_dibuat" | "tugas_selesai" | "tugas_dibatalkan" | "bulan_baru";
/** `runId` is null for things that no proposal caused. */
export type HistoryEvent = { at: string; runId: string | null; type: HistoryType; detail: string | null };

export const emptyWorld = (): World => ({ orders: [], tasks: [], catalog: [], executions: [], history: [], quotes: {}, months: [], reports: [] });

export const executionOf = (world: World, runId: string) => world.executions.find((e) => e.runId === runId) ?? null;
export const orderOf = (world: World, runId: string) => world.orders.find((o) => o.runId === runId) ?? null;
export const taskOf = (world: World, runId: string) => world.tasks.find((t) => t.runId === runId) ?? null;
export const activeChanges = (world: World): CatalogChange[] => world.catalog.at(-1)?.active ?? [];
export const activeOffers = (world: World): CatalogOffers => world.catalog.at(-1)?.offers ?? {};
const LEVER_OF = { bundle: "bundle", promo: "promo", kurangi_diskon: "reduce_discount" } as const;
/** The strategies that can move the profit now. */
export function runningLevers(world: World): RunningLever[] {
  const savesWaste = world.tasks.some((t) => t.task === "kurangi_limbah" && !t.cancelledAt);
  return [...activeChanges(world).map((c) => LEVER_OF[c]), ...(savesWaste ? (["reduce_waste"] as const) : [])];
}
export const catalogVersion = (world: World) => world.catalog.at(-1)?.version ?? 1;

const HOUR_MS = 3_600_000;
/** The stand-in supplier ships after a day. From then on an order cannot be cancelled. */
const SHIPS_AFTER_MS = 24 * HOUR_MS;
export function orderStatus(order: Order, now: Date): OrderStatus {
  if (order.cancelledAt) return "dibatalkan";
  return now.getTime() - Date.parse(order.createdAt) >= SHIPS_AFTER_MS ? "dikirim" : "diproses";
}

export function taskStatus(task: Task, now: Date): TaskStatus {
  if (task.cancelledAt) return "dibatalkan";
  if (task.doneAt) return "selesai";
  return now.getTime() >= Date.parse(task.dueAt) ? "jatuh_tempo" : "berjalan";
}

export function changeOf(action: ProposedAction): CatalogChange | null {
  if (action.type === "aktifkan_promo") return action.promo;
  return action.type === "kurangi_diskon" ? "kurangi_diskon" : null;
}

export function log(world: World, runId: string | null, type: HistoryType, now: Date, detail: string | null = null): World {
  return { ...world, history: [...world.history, { at: now.toISOString(), runId, type, detail }] };
}

export function setExecution(world: World, runId: string, change: Partial<Execution>): World {
  const fresh: Execution = { runId, status: "executing", heldUntil: null, holder: null, email: null, problem: null, undo: null };
  const known = executionOf(world, runId);
  return {
    ...world,
    executions: known
      ? world.executions.map((e) => (e.runId === runId ? { ...e, ...change } : e))
      : [...world.executions, { ...fresh, ...change }],
  };
}

export type Claim = "claimed" | "busy" | "done";

/** Only one request at a time may carry out a run. The holder has to show the same name to go on. */
export function claim(world: World, runId: string, holder: string, now: Date, seconds: number): { world: World; claim: Claim } {
  const known = executionOf(world, runId);
  if (known?.status === "executed" || known?.status === "reverted" || known?.problem) return { world, claim: "done" };
  if (known?.heldUntil && Date.parse(known.heldUntil) > now.getTime()) return { world, claim: "busy" };
  const heldUntil = new Date(now.getTime() + seconds * 1000).toISOString();
  return { world: setExecution(world, runId, { status: "executing", holder, heldUntil }), claim: "claimed" };
}

/** Asking twice gives the same order, so a repeated request never buys twice. */
export function placeOrder(world: World, runId: string, action: Extract<ProposedAction, { type: "pesan_sampel" }>, cost: number, now: Date, supply: Supply): World {
  if (orderOf(world, runId)) return world;
  const order: Order = {
    number: `PO-${String(world.orders.length + 1).padStart(4, "0")}`,
    runId,
    supplierName: action.supplierName,
    ingredient: action.ingredient,
    quantity: action.quantity,
    unit: action.unit,
    cost,
    shippingKnown: action.shippingKnown,
    createdAt: now.toISOString(),
    cancelledAt: null,
  };
  const stock = stockAmount(action);
  const available = stock && supply[stock.field];
  if (!supply.active || !stock || available == null || available < stock.amount) throw new Error("Insufficient stock");
  const supplies = { ...world.supplies, [action.supplierId]: { ...supply, [stock.field]: available - stock.amount } };
  return log({ ...world, supplies, orders: [...world.orders, order] }, runId, "pesanan_dibuat", now, order.number);
}

type TaskAction = Extract<ProposedAction, { type: "jadwalkan_tugas" }>;

/** Null when the same task is still going on. */
export function addTask(world: World, runId: string, { task, ingredient, days }: TaskAction, now: Date): World | null {
  if (taskOf(world, runId)) return world;
  if (world.tasks.some((t) => t.task === task && taskStatus(t, now) === "berjalan")) return null;
  const dueAt = new Date(now.getTime() + days * 24 * HOUR_MS).toISOString();
  const added: Task = { runId, task, ingredient, createdAt: now.toISOString(), dueAt, doneAt: null, cancelledAt: null };
  return log({ ...world, tasks: [...world.tasks, added] }, runId, "tugas_dibuat", now, task);
}

export function endTask(world: World, runId: string, end: "doneAt" | "cancelledAt", now: Date): World {
  const tasks = world.tasks.map((t) => (t.runId === runId ? { ...t, [end]: now.toISOString() } : t));
  return log({ ...world, tasks }, runId, end === "doneAt" ? "tugas_selesai" : "tugas_dibatalkan", now, taskOf(world, runId)?.task);
}

/** Null when the change was already there, because then there is nothing to carry out or to undo. */
export function applyChange(world: World, runId: string, change: CatalogChange, offer: OfferIdea | null, now: Date): World | null {
  if (world.catalog.some((v) => v.runId === runId && v.cause === "disetujui")) return world;
  const active = activeChanges(world);
  if (active.includes(change)) return null;
  return addVersion(world, runId, [...active, change], { ...activeOffers(world), ...(offer && { [change]: offer }) }, "disetujui", now);
}

function addVersion(world: World, runId: string, active: CatalogChange[], offers: CatalogOffers, cause: CatalogVersion["cause"], now: Date): World {
  const version = catalogVersion(world) + 1;
  const next = { ...world, catalog: [...world.catalog, { version, active, offers, runId, cause, at: now.toISOString() }] };
  return log(next, runId, cause === "disetujui" ? "katalog_diubah" : "katalog_dikembalikan", now, `versi ${version}`);
}

/** Takes back only what this run changed, so another promo that started later stays on. */
export function undo(world: World, runId: string, action: ProposedAction, now: Date): World {
  if (action.type === "pesan_sampel") {
    const supply = world.supplies?.[action.supplierId];
    const order = orderOf(world, runId);
    const stock = stockAmount(action);
    const available = stock && supply?.[stock.field];
    if (order && !order.cancelledAt && supply && stock && available != null) {
      const restored = { ...supply, [stock.field]: available + stock.amount };
      world = { ...world, supplies: { ...world.supplies, [action.supplierId]: restored } };
    }
  }
  const change = changeOf(action);
  const undone = action.type === "jadwalkan_tugas" ? endTask(world, runId, "cancelledAt", now) : change
    ? addVersion(world, runId, activeChanges(world).filter((c) => c !== change), { ...activeOffers(world), [change]: undefined }, "dikembalikan", now)
    : log(
        { ...world, orders: world.orders.map((o) => (o.runId === runId ? { ...o, cancelledAt: now.toISOString() } : o)) },
        runId, "pesanan_dibatalkan", now, orderOf(world, runId)?.number,
      );
  return setExecution(undone, runId, { status: "reverted", undo: null });
}

/** A new month of numbers is in. Checking the result was the task, so that one is done. */
export function closeMonth(world: World, report: RealityReport, now: Date): World {
  const isCheck = (t: Task) => t.task === "cek_hasil" && !t.doneAt && !t.cancelledAt;
  const checked = world.tasks.filter(isCheck).reduce((w, t) => endTask(w, t.runId, "doneAt", now), world);
  // Sending the same month again replaces its report.
  const reports = [...checked.reports.filter((r) => r.after.period.end !== report.after.period.end), report];
  return log({ ...checked, reports }, null, "bulan_baru", now, `${report.after.period.start} sampai ${report.after.period.end}`);
}
