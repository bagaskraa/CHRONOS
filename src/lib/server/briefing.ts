import { formatRupiah } from "@/lib/agent/facts";
import type { Briefing } from "@/lib/agent/events";
import type { Worry } from "@/lib/agent/welcome";
import type { Dataset } from "@/lib/domain/types";
import { investigateMargin, type Cause, type CauseKind } from "@/lib/engine/investigate-margin";
import { averagePrice, computePeriodResult, wasteByIngredient, type PeriodResult } from "@/lib/engine/period-result";
import type { RunningLever } from "@/lib/engine/reality";
import type { Business } from "@/lib/server/business";
import { gapMessage, snapshotIdOf } from "@/lib/server/twin";

/** Profit always moves a little, so a smaller drop than this share is not worth an alarm. */
const DROP = 0.05;
/** A cause that explains less than this share of the drop only distracts. */
const MINOR = 0.05;

const LARGE_UNIT = { g: { factor: 1000, name: "kg" }, ml: { factor: 1000, name: "liter" }, pcs: { factor: 1, name: "pcs" } };

const moved = (what: string, before: number, now: number, show = formatRupiah) => `${what} ${now < before ? "turun" : "naik"} dari ${show(before)} ke ${show(now)}`;

function causeMessage(dataset: Dataset, before: PeriodResult, now: PeriodResult, { kind, ingredient }: Cause): string {
  switch (kind) {
    case "volume": return `${moved("Jumlah terjual", before.units, now.units, (n) => n.toLocaleString("id-ID"))}.`;
    case "bauran_menu": return "Pembeli bergeser ke produk yang untungnya lebih kecil.";
    case "harga_jual": return now.discount > before.discount ? `${moved("Diskon", before.discount, now.discount)}.` : "Harga jual rata-rata turun.";
    case "limbah": {
      const [most] = wasteByIngredient(dataset, dataset.current);
      return `${moved("Nilai bahan terbuang", before.wasteCost ?? 0, now.wasteCost ?? 0)}${most ? `, paling besar dari ${most.ingredient}` : ""}.`;
    }
    case "biaya_tetap": return `${moved("Biaya tetap", before.fixedCost, now.fixedCost)}.`;
    case "harga_bahan": {
      const then = averagePrice(dataset, ingredient!, dataset.previous);
      const today = averagePrice(dataset, ingredient!, dataset.current);
      if (!then?.unit || !today?.unit) return `Harga ${ingredient} naik.`;
      const { factor, name } = LARGE_UNIT[today.unit];
      return `${moved(`Harga ${ingredient}`, Math.round(then.value * factor), Math.round(today.value * factor))} per ${name}.`;
    }
  }
}

const KIND_OF: Record<Exclude<Worry, "tidak_tahu">, CauseKind> = { bahan_mahal: "harga_bahan", pembeli_sepi: "volume", banyak_terbuang: "limbah" };

/** Holds the owner's own hunch against the data, and says so when the data points somewhere else. */
function hunchAnswer(worry: Worry | null, { fell, comparable, causes, before, now }: { fell: boolean; comparable: boolean; causes: Briefing["causes"]; before: PeriodResult; now: PeriodResult }): string | null {
  if (worry === null || worry === "tidak_tahu") return null;
  if (!comparable) return "Dugaanmu belum bisa dicek, karena data untuk membandingkan dua bulan belum lengkap.";
  if (worry === "banyak_terbuang" && now.wasteCost === null) return "Dugaanmu belum bisa dicek, karena bahan terbuang belum dicatat.";
  if (!fell) return "Laba tidak turun berarti dibanding bulan sebelumnya, jadi dugaanmu belum kelihatan dampaknya.";
  // Fewer buyers cannot be the story when just as much was sold.
  const seen = worry === "pembeli_sepi" && now.units >= before.units ? undefined : causes.find((c) => c.kind === KIND_OF[worry]);
  const [top] = causes;
  if (seen && seen === top) return `Dugaanmu cocok dengan data. ${top.message}`;
  if (seen) return `Dugaanmu ada benarnya. ${seen.message} Tapi yang paling menekan laba: ${top.message}`;
  const sold = worry === "pembeli_sepi" ? ` Jumlah terjual ${now.units.toLocaleString("id-ID")}, bulan sebelumnya ${before.units.toLocaleString("id-ID")}.` : "";
  return `Dugaanmu tidak terlihat sebagai penyebab utama di data.${sold} Yang paling menekan laba: ${top.message}`;
}

