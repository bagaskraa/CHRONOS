import { guideUpload, type Worry } from "@/lib/agent/welcome";
import type { CsvName } from "@/lib/data/csv";
import { isRoom } from "../ruang/session";

export function uploadStep(worry: Worry, chosen: CsvName[], all: boolean, skipWaste = false) {
  const guide = guideUpload(worry, chosen);
  const skip = skipWaste && guide.next === "limbah" && !guide.ready;
  const next = skip ? guide.files.find(f => f.required && !f.done)?.name : guide.next;
  const visible = guide.files.filter(f => all || guide.ready || f.done || f.name === next).map(f => f.name);
  const message = skip && !chosen.length
    ? "Mulai dari penjualan. Kamu bisa menambahkan catatan bahan terbuang nanti."
    : guide.message;
  return { ...guide, visible, next, message };
}

export function afterUpload(destination: string, worry: Worry) {
  return isRoom(destination) ? "/ruang/" + destination + "?worry=" + worry : "/twin";
}
