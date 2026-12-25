import { inPeriod, type Dataset, type SaleRow } from "@/lib/domain/types";

export type Persona = {
  id: string;
  name: string;
  /** Counted from the sales, so these are facts. */
  basis: { shareOfUnits: number; favorite: string; averagePrice: number };
  /** A guess about people nobody has asked. */
  hypothesis: string;
  /** What to try out or ask, to find out whether the guess is right. */
  test: string;
};

const DAY_PARTS = [
  { id: "pagi", name: "Pembeli pagi", from: 0, to: 11, guess: "Mungkin mereka terburu-buru dan ingin dilayani cepat.", test: "Tanyakan ke beberapa pembeli pagi apakah paket yang sudah siap akan membantu." },
  { id: "siang", name: "Pembeli siang", from: 11, to: 15, guess: "Mungkin mereka datang saat istirahat dan membandingkan harga.", test: "Tawarkan paket hemat saat jam istirahat selama seminggu, lalu hitung yang mengambilnya." },
  { id: "sore", name: "Pembeli sore", from: 15, to: 18, guess: "Mungkin mereka mampir sepulang kegiatan dan tidak terburu-buru.", test: "Coba tawarkan produk pendamping saat sore selama seminggu." },
  { id: "malam", name: "Pembeli malam", from: 18, to: 24, guess: "Mungkin mereka datang bersama orang lain.", test: "Catat selama seminggu berapa orang yang datang bersama teman atau keluarga." },
];
const MAX_DAY_PARTS = 2;
/** Fewer discounts than this say nothing about a group. */
const MIN_DISCOUNT_SHARE = 0.1;

const isWeekend = (day: string) => [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
const unitsOf = (sales: SaleRow[]) => sales.reduce((sum, s) => sum + s.quantity, 0);

/** MIRROR: groups of customers as the sales show them. They help to design a trial and predict nothing. */
export function personas(dataset: Dataset): Persona[] {
  const sales = dataset.sales.filter((s) => s.status === "selesai" && inPeriod(s.date, dataset.current));
  const total = unitsOf(sales);
  if (total === 0) return [];

  const persona = (id: string, name: string, group: SaleRow[], hypothesis: string, test: string): Persona => {
    const units = unitsOf(group);
    const byProduct = new Map<string, number>();
    for (const s of group) byProduct.set(s.product, (byProduct.get(s.product) ?? 0) + s.quantity);
    const [favorite] = [...byProduct].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    const revenue = group.reduce((sum, s) => sum + s.quantity * s.unitPrice - s.discount, 0);
    return { id, name, basis: { shareOfUnits: Number((units / total).toFixed(3)), favorite, averagePrice: Math.round(revenue / units) }, hypothesis, test };
  };

  const parts = DAY_PARTS.map((part) => ({ part, group: sales.filter((s) => s.hour >= part.from && s.hour < part.to) }))
    .filter(({ group }) => group.length > 0)
    .sort((a, b) => unitsOf(b.group) - unitsOf(a.group))
    .slice(0, MAX_DAY_PARTS);

  const perDay = (weekend: boolean) => {
    const group = sales.filter((s) => isWeekend(s.date) === weekend);
    return { group, average: unitsOf(group) / Math.max(1, new Set(group.map((s) => s.date)).size) };
  };
  const [weekend, weekday] = [perDay(true), perDay(false)];
  const busier = weekend.average > weekday.average
    ? persona("akhir_pekan", "Pembeli akhir pekan", weekend.group, "Hari Sabtu dan Minggu lebih ramai per harinya. Mungkin mereka punya waktu lebih santai.", "Jalankan penawaran yang sama di hari kerja dan akhir pekan, lalu bandingkan.")
    : persona("hari_kerja", "Pembeli hari kerja", weekday.group, "Hari kerja sama ramai atau lebih ramai per harinya. Mungkin mereka pelanggan rutin di sekitar sini.", "Tanyakan ke pembeli hari kerja seberapa sering mereka datang dalam seminggu.");

  const bargain = sales.filter((s) => s.discount > 0);
  return [
    ...parts.map(({ part, group }) => persona(part.id, part.name, group, part.guess, part.test)),
    busier,
    ...(unitsOf(bargain) / total >= MIN_DISCOUNT_SHARE
      ? [persona("pencari_diskon", "Pencari diskon", bargain, "Cukup banyak pembelian memakai diskon. Mungkin sebagian tetap membeli tanpa diskon.", "Kecilkan diskonnya selama seminggu di satu produk, lalu lihat apakah pembeliannya berkurang.")]
      : []),
  ];
}
