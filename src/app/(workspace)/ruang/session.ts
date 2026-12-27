import type { StepLog } from "@/lib/server/store";
import type { AssumptionChange } from "@/lib/domain/assumptions";
import type { Assumptions } from "@/lib/domain/types";

export const rooms = {
  blackbox: { title: "Investigasi bisnis", question: "Apa yang berubah di kedaimu?", example: "Kenapa laba saya berubah dibanding periode sebelumnya?", submit: "Periksa data" },
  doppelganger: { title: "Cari pemasok", question: "Bahan apa yang ingin dibandingkan?", example: "Cari pemasok dengan biaya bulanan lebih rendah.", submit: "Bandingkan pemasok" },
  chronos: { title: "Simulasi strategi", question: "Strategi apa yang ingin kamu coba?", example: "Naikkan laba tanpa menaikkan harga jual.", submit: "Uji strategi" },
  domino: { title: "Uji risiko", question: "Bagaimana jika kondisi berubah?", example: "Bandingkan dampak kenaikan harga bahan dan perubahan permintaan.", submit: "Uji risiko" },
} as const;
export type Room = keyof typeof rooms;
export const isRoom = (key: string): key is Room => Object.hasOwn(rooms, key);
export function belongsTo(run: { scenarioId: string; id: string; module?: string }, shop: string, room: Room, id: string) {
  return !!id && run.id === id && run.scenarioId === shop && run.module === room;
}
export function availableSources<T extends {module:string; snapshot:string; tested:boolean; status:string|null}>(items:T[], snapshot:string) {
  return items.filter(s => s.module === "chronos" && s.tested && s.snapshot === snapshot && s.status !== "superseded");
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
  return fields.flatMap(([field,,old]) => !data.has(field) || Number(data.get(field)) === old ? [] : [{field, value:Number(data.get(field))}]);
}

// A room may be open while the shared dashboard still displays a different proposal.
export function replacedProposal(run: {
  revisedFrom: {id:string} | null; followUp: {proposalId:string|null} | null; result: {status:string};
}) {
  return run.revisedFrom?.id ?? (run.result.status === "usulan_siap" ? run.followUp?.proposalId ?? undefined : undefined);
}

export function safestBranch(branches: {id:string; worstCase:number}[]) {
  return branches.toSorted((a,b) => b.worstCase - a.worstCase)[0]?.id;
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
