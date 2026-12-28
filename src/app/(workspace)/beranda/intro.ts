import { guideUpload, WELCOME, type Worry } from "@/lib/agent/welcome";
import type { CsvName } from "@/lib/data/csv";
import type { OwnerRules } from "@/lib/policy/echo";
import { human } from "../_ui/format";
import type { Room } from "../ruang/session";

/** What the server has no field for yet. The worry and the owner's rules go into the profile. */
export type Intro = { name: string; notes: CsvName[]; capacity?: number };
export type Answers = Intro & { mood?: Mood; worry?: Worry };

export const moods = {
  baik: { label: "Baik, semangat", reply: "Senang dengarnya. Kita kenalan dulu, ya." },
  capek: { label: "Lumayan capek", reply: "Wajar, urus kedai memang menguras tenaga. Kita pelan-pelan saja." },
  pusing: { label: "Lagi pusing", reply: "Tenang, kita urai satu per satu." },
};
export type Mood = keyof typeof moods;

/** The owner's rules that are a plain yes or no. */
export const limits = [
  ["keepPrices", "Pertahankan harga jual"], ["keepStaff", "Pertahankan jumlah karyawan"], ["sampleBeforeSwitch", "Uji sampel sebelum ganti pemasok"],
] as const;

const guideFor = ({ worry = "tidak_tahu", notes }: Pick<Answers, "worry" | "notes">) => {
  const guide = guideUpload(worry, notes);
  const names = (pick: (file: typeof guide.files[number]) => boolean) =>
    new Intl.ListFormat("id-ID").format(guide.files.filter(pick).map(file => file.label.toLowerCase()));
  return { ...guide, have: names(file => file.done), missing: names(file => file.required && !file.done) };
};

/**
 * One line per turn: what the owner said, how the agent reacts and what it asks next. `from` is the control that gave the answer.
 * Fixed texts without AI. Every question has a place in the data or in the owner's rules, and none asks for a profit target.
 */
export function script(answers: Answers) {
  const { mood, worry, notes, capacity } = answers;
  const name = answers.name.trim();
  const { have, missing, ready } = guideFor(answers);
  const turns: { from?: string; said?: string; reply: string; ask: string }[] = [
    { reply: WELCOME.message, ask: "Apa kabar hari ini?" },
    { from: mood, said: mood && moods[mood].label, reply: mood ? moods[mood].reply : "Kita kenalan dulu, ya.", ask: "Kedaimu namanya apa?" },
    { from: "name", said: name || "Nanti saja", reply: name ? `Salam kenal, ${name}.` : "Tidak apa-apa, namanya bisa diisi nanti.",
      ask: "Apa yang ingin kamu periksa di kedaimu?" },
    { from: worry, said: WELCOME.worries.find(item => item.id === worry)?.label ?? "Belum tahu", reply: guideUpload(worry ?? "tidak_tahu", []).message,
      ask: "Catatan mana yang sudah kamu punya?" },
    { from: "notes", said: human(have) || "Belum ada catatan",
      reply: ready ? "Lengkap. Itu cukup untuk mulai." : notes.length ? `Bagus. Tinggal catatan ${missing}.` : "Tidak apa-apa. Ada templat yang bisa langsung kamu isi.",
      ask: "Saat ramai, sanggup buat berapa porsi per jam?" },
    { from: "capacity", said: capacity ? `${capacity} porsi per jam` : "Belum tahu",
      reply: capacity ? `Oke. Saat menghitung promo, saya batasi di ${capacity} porsi per jam supaya timmu tidak kewalahan.`
        : "Tidak apa-apa. Nanti saya pakai jam tersibuk dari catatan penjualanmu.",
      ask: "Terakhir, batas apa yang harus saya jaga?" },
  ];
  return turns;
}

/** What stays after the greeting. The capacity has the same limits as in the upload form. */
export function introOf({ name, notes, capacity = 0 }: Answers): Intro {
  return { name: name.trim(), notes, capacity: Number.isInteger(capacity) && capacity >= 1 && capacity <= 10_000 ? capacity : undefined };
}

/** The first thing to do on a home page that has no data yet. */
export function firstTask(worry: Worry, notes: CsvName[]) {
  const guide = guideFor({ worry, notes });
  if (guide.ready) return { title: "Catatan wajibmu sudah ada", text: guide.message };
  if (guide.files.some(file => file.required && file.done)) {
    return { title: "Tinggal catatan " + guide.missing, text: "Isi templat yang belum ada, lalu unggah bersama catatan yang sudah kamu punya." };
  }
  const first = guide.files.find(file => file.name === guide.next)!;
  return { title: "Mulai dari catatan " + first.label.toLowerCase(),
    text: worry === "tidak_tahu" ? first.use + " Pakai data dua bulan kalau ada." : guideUpload(worry, []).message };
}

/** What the owner left open, with the question that fills it in. Rules count as open until the owner has confirmed them. */
export function gaps(answers: Answers, rules?: OwnerRules) {
  const { name, worry = "tidak_tahu", notes, capacity } = answers;
  const { ready, missing } = guideFor(answers);
  return [
    !name.trim() && { step: 1, text: "Nama kedai belum diisi" },
    worry === "tidak_tahu" && { step: 2, text: "Masalah utama belum dipilih" },
    !ready && { step: 3, text: notes.length ? `Catatan ${missing} belum ada` : "Catatan yang kamu punya belum ditandai" },
    !capacity && { step: 4, text: "Kapasitas saat ramai belum diisi" },
    !rules && { step: 5, text: "Batas usaha belum kamu pastikan" },
  ].filter(gap => !!gap);
}

/** Simulasi strategi would ask for a profit target first, so it is never the suggestion here. */
export const firstRoom = (worry: Worry): Room => worry === "bahan_mahal" ? "doppelganger" : "blackbox";

/** The name on the board above the shop. */
export function sign(name: string) {
  const full = name.trim() || "Kedaimu";
  const text = full.length > 30 ? full.slice(0, 29).trimEnd() + "…" : full;
  return { text, size: Math.min(30, Math.floor(430 / text.length)) };
}

/** One waiting customer for every ten portions, as far as the pavement allows. */
export const queue = (capacity?: number) => capacity ? Math.min(8, Math.ceil(capacity / 10)) : 0;
