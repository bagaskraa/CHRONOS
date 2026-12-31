import type { Session, StepLog } from "@/lib/server/store";
import type { AssumptionChange } from "@/lib/domain/assumptions";
import type { Assumptions } from "@/lib/domain/types";
import { amountIn, label } from "../_ui/format";

export const rooms = {
  blackbox: { title: "Investigasi bisnis", question: "Apa yang berubah di kedaimu?", example: "Kenapa laba saya berubah dibanding periode sebelumnya?", submit: "Periksa data" },
  doppelganger: { title: "Cari pemasok", question: "Bahan apa yang ingin dibandingkan?", example: "Cari pemasok dengan biaya bulanan lebih rendah.", submit: "Bandingkan pemasok" },
  chronos: { title: "Simulasi strategi", question: "Strategi apa yang ingin kamu coba?", example: "Naikkan laba tanpa menaikkan harga jual.", submit: "Uji strategi" },
  domino: { title: "Uji risiko", question: "Bagaimana jika kondisi berubah?", example: "Bandingkan dampak kenaikan harga bahan dan perubahan permintaan.", submit: "Uji risiko" },
} as const;
export type Room = keyof typeof rooms;
export const isRoom = (key: string): key is Room => Object.hasOwn(rooms, key);
/** Only these runs lead to a decision. Runs from before the rooms have no module and were strategies too. */
export const isStrategy = (run: { module?: string }) => !run.module || run.module === "chronos";
/** The other endings are a failure or a question back, so there is nothing to report yet. */
export const hasReport = (result: { status: string }) => !["model_gagal", "batas_habis", "butuh_jawaban", "di_luar_topik"].includes(result.status);
/** An approval that ran out or belongs to old data no longer waits for anybody. */
export function sessionStatus({ status, expiresAt, snapshot }: Pick<Session, "status" | "expiresAt" | "snapshot">, current: string, now: number) {
  const over = status === "pending_approval" && (snapshot !== current || (!!expiresAt && Date.parse(expiresAt) <= now));
  return over ? "Tidak berlaku" : status && label(status);
}
export function belongsTo(run: { scenarioId: string; id: string; module?: string }, shop: string, room: Room, id: string) {
  return !!id && run.id === id && run.scenarioId === shop && run.module === room;
}
export function availableSources<T extends {module:string; snapshot:string; tested:boolean; status:string|null}>(items:T[], snapshot:string) {
  return items.filter(s => s.module === "chronos" && s.tested && s.snapshot === snapshot && s.status !== "superseded");
}
type Usage = { ingredient: string; usage: number; cost: number };
/** An owner looks for another supplier when a price goes up, so that ingredient comes first. Without a rise it is the biggest expense. */
export function ingredientToCompare(current: Usage[], previous: Usage[] = []) {
  const price = (item?: Usage) => item && item.usage > 0 ? item.cost / item.usage : 0;
  const rise = (item: Usage) => {
    const before = price(previous.find(old => old.ingredient === item.ingredient));
    return before > 0 && price(item) > 0 ? price(item) / before : 1;
  };
  return current.toSorted((a, b) => rise(b) - rise(a))[0]?.ingredient ?? "";
}
type Field = [AssumptionChange["field"], string, number];
export function assumptionFields(a:Assumptions): Field[] {
  return [
    ["wasteSaving", "Hemat limbah", a.wasteSaving.base],
    ["discountSaving", "Hemat diskon", a.discountSaving.base],
    ["bundle.revenue", "Omzet tambahan paket", a.bundle.revenue.base],
    ["bundle.cost", "Biaya tambahan paket", a.bundle.cost.base],
    ["promo.revenue", "Omzet tambahan promo", a.promo.revenue.base],
    ["promo.cost", "Biaya tambahan promo", a.promo.cost.base],
    ["bundlePromoOverlap", "Dampak paket dan promo yang tumpang tindih", a.bundlePromoOverlap],
  ];
}
export function changesFrom(fields:Field[], data:FormData): AssumptionChange[] {
  return fields.flatMap(([field,,old]) => !data.has(field) || amountIn(data, field) === old ? [] : [{field, value:amountIn(data, field)}]);
}

// A room may be open while the shared dashboard still displays a different proposal.
export function replacedProposal(run: {
  revisedFrom: {id:string} | null; followUp: {proposalId:string|null} | null; result: {status:string};
}) {
  return run.revisedFrom?.id ?? (run.result.status === "usulan_siap" ? run.followUp?.proposalId ?? undefined : undefined);
}

export function safestBranch(branches: {id:string; worstCase:number; profit:{base:number}}[]) {
  return branches.toSorted((a,b) => b.worstCase - a.worstCase || b.profit.base - a.profit.base)[0]?.id;
}

type EvidenceRun = {
  id:string; sessionId?:string; scenarioId:string; snapshotId:string; module?:string; steps:StepLog[];
};
export function originalEvidence(run:EvidenceRun, first:EvidenceRun) {
  if (run.sessionId !== first.id || first.id !== first.sessionId || run.module !== first.module ||
      run.scenarioId !== first.scenarioId || run.snapshotId !== first.snapshotId) return [];
  return first.steps.filter(step => step.ok && ["investigate_margin","search_suppliers"].includes(step.tool) &&
    !run.steps.some(s => s.ok && s.tool === step.tool));
}