/**
 * What the agent says first, before anybody asked. It is calculated without AI, so opening the page costs
 * nothing. `goal` starts a run with one click, and only the owner's click does.
 */
export function briefingOf({ item, dataset, report }: Business, waiting: RunningLever[], worry: Worry | null = null): Briefing {
  const found = investigateMargin(dataset);
  const before = computePeriodResult(dataset, dataset.previous);
  const now = computePeriodResult(dataset, dataset.current);
  const hasPrevious = before.units > 0;
  const fell = found.comparable && -found.change > Math.abs(before.profit) * DROP;
  const isLoss = now.profit < 0;

  const causes = !fell ? [] : found.topCauses
    .filter((c) => -c.effect >= -found.change * MINOR)
    .map((c) => ({ ...c, message: causeMessage(dataset, before, now, c) }));

  const target = (targetProfit: number): Briefing["goal"] => ({ text: `Naikkan laba jadi ${formatRupiah(targetProfit)} per bulan`, targetProfit });
  const wished = item.targetProfit !== null && item.targetProfit > now.profit ? target(item.targetProfit) : null;
  // Without a sensible amount the agent asks the owner for one.
  const noLoss: Briefing["goal"] = isLoss ? { text: "Naikkan laba supaya usaha saya tidak rugi lagi", targetProfit: null } : null;

  // Without this note the profit would sound more certain than it is.
  const note = now.wasteCost === null ? " Bahan terbuang belum dicatat, jadi laba sebenarnya bisa lebih kecil." : "";

  const base = {
    scenarioId: item.id,
    snapshotId: snapshotIdOf(dataset),
    period: dataset.current,
    profit: now.profit,
    previousProfit: hasPrevious ? before.profit : null,
    causes,
    hunch: hunchAnswer(worry, { fell, comparable: found.comparable, causes, before, now }),
    dataGaps: found.dataGaps.map((code) => ({ code, message: gapMessage(code) })),
  };

  if (found.dataGaps.some((gap) => gap !== "limbah")) {
    return { ...base, status: "data_kurang", headline: "Ada data yang belum lengkap, jadi labanya belum bisa dipastikan.", goal: null };
  }
  if (waiting.length > 0) {
    return { ...base, status: "menunggu_hasil", headline: "Tindakan yang disetujui sudah jalan. Hasilnya dinilai setelah data bulan berikutnya masuk.", goal: null };
  }
  if (report?.verdict === "di_bawah") {
    const { expected } = report;
    return { ...base, status: "hasil_di_bawah", headline: report.message, goal: expected && expected.base > Math.max(0, now.profit) ? target(expected.base) : wished ?? noLoss };
  }
  if (fell) {
    const drop = `Laba turun ${formatRupiah(-found.change)} dibanding bulan sebelumnya`;
    return {
      ...base,
      status: "laba_turun",
      headline: isLoss ? `${drop}, dan sekarang rugi ${formatRupiah(-now.profit)}.${note}` : `${drop}, jadi ${formatRupiah(now.profit)}.${note}`,
      goal: wished ?? (before.profit > 0 ? target(before.profit) : noLoss),
    };
  }
  if (isLoss) return { ...base, status: "rugi", headline: `Usaha ini rugi ${formatRupiah(-now.profit)} bulan ini.${note}`, goal: wished ?? noLoss };
  return { ...base, status: "aman", headline: `${hasPrevious ? "Tidak ada penurunan laba yang berarti." : "Belum ada bulan sebelumnya untuk dibandingkan."} Laba bulan ini ${formatRupiah(now.profit)}.${note}`, goal: wished };
}
