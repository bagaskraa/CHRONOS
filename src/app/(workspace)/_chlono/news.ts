import type { AuditView, Briefing, ShopView } from "@/lib/agent/events";
import { pendingReviews } from "../beranda/entry";
import { label, time } from "../_ui/format";
import type { Room } from "../ruang/session";

/** Something the owner should look at. It goes away once it is settled, not once it has been read. */
export type News = {
  id: string; kind: "usulan" | "tugas" | "laporan"; room: Room; label: string; title: string; text?: string; action: string; href: string;
  /** The proposal to open first, because `href` shows whichever one is open. */
  review?: string;
};

export type Sources = {
  waiting: { id: string; title: string }[];
  events: Pick<AuditView["events"][number], "runId" | "kind">[];
  tasks: Pick<ShopView["tasks"][number], "runId" | "task" | "ingredient" | "dueAt" | "status">[];
  /** Approved changes whose first full month is not in yet. */
  unmeasured: number;
  report: Pick<Briefing, "status" | "headline" | "hunch" | "causes" | "dataGaps" | "snapshotId">;
};

/** What to report in a talk. An investigation answers the finding, and a talk that made a proposal shows that one itself. */
export const newsFor = (news: News[], room: Room, runId?: string) =>
  news.filter(n => n.room === room && (n.kind === "laporan" ? !runId : n.review !== runId));

/** An answer that came while the owner looked elsewhere. */
export type Answer = { room: Room; runId: string; text: string };

/** What the owner has not seen. A proposal and the answer that brought it are one event. */
export function unreadOf(news: News[], answers: Answer[], seen: string[]) {
  const unseen = news.filter(n => !seen.includes(n.id));
  return [...unseen, ...answers.filter(answer => !unseen.some(n => n.review === answer.runId))];
}

/** The most urgent first. Each one belongs to the room that can say more about it. */
export function newsOf({ waiting, events, tasks, unmeasured, report }: Sources): News[] {
  const { status, headline: title, hunch, causes, dataGaps, snapshotId } = report;
  const evaluation = unmeasured > 0 || status === "hasil_di_bawah";
  return [
    ...pendingReviews(waiting, events).map((item): News => ({
      id: "usulan:" + item.id, kind: "usulan", room: "chronos", label: "Menunggu persetujuan", title: item.title,
      action: "Tinjau usulan", href: "/kontrol#persetujuan", review: item.id,
    })),
    ...tasks.filter(item => item.status === "jatuh_tempo").map((item): News => ({
      id: "tugas:" + item.runId, kind: "tugas", room: "chronos", label: "Jatuh tempo · " + time(item.dueAt), title: [label(item.task), item.ingredient].filter(Boolean).join(" "),
      action: "Tinjau tugas", href: "/kontrol#tindakan",
    })),
    ...(status === "aman" ? [] : [{
      id: ["laporan", snapshotId, status].join(":"), kind: "laporan" as const, title, text: (status === "data_kurang" ? dataGaps[0]?.message : hunch || causes[0]?.message) || undefined,
      ...(evaluation ? { room: "chronos" as const, label: "Evaluasi bulanan", action: "Lihat evaluasi", href: "/kontrol#evaluasi" }
        : { room: "blackbox" as const, label: "Temuan terbaru", action: "Lihat ringkasan", href: "/twin" }),
    }]),
  ];
}
