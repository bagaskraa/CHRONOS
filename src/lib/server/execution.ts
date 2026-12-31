import { randomUUID } from "node:crypto";
import { formatRupiah } from "@/lib/agent/facts";
import type { Approval, ExecutionView, ShopView, UndoImpact } from "@/lib/agent/events";
import { addRefusal, NO_MEMORY, type OwnerMemory } from "@/lib/agent/memory";
import type { InEffect, Proposal, ProposedAction } from "@/lib/agent/types";
import type { Dataset } from "@/lib/domain/types";
import { evaluatePolicy } from "@/lib/policy/echo";
import { approvalHash, newToken, proposalHashOf } from "@/lib/server/approval";
import { outbox } from "./outbox";
import type { ServerConfig } from "@/lib/server/config";
import type { Email } from "./email";
import { RequestError } from "@/lib/server/http";
import type { Logger } from "@/lib/server/log";
import type { AgentStore, RunRecord, StoredRun } from "@/lib/server/store";
import { isSameSecret, sha256 } from "@/lib/server/visitor";
import {
  activeChanges, activeOffers, addTask, applyChange, catalogVersion, changeOf, claim, emptyWorld, endTask, executionOf, log as addEvent, orderOf, orderStatus,
  placeOrder, setExecution, taskOf, taskStatus, undo, type HistoryType, type World,
} from "@/lib/server/world";
import { contactLinks, sampleText } from "@/lib/suppliers/contact";
import { isExample, loadBusiness } from "./business";
import { catalogSearch } from "@/lib/suppliers/catalog";
import { checkSupply, stockAmount, type Supply } from "./supplier-check";

type SampleAction = Extract<ProposedAction, { type: "pesan_sampel" }>;
const quoteKey = (action: SampleAction) => JSON.stringify([action.supplierId, action.ingredient, action.quantity, action.unit]);

/** Longer than one execution can take, so only a server that stopped halfway loses its claim. */
const CLAIM_SECONDS = 60;
/** The mail service remembers a key for 24 hours. After that, trying again could send a second email. */
const RETRY_MS = 23 * 3_600_000;
const MAX_SAVE_ATTEMPTS = 10;


export type Outcome =
  | { status: "approved"; execution: ExecutionView }
  /** The price moved. Nothing was ordered, and the old approval is worth nothing any more. */
  | { status: "perlu_persetujuan_baru"; proposal: Proposal; approval: Approval }
  | { status: "dibatalkan_aturan"; violations: string[]; alternatives?: string[]; contact?: ReturnType<typeof contactLinks> | null };

export type Executor = ReturnType<typeof executor>;

export type ExecutorDeps = {
  config: Pick<ServerConfig, "email">;
  store: AgentStore;
  log: Logger;
  now: () => Date;
  fetch?: typeof globalThis.fetch;
};

function actionOf(record: RunRecord): ProposedAction {
  if (record.result.status !== "usulan_siap") throw new RequestError("belum_disetujui");
  return record.result.proposal.action;
}

const isHashValid = (record: RunRecord) =>
  record.result.status === "usulan_siap" && record.proposalHash === proposalHashOf(record.snapshotId, record.rules, record.result.proposal);

function viewOf(world: World, runId: string, now: Date): ExecutionView | null {
  const execution = executionOf(world, runId);
  if (!execution) return null;
  const order = orderOf(world, runId);
  const task = taskOf(world, runId);
  return {
    status: execution.status,
    problem: execution.problem,
    email: execution.email,
    order: order && {
      number: order.number, status: orderStatus(order, now), supplierName: order.supplierName, ingredient: order.ingredient,
      quantity: order.quantity, unit: order.unit, cost: order.cost, shippingKnown: order.shippingKnown, createdAt: order.createdAt,
    },
    task: task && { task: task.task, ingredient: task.ingredient, status: taskStatus(task, now), dueAt: task.dueAt },
    catalogVersion: world.catalog.findLast((v) => v.runId === runId)?.version ?? null,
  };
}

