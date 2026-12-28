import { expect, it } from "vitest";
import { newsFor, newsOf, unreadOf } from "./news";

const calm = { status: "aman" as const, headline: "Tidak ada penurunan laba yang berarti.", hunch: null, causes: [], dataGaps: [], snapshotId: "v1" };
const quiet = { waiting: [], events: [], tasks: [], unmeasured: 0, report: calm };
const drop = { ...calm, status: "laba_turun" as const, headline: "Laba turun Rp1.485.500.", causes: [{ kind: "harga_bahan" as const, ingredient: "susu", effect: -1, message: "Harga susu naik." }] };
const task = { runId: "t1", task: "catat_limbah" as const, ingredient: null, dueAt: "2026-12-28T00:00:00Z", status: "jatuh_tempo" as const };
const all = newsOf({ ...quiet, waiting: [{ id: "p1", title: "Pesan sampel susu" }], tasks: [task], report: drop });

it("stays silent when nothing needs the owner", () => {
  expect(newsOf(quiet)).toEqual([]);
  expect(newsOf({ ...quiet, tasks: [{ ...task, status: "berjalan" }, { ...task, status: "selesai" }] })).toEqual([]);
});
it("puts approvals first, then due work, then what the data shows", () => {
  expect(all.map(n => n.id)).toEqual(["usulan:p1", "tugas:t1", "laporan:v1:laba_turun"]);
  expect(all.map(n => n.kind)).toEqual(["usulan", "tugas", "laporan"]);
  expect(all.map(n => n.room)).toEqual(["chronos", "chronos", "blackbox"]);
  expect(all.map(n => n.href)).toEqual(["/kontrol#persetujuan", "/kontrol#tindakan", "/twin"]);
  expect(all[0].review).toBe("p1");
  expect(all[2]).toMatchObject({ title: "Laba turun Rp1.485.500.", text: "Harga susu naik." });
});
it("drops a proposal that another tab already settled", () => {
  const waiting = [{ id: "p1", title: "Paket hemat" }, { id: "p1", title: "Paket hemat" }];
  expect(newsOf({ ...quiet, waiting })).toHaveLength(1);
  expect(newsOf({ ...quiet, waiting, events: [{ runId: "p1", kind: "approved" }] })).toEqual([]);
});
it("sends a finished month to the evaluation instead of the summary", () => {
  const evaluation = { room: "chronos", label: "Evaluasi bulanan", href: "/kontrol#evaluasi" };
  expect(newsOf({ ...quiet, report: { ...calm, status: "hasil_di_bawah" } })).toMatchObject([evaluation]);
  expect(newsOf({ ...quiet, unmeasured: 1, report: { ...calm, status: "menunggu_hasil" } })).toMatchObject([evaluation]);
});
it("says which record is missing, and prefers the answer to the owner's own hunch", () => {
  const gap = { ...calm, status: "data_kurang" as const, dataGaps: [{ code: "limbah", message: "Limbah belum dicatat." }] };
  expect(newsOf({ ...quiet, report: gap })[0].text).toBe("Limbah belum dicatat.");
  expect(newsOf({ ...quiet, report: { ...drop, hunch: "Dugaanmu cocok." } })[0].text).toBe("Dugaanmu cocok.");
});
it("reports in the room it belongs to, and not what the open talk already shows", () => {
  const ids = (...where: [Parameters<typeof newsFor>[1], string?]) => newsFor(all, ...where).map(n => n.id);
  expect(ids("blackbox")).toEqual(["laporan:v1:laba_turun"]);
  expect(ids("blackbox", "run")).toEqual([]);
  expect(ids("chronos", "other")).toEqual(["usulan:p1", "tugas:t1"]);
  expect(ids("chronos", "p1")).toEqual(["tugas:t1"]);
});
it("counts a proposal and the answer that brought it as one", () => {
  const answer = { room: "chronos" as const, runId: "p1", text: "Pesan sampel susu." };
  expect(unreadOf(all, [answer], [])).toEqual(all);
  expect(unreadOf(all, [{ ...answer, runId: "p2" }], [])).toHaveLength(4);
  expect(unreadOf(all, [], all.map(n => n.id))).toEqual([]);
});
