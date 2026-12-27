import type { CsvName } from "@/lib/data/csv";

// The agent before there is any data. Fixed texts without a server or AI, so a page can call this directly.

export const WORRIES = ["bahan_mahal", "pembeli_sepi", "banyak_terbuang", "tidak_tahu"] as const;
export type Worry = (typeof WORRIES)[number];

type Guide = { label: string; key: CsvName; reply: string; exampleId: string };
const GUIDES: Record<Worry, Guide> = {
  bahan_mahal: { label: "Bahan makin mahal", key: "pembelian", reply: "Berarti yang paling penting catatan belanja bahan, supaya harga bulan ini bisa dibandingkan dengan bulan sebelumnya.", exampleId: "S4" },
  pembeli_sepi: { label: "Pembeli sepi", key: "penjualan", reply: "Berarti yang paling penting catatan penjualan, supaya kelihatan jumlah terjualnya benar turun atau tidak.", exampleId: "S2" },
  banyak_terbuang: { label: "Banyak bahan terbuang", key: "limbah", reply: "Berarti yang paling penting catatan bahan terbuang, supaya kelihatan berapa rupiah yang hilang.", exampleId: "S5" },
  tidak_tahu: { label: "Belum tahu", key: "penjualan", reply: "Tidak apa-apa. Saya cari penyebabnya dari datamu. Mulai dari catatan penjualan.", exampleId: "S1" },
};

const FILES: Record<CsvName, { label: string; use: string }> = {
  penjualan: { label: "Penjualan", use: "Apa yang laku, kapan, dan harganya." },
  produk_bahan: { label: "Resep", use: "Bahan yang dipakai untuk satu porsi tiap produk." },
  pembelian: { label: "Belanja bahan", use: "Harga dan jumlah bahan yang dibeli." },
  biaya: { label: "Biaya tetap", use: "Sewa, gaji, dan biaya bulanan lain." },
  limbah: { label: "Bahan terbuang", use: "Bahan yang rusak atau dibuang." },
};

export const WELCOME = {
  message: "Halo, saya bantu cari kenapa laba usahamu naik atau turun, lalu saya hitung langkah yang bisa dicoba.",
  question: "Menurutmu, apa yang paling bikin pusing sekarang?",
  worries: WORRIES.map((id) => ({ id, label: GUIDES[id].label })),
};

export type UploadGuide = {
  message: string;
  /** In the order that helps most with this worry. */
  files: { name: CsvName; label: string; use: string; required: boolean; done: boolean }[];
  /** The file to ask for now. null = nothing is left to ask for. */
  next: CsvName | null;
  /** The required files are there, so they can be sent. */
  ready: boolean;
  /** An example with this problem, for an owner who only wants to look first. */
  exampleId: string;
};

/** What to ask for next. `chosen` are the files that the owner has picked so far; what is in them is checked by the upload. */
export function guideUpload(worry: Worry, chosen: readonly CsvName[]): UploadGuide {
  const { key, reply, exampleId } = GUIDES[worry];
  const names = [key, ...(Object.keys(FILES) as CsvName[]).filter((n) => n !== key)];
  const files = names.map((name) => ({ name, ...FILES[name], required: name !== "limbah", done: chosen.includes(name) }));
  const labels = (list: typeof files) => new Intl.ListFormat("id-ID").format(list.map((f) => f.label.toLowerCase()));
  const done = files.filter((f) => f.done);
  const missing = files.filter((f) => f.required && !f.done);
  const next = files.find((f) => !f.done && (f.required || f.name === key)) ?? null;

  const message = done.length === 0 ? `${reply} Pakai data dua bulan kalau ada.`
    : missing.length > 0 ? `Sudah dipilih: ${labels(done)}. Tinggal ${labels(missing)}.`
    : next ? "File wajibnya sudah lengkap. Tanpa catatan bahan terbuang, dugaanmu belum bisa dicek, tapi penyebab lain tetap saya cari."
    : "Sudah lengkap. Unggah sekarang, nanti saya cek isinya.";
  return { message, files, next: next?.name ?? null, ready: missing.length === 0, exampleId };
}