/** The same text on every try, or the mail service would refuse the repeated key. */
function sampleEmail(record: RunRecord, action: SampleAction, orderNumber: string, cost: number): Email {
  const offer = record.result.offers.find((o) => o.id === action.supplierId);
  const item = action.ingredient.replaceAll("_", " ");
  return {
    subject: `[Demo CHRONOS] Permintaan sampel ${item} ke ${action.supplierName}`,
    text: [
      "Email demo. Hanya dikirim ke inbox tim, tidak ke pemasok.",
      "",
      `Pesanan: ${orderNumber} (pemasok tiruan)`,
      `Barang: ${action.quantity} ${action.unit} ${item}`,
      "Stok simulasi, belum dikonfirmasi oleh pemasok.",
      `Biaya: ${formatRupiah(cost)}${action.shippingKnown ? " termasuk ongkir" : ", ongkir belum diketahui"}`,
      `Batas yang disetujui pemilik: ${formatRupiah(action.maxCost)}`,
      `Pemasok: ${action.supplierName}`,
      `Email pemasok: ${offer?.source?.email ?? "tidak ditemukan"}`,
      `Nomor pemasok: ${offer?.source?.phone ?? "tidak ditemukan"}`,
      offer?.source ? `Sumber: ${offer.source.url} (dicek ${offer.source.checkedAt})` : "Sumber: data contoh",
      "",
      "Pesan yang bisa dikirim pemilik ke pemasok:",
      offer ? sampleText({ offer, quantity: action.quantity }) : "-",
    ].join("\n"),
    tags: { owner: record.owner, scenario: record.scenarioId, run: record.id },
  };
}

