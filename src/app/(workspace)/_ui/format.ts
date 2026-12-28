import type { ProposedAction } from "@/lib/agent/types";
import type { PeriodView, ScenarioItem, TwinView } from "@/lib/agent/events";
import type { Range } from "@/lib/domain/types";

const amount = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
export const num = (value: number) => amount.format(value);
export const money = (value: number | null) => value === null ? "Belum dicatat" : (value < 0 ? "−" : "") + "Rp" + num(Math.abs(value));
/** Cents from a pasted receipt are dropped, or "Rp25.000.000,00" would become a hundred times as much. */
const digitsIn = (text: string) => text.replace(/,\d{0,2}$/, "").replace(/^(\D*\d{4,})\.\d{1,2}$/, "$1")
  .replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 15);
/** An amount that somebody types: "25000000" becomes "25.000.000", and the caret stays behind the same digit. */
export function groupAmount(text: string, caret = text.length) {
  const digits = digitsIn(text);
  const value = digits && num(Number(digits));
  let left = digitsIn(text.slice(0, caret)).length;
  let at = 0;
  while (left > 0 && at < value.length) if (value[at++] !== ".") left--;
  return { value, caret: at };
}
/** The fields show dots, so a form gives back "25.000.000". Empty counts as zero. */
export const amountIn = (form: FormData, name: string) => Number(digitsIn(String(form.get(name) ?? "")));

/** The engine writes a hyphen, which lets a line break between the sign and the amount. */
export const minus = (text: string) => text.replace(/-(?=Rp)/g, "−");
export const signed = (value: number) => (value > 0 ? "+" : "") + money(value);
export const range = (r: Range) => r.low === r.high ? money(r.base) : money(r.low) + " – " + money(r.high);
export const day = (iso: string) => new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
export const time = (iso: string) => new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }) + " WIB";
export const period = (p: {start: string; end: string}) => day(p.start) + " – " + day(p.end);
/** Sample figures are never shown without saying so. */
export const shopName = ({ scenario, dataCard }: Pick<TwinView, "scenario" | "dataCard">) => ("seed" in dataCard ? "Contoh · " : "") + business(scenario);
export const business = (s: Pick<ScenarioItem, "name" | "id">) => s.name.startsWith(s.id + " ") ? s.name.slice(s.id.length + 1) : s.name;
export const human = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replaceAll("_", " ");

type Gaps = Pick<PeriodView, "dataGaps">;
export const ingredientPriceMissing = (data: Gaps, ingredient: string) =>
  data.dataGaps.some(gap => gap.code === "harga_bahan:" + ingredient || gap.code === "satuan:" + ingredient);
export const fixed = (data: Gaps & Pick<PeriodView, "fixedCost">) =>
  data.dataGaps.some(gap => gap.code === "biaya_tetap") ? null : data.fixedCost;
export const initialProfit = (branch: { profit: Pick<Range, "base">; costDelta: number; revenueDelta: number }) =>
  branch.profit.base - branch.revenueDelta + branch.costDelta;

export const names: Record<string, string> = {
  owner: "Pemilik", system: "Sistem", reset: "Atur ulang", order: "Pesanan", created: "Dibuat", ok: "Berhasil",
  revision_failed: "Revisi gagal", supplier: "Pemasok", worker: "Layanan pengiriman", email: "Email",
  update_plan: "Susun rencana", investigate_margin: "Periksa perubahan laba", search_suppliers: "Cari pemasok",
  simulate_branches: "Uji strategi", recalculate: "Hitung ulang strategi", propose_action: "Susun usulan", ask_owner: "Tanya pemilik", answer_owner: "Jawab pemilik",
  bundle: "Paket hemat", promo: "Promo jam sepi", kurangi_diskon: "Kurangi diskon", reduce_discount: "Kurangi diskon",
  switch_supplier: "Ganti pemasok", reduce_waste: "Kurangi limbah", kurangi_limbah: "Kurangi limbah",
  catat_limbah: "Catat limbah", cek_hasil: "Periksa laba", harga_bahan_naik: "Harga bahan naik", pemasok_mundur: "Pemasok mundur",
  permintaan_melonjak: "Permintaan melonjak", pending_approval: "Menunggu persetujuan", approved: "Disetujui", rejected: "Ditolak",
  superseded: "Diganti", reverted: "Dikembalikan", executed: "Selesai", executing: "Sedang diproses", failed: "Gagal", unknown: "Belum pasti",
  tidak_diatur: "Layanan belum diatur", tidak_pasti: "Belum pasti",
  wasteSaving: "Penghematan limbah", discountSaving: "Penghematan diskon", bundlePromoOverlap: "Tumpang tindih paket dan promo",
};
export const label = (s: string) => names[s] ?? human(s);

export function actionName(a: ProposedAction) {
  switch (a.type) {
    case "pesan_sampel": return "Pesan sampel " + a.ingredient;
    case "aktifkan_promo": return "Aktifkan " + (a.offer?.name ?? label(a.promo));
    case "kurangi_diskon": return "Kurangi diskon";
    case "jadwalkan_tugas": return label(a.task) + (a.ingredient ? " " + a.ingredient : "");
  }
}

// Plot positive and negative values on the same axis, including losses below zero.
export function scale(values: number[]) {
  const min = Math.min(0, ...values);
  const span = Math.max(0, ...values) - min || 1;
  const position = (n: number) => (n - min) * 100 / span;
  return { position, bar: (from: number, to: number) => ({
    left: position(Math.min(from, to)) + "%", width: Math.abs(to - from) * 100 / span + "%",
  }) };
}

export const delta = (current: number, previous: number) => previous === 0 ? signed(current - previous)
  : (current > previous ? "+" : "") + num(Math.round((current - previous) / Math.abs(previous) * 1000) / 10) + "%";