/** Carries out what the owner approved, exactly once. The agent has no way to get here. */
export function executor({ config, store, log, now, fetch }: ExecutorDeps) {
  const read = async (owner: string, scenarioId: string) => (await store.readWorld(owner, scenarioId))?.world ?? emptyWorld();

  /** Works on the newest state and tries again when another request was faster. `step` may run more than once. */
  async function change<T>(owner: string, scenarioId: string, step: (world: World) => { world: World; result: T }): Promise<T> {
    for (let attempt = 0; attempt < MAX_SAVE_ATTEMPTS; attempt++) {
      const saved = (await store.readWorld(owner, scenarioId)) ?? { version: 0, world: emptyWorld() };
      const { world, result } = step(saved.world);
      if (world === saved.world || (await store.writeWorld({ owner, scenarioId, version: saved.version, world, now: now() }))) return result;
    }
    throw new Error("Too many requests changed the same shop at once");
  }

  const note = ({ owner, scenarioId, id }: RunRecord, type: HistoryType, detail: string | null = null) =>
    change(owner, scenarioId, (world) => ({ world: addEvent(world, id, type, now(), detail), result: undefined }));

  const drop = (world: World, runId: string): World => ({ ...world, executions: world.executions.filter((e) => e.runId !== runId) });

  function inspectSupply(world: World, record: RunRecord, action: SampleAction) {
    const offer = record.result.offers.find((o) => o.id === action.supplierId);
    // Every order goes to the demo supplier, also under a name from the web. The owner contacts the real one.
    const stock = stockAmount(action);
    const supply: Supply = world.supplies?.[action.supplierId] ?? (stock && offer
      ? { active: true, [stock.field]: 100_000 } : { active: false });
    const available = stock ? supply[stock.field] ?? null : null;
    const price = world.quotes[quoteKey(action)] ?? world.quotes[record.id] ?? action.cost;
    const decision = checkSupply({ active: supply.active, available, approved: action.cost, current: price, cap: action.maxCost, requested: stock?.amount ?? 0 });
    return { decision, price, supply };
  }

  async function unavailable(record: RunRecord, action: SampleAction): Promise<Outcome> {
    const { owner, scenarioId, id } = record;
    const offer = record.result.offers.find((o) => o.id === action.supplierId);
    const detail = "Pemasok tidak aktif atau stok simulasi tidak mencukupi. Pilih pemasok lain.";
    if (!(await store.reopen(record, null))) throw new RequestError("sudah_diputuskan");
    const supplies = await change(owner, scenarioId, (world) => ({
      world: addEvent(drop(world, id), id, "dibatalkan_aturan", now(), detail), result: world.supplies,
    }));
    const alternatives: string[] = [];
    try {
      const { dataset } = await loadBusiness({ store, log }, owner, scenarioId);
      const found = await catalogSearch(dataset)(action.ingredient, AbortSignal.timeout(5000));
      for (const candidate of found.offers) {
        const stock = supplies?.[candidate.id];
        const requested = stockAmount(action);
        if (candidate.id !== action.supplierId && candidate.meetsSpec && candidate.unit === action.unit &&
            requested && (!stock || (stock.active && (stock[requested.field] ?? 0) >= requested.amount))) alternatives.push(candidate.name);
      }
    } catch (error) {
      log("Supplier search after cancellation", error);
    }
    const contact = offer?.source ? contactLinks({ offer, quantity: action.quantity }) : null;
    return { status: "dibatalkan_aturan", violations: [detail], alternatives, contact };
  }

  async function askAgain(record: RunRecord, action: SampleAction, price: number): Promise<Outcome> {
    if (record.result.status !== "usulan_siap") throw new RequestError("belum_disetujui");
    const { owner, scenarioId, id } = record;
    const changed: SampleAction = { ...action, cost: price, maxCost: price + action.maxCost - action.cost };
    const proposal: Proposal = {
      ...record.result.proposal,
      action: changed,
      // The model's own sentence may name the old price.
      reason: `Harga dari pemasok berubah dari ${formatRupiah(action.cost)} menjadi ${formatRupiah(price)} setelah kamu setujui, jadi pesanannya ditahan. Setujui lagi kalau harga barunya cocok.`,
    };
    // This run still counts as approved, so its own cost comes off first.
    const spent = Math.max(0, (await store.monthSpend(owner, scenarioId, now())) - action.maxCost);
    const violations = evaluatePolicy(changed, spent, record.rules).map((v) => v.message);
    const proposalHash = proposalHashOf(record.snapshotId, record.rules, proposal);
    const { token, expiresAt } = newToken(now());
    const next: RunRecord = { ...record, result: { ...record.result, status: "usulan_siap", proposal }, proposalHash };
    const isOpen = violations.length === 0;
    if (!(await store.reopen(next, isOpen ? { tokenHash: approvalHash(token, proposalHash), expiresAt } : null))) {
      throw new RequestError("sudah_diputuskan");
    }
    await change(owner, scenarioId, (world) => ({
      world: addEvent(drop(world, id), id, isOpen ? "butuh_persetujuan_baru" : "dibatalkan_aturan", now(), `${formatRupiah(action.cost)} menjadi ${formatRupiah(price)}`),
      result: undefined,
    }));
    return isOpen
      ? { status: "perlu_persetujuan_baru", proposal, approval: { token, proposalHash, expiresAt: expiresAt.toISOString() } }
      : { status: "dibatalkan_aturan", violations };
  }

  const queue = outbox({ config, store, log, now, fetch });

  /** `holder` proves that this request still has the claim, so a slow one cannot act after another took over. */
  async function run(record: RunRecord, holder: string): Promise<Outcome | null> {
    const { owner, scenarioId, id } = record;
    const action = actionOf(record);
    const held = <T>(step: (world: World) => { world: World; result: T }) =>
      change(owner, scenarioId, (world) => {
        if (executionOf(world, id)?.holder !== holder) throw new RequestError("sedang_dijalankan");
        return step(world);
      });

    if (action.type !== "pesan_sampel") {
      await held((world) => {
        const next = action.type === "jadwalkan_tugas" ? addTask(world, id, action, now()) : applyChange(world, id, changeOf(action)!, action.type === "aktifkan_promo" ? action.offer : null, now());
        const settled = next
          ? addEvent(setExecution(next, id, { status: "executed", heldUntil: null }), id, "selesai", now())
          : addEvent(setExecution(world, id, { status: "failed", heldUntil: null, problem: "sudah_aktif" }), id, "gagal", now(), "sudah aktif");
        return { world: settled, result: undefined };
      });
      return null;
    }

    const key = "chronos-sample-" + id + "-" + record.proposalHash;
    for (let n = 0; n < MAX_SAVE_ATTEMPTS; n++) {
      const saved = await store.readWorld(owner, scenarioId);
      if (!saved || executionOf(saved.world, id)?.holder !== holder) throw new RequestError("sedang_dijalankan");
      const { decision, price, supply } = inspectSupply(saved.world, record, action);
      if (decision === "unavailable") return unavailable(record, action);
      if (decision === "reapprove") return askAgain(record, action, price);
      const placed = placeOrder(saved.world, id, action, price, now(), supply);
      const order = orderOf(placed, id)!;
      const world = addEvent(setExecution(placed, id, { status: "executed", holder: null, heldUntil: null }), id, "selesai", now());
      const email = sampleEmail(record, action, order.number, order.cost);
      try {
        if (await store.commitOrder({ record, version: saved.version, world, key, email }) === "conflict") continue;
      } catch (error) {
        // The RPC may have committed before its response was lost.
        log("Order commit response lost", error);
        try {
          const job = await store.readJob(owner, id);
          if (job?.idempotency_key === key && orderOf(await read(owner, scenarioId), id)) return null;
        } catch (readError) {
          log("Order status unavailable", readError);
        }
        return { status: "approved", execution: { status: "unknown", problem: null, order: null, task: null, email: null, catalogVersion: null } };
      }
      return null;
    }
    throw new RequestError("sedang_dijalankan");
  }

  return {
    note,
    change,
    world: read,

    delivered: queue.delivered,

    async view(record: RunRecord): Promise<ExecutionView | null> {
      return viewOf(await read(record.owner, record.scenarioId), record.id, now());
    },

    /** Safe to repeat: whatever is already done stays done, and only the rest is tried again. */
    async carryOut({ record, status, expiresAt }: StoredRun): Promise<Outcome> {
      const { owner, scenarioId, id } = record;
      if (status !== "approved" && status !== "reverted") throw new RequestError("belum_disetujui");
      const holder = randomUUID();
      const isTooLate = now().getTime() > Date.parse(expiresAt ?? "") + RETRY_MS;
      const claimed = await change(owner, scenarioId, (world) => {
        if ((record.generation ?? 0) !== (world.generation ?? 0)) throw new RequestError("persetujuan_tidak_cocok");
        const isNew = executionOf(world, id) === null;
        const next = claim(world, id, holder, now(), CLAIM_SECONDS);
        if (next.claim === "claimed" && (isTooLate || status === "reverted")) throw new RequestError("kedaluwarsa");
        return { world: next.claim === "claimed" && isNew ? addEvent(next.world, id, "disetujui", now()) : next.world, result: next.claim };
      });
      if (claimed === "busy") throw new RequestError("sedang_dijalankan");
      if (claimed === "claimed") {
        try {
          // The approval may have been taken back between reading the run and claiming it.
          const fresh = await store.getRun(id, owner);
          if (fresh?.status !== "approved" || !isHashValid(fresh.record)) {
            await change(owner, scenarioId, (world) => ({ world: drop(world, id), result: undefined }));
            throw new RequestError("persetujuan_tidak_cocok");
          }
          const outcome = await run(fresh.record, holder);
          if (outcome) return outcome;
        } catch (error) {
          if (error instanceof RequestError) throw error;
          // Give the claim back, so the owner can try again right away.
          await change(owner, scenarioId, (world) => ({
            world: executionOf(world, id)?.holder === holder ? setExecution(world, id, { status: "unknown", heldUntil: null }) : world,
            result: undefined,
          })).catch((inner) => log("Claim was not given back", inner));
          throw error;
        }
      }
      if (status === "approved" && actionOf(record).type === "pesan_sampel") {
        await queue.drainOutbox(now(), 1, id).catch(error => log("Email queue", error));
      }
      return { status: "approved", execution: viewOf(await read(owner, scenarioId), id, now())! };
    },

    /** REWIND, first half: shows what would change and hands out a token of its own. */
    async askUndo(record: RunRecord): Promise<{ impact: UndoImpact; approval: { token: string; expiresAt: string } }> {
      const { token, expiresAt } = newToken(now());
      const impact = await change(record.owner, record.scenarioId, (world) => {
        const impact = impactOf(world, record);
        const asked = setExecution(world, record.id, { undo: { tokenHash: sha256(token), expiresAt: expiresAt.toISOString() } });
        return { world: addEvent(asked, record.id, "minta_dikembalikan", now()), result: impact };
      });
      return { impact, approval: { token, expiresAt: expiresAt.toISOString() } };
    },

    /** REWIND, second half. The checks run again, because the order may have been shipped meanwhile. */
    async decideUndo(record: RunRecord, token: string, approve: boolean): Promise<ExecutionView> {
      const { owner, scenarioId, id } = record;
      for (let attempt = 0; attempt < MAX_SAVE_ATTEMPTS; attempt++) {
        const saved = await store.readWorld(owner, scenarioId);
        if (!saved) throw new RequestError("belum_dijalankan");
        const { world, version } = saved;
        const waiting = executionOf(world, id)?.undo;
        if (executionOf(world, id)?.status === "reverted") throw new RequestError("sudah_dikembalikan");
        if (!waiting || !isSameSecret(sha256(token), waiting.tokenHash)) throw new RequestError("persetujuan_tidak_cocok");
        if (Date.parse(waiting.expiresAt) <= now().getTime()) throw new RequestError("kedaluwarsa");
        if (approve) impactOf(world, record);
        const next = approve ? undo(world, id, actionOf(record), now())
          : addEvent(setExecution(world, id, { undo: null }), id, "batal_dikembalikan", now());
        if (approve) {
          const result = await store.commitUndo(record, version, next, waiting.tokenHash, now());
          if (result === "busy") throw new RequestError("sedang_dijalankan");
          if (result === "conflict") continue;
        } else if (!(await store.writeWorld({ owner, scenarioId, version, world: next, now: now() }))) continue;
        return viewOf(next, id, now())!;
      }
      throw new RequestError("data_berubah");
    },

    async moveSupply(record: RunRecord, supply: Supply) {
      const action = actionOf(record);
      if (action.type !== "pesan_sampel") throw new RequestError("bukan_sampel");
      const stock = stockAmount(action);
      if (!stock || !(stock.field in supply) || !isExample(record.scenarioId)) throw new RequestError("tidak_valid");
      return change(record.owner, record.scenarioId, (world) => ({
        world: { ...world, supplies: { ...world.supplies, [action.supplierId]: supply } },
        result: { ...supply, source: "simulasi" as const },
      }));
    },

    /** Lets the stand-in supplier change its price, to show that an old approval does not cover a new price. */
    async movePrice(record: RunRecord, percent: number): Promise<number> {
      const action = actionOf(record);
      if (action.type !== "pesan_sampel") throw new RequestError("bukan_sampel");
      const shipping = record.result.offers.find((o) => o.id === action.supplierId)?.shipping ?? 0;
      const price = Math.round((action.cost - shipping) * (1 + percent / 100)) + shipping;
      return change(record.owner, record.scenarioId, (world) => ({ world: { ...world, quotes: { ...world.quotes, [quoteKey(action)]: price } }, result: price }));
    },



    /** The owner ticks off a task. */
    async finishTask(record: RunRecord): Promise<ExecutionView> {
      const { owner, scenarioId, id } = record;
      await change(owner, scenarioId, (world) => {
        const task = taskOf(world, id);
        if (!task) throw new RequestError("bukan_tugas");
        const status = taskStatus(task, now());
        if (status === "dibatalkan") throw new RequestError("sudah_dikembalikan");
        return { world: status === "selesai" ? world : endTask(world, id, "doneAt", now()), result: undefined };
      });
      return viewOf(await read(owner, scenarioId), id, now())!;
    },

    /** The refusal goes into the log and into the memory. `periodEnd` is null when the numbers could not be read. */
    async refuse(record: RunRecord, periodEnd: string | null): Promise<void> {
      const { owner, scenarioId, id, result } = record;
      await change(owner, scenarioId, (world) => {
        const logged = addEvent(world, id, "ditolak", now());
        if (result.status !== "usulan_siap" || periodEnd === null) return { world: logged, result: undefined };
        const refusal = { runId: id, action: result.proposal.action, periodEnd, at: now().toISOString() };
        return { world: { ...logged, memory: addRefusal(world.memory ?? NO_MEMORY, refusal) }, result: undefined };
      });
    },

    async changeMemory(owner: string, scenarioId: string, step: (memory: OwnerMemory) => OwnerMemory): Promise<OwnerMemory> {
      return change(owner, scenarioId, (world) => {
        const known = world.memory ?? NO_MEMORY;
        const memory = step(known);
        return { world: memory === known ? world : { ...world, memory }, result: memory };
      });
    },

    /** What the agent should not propose again. A cancelled order may come back. */
    async inEffect(owner: string, scenarioId: string): Promise<InEffect> {
      const world = await read(owner, scenarioId);
      return {
        changes: activeChanges(world),
        samples: world.orders.filter((o) => !o.cancelledAt).map(({ supplierName, ingredient }) => ({ supplierName, ingredient })),
        // A check may be planned again later. The other two are habits, which stay.
        tasks: world.tasks.filter((t) => !t.cancelledAt && (t.task !== "cek_hasil" || taskStatus(t, now()) === "berjalan")).map((t) => t.task),
      };
    },

    /**
     * Starts the demo over. The runs go first, because an old approval could order again in an empty shop.
     * The shop is emptied, not deleted, so a slower request cannot save on top of the version it once read.
     */
    async reset(owner: string, scenarioId: string): Promise<void> {
      const saved = await store.readWorld(owner, scenarioId);
      const result = await store.resetScenario(owner, scenarioId, saved?.version ?? 0, now());
      if (result === "busy") throw new RequestError("sedang_dijalankan");
      if (result === "conflict") throw new RequestError("data_berubah");
    },

    async shop(owner: string, scenarioId: string, dataset: Dataset): Promise<ShopView> {
      const world = await read(owner, scenarioId);
      const prices = new Map(dataset.sales.map((s) => [s.product, s.unitPrice]));
      return {
        version: catalogVersion(world),
        active: activeChanges(world),
        offers: activeOffers(world),
        products: [...prices].map(([name, price]) => ({ name, price })),
        versions: world.catalog,
        orders: world.orders.map((o) => ({ ...o, status: orderStatus(o, now()) })),
        tasks: world.tasks.map((t) => ({ ...t, status: taskStatus(t, now()) })),
        history: world.history,
      };
    },
  };

  function impactOf(world: World, record: RunRecord): UndoImpact {
    const execution = executionOf(world, record.id);
    if (execution?.status === "reverted") throw new RequestError("sudah_dikembalikan");
    if (!execution || execution.status === "executing" || execution.problem) throw new RequestError("belum_dijalankan");
    const task = taskOf(world, record.id);
    if (task) {
      if (task.doneAt) throw new RequestError("tugas_sudah_selesai");
      return { type: "tugas", task: task.task };
    }
    const change = changeOf(actionOf(record));
    if (change) return { type: "katalog", change, version: catalogVersion(world), activeAfter: activeChanges(world).filter((c) => c !== change) };
    const order = orderOf(world, record.id);
    if (!order) throw new RequestError("belum_dijalankan");
    if (orderStatus(order, now()) !== "diproses") throw new RequestError("tidak_bisa_dibatalkan");
    return { type: "pesanan", number: order.number, cost: order.cost, emailStays: execution.email?.status === "terkirim" || execution.email?.status === "tidak_pasti" };
  }
}
