import { asksForStep, wantsAnswer } from "@/lib/agent/goal";
import type { addOffers, investigate } from "@/lib/agent/tools";
import type { Message, Model } from "@/lib/agent/types";
import type { Lever } from "@/lib/engine/simulate-branches";

type Cause = { jenis: string; bahan?: string };
type Comparison = NonNullable<ReturnType<typeof addOffers>>;
type Fact = { value: string; ref: string };
type Branch = { branchId: string; strategi: Lever[]; mencapai_target: boolean; data_lengkap: boolean; laba: Fact; kasus_terburuk: Fact };
type Simulation = { tanpa_perubahan: Fact; cabang: Branch[] };
type Step = [name: string, args: unknown];

const amount = ({ value }: Fact) => Number(value.replace(/[^\d-]/g, ""));

type Action = { type: string; supplierId?: string; promo?: string };
type Business = { sudah_berjalan: { tindakan: string }[]; bahan_terbuang_termahal: unknown[] | string; pemilik_menolak_promo: boolean };

/** The same words as `sudah_berjalan`. */
const nameOf = ({ type, promo }: Action) => (type === "kurangi_limbah" ? "jadwalkan_tugas kurangi_limbah" : promo ? `${type} ${promo}` : type);

/** Every small action that starts this branch, the most careful one first. */
function actionsOf(levers: Lever[], business: Business): Action[] {
  const supplier = levers.find((l) => l.type === "switch_supplier");
  const has = (type: Lever["type"]) => levers.some((l) => l.type === type);
  const mayPromote = !business.pemilik_menolak_promo;
  return [
    ...(supplier ? [{ type: "pesan_sampel", supplierId: supplier.supplierId }] : []),
    ...(has("reduce_discount") ? [{ type: "kurangi_diskon" }] : []),
    ...(has("bundle") && mayPromote ? [{ type: "aktifkan_promo", promo: "bundle" }] : []),
    ...(has("promo") && mayPromote ? [{ type: "aktifkan_promo", promo: "promo" }] : []),
    ...(has("reduce_waste") && Array.isArray(business.bahan_terbuang_termahal) && business.bahan_terbuang_termahal.length > 0 ? [{ type: "kurangi_limbah" }] : []),
  ];
}

/** When no strategy is left, there is still something small to do. */
function proposeTask(business: Business, tools: string[], tried: number, why: string): Step {
  const isRunning = (task: string) => business.sudah_berjalan.some((r) => r.tindakan === `jadwalkan_tugas ${task}`);
  const tasks = [...(business.bahan_terbuang_termahal === "belum dicatat" ? ["catat_limbah"] : []), "cek_hasil"].filter((t) => !isRunning(t));
  const task = tasks[tried];
  if (!task || !tools.includes("propose_task")) return ["finish", { reason: why }];
  return ["propose_task", {
    task,
    reason: task === "catat_limbah" ? "Bahan terbuang belum dicatat, jadi penghematannya belum bisa dihitung. Catat dulu selama seminggu." : `${why} Cek lagi labanya seminggu lagi.`,
  }];
}

const LEVER_NAMES = { reduce_discount: "Kurangi diskon", bundle: "Paket hemat", promo: "Promo jam sepi", reduce_waste: "Kurangi bahan terbuang" };

/** The code names the strategies that still help. A supplier needs more than a name, so those are left out. */
function testWhatIsLeft(error: string): Step | null {
  const left = Object.entries(LEVER_NAMES).filter(([type]) => new RegExp(`\\b${type}\\b`).test(error));
  return left.length > 0 ? ["simulate_branches", { branches: left.map(([type, name]) => ({ name, levers: [{ type }] })) }] : null;
}

const WAIT = "Langkah dari strategi ini sudah berjalan, jadi tunggu hasilnya dulu.";

function propose({ tanpa_perubahan, cabang }: Simulation, attempt: number, business: Business, refused: string[]): Step | string {
  const better = cabang.filter((b) => amount(b.laba) > amount(tanpa_perubahan));
  const best = better.find((b) => b.mencapai_target) ?? better.sort((a, b) => amount(b.laba) - amount(a.laba))[0];
  if (!best) return "Tidak ada strategi yang lebih baik dari kondisi usaha sekarang.";
  const running = business.sudah_berjalan.map((r) => r.tindakan);
  const all = actionsOf(best.strategi, business);
  const open = all.filter((a) => !running.includes(nameOf(a)) && !refused.includes(nameOf(a)));
  const action = open[attempt];
  if (!action) return running.length > 0 ? WAIT : "Strategi yang ada belum bisa diusulkan karena tidak sesuai aturan pemilik.";

  const ref = `branch_${best.branchId.toLowerCase()}`;
  const outcome = best.mencapai_target
    ? `Laba diperkirakan {{${ref}.profit}} dari target {{goal.profit}} kalau seluruh strateginya dijalankan.`
    : `Target {{goal.profit}} belum tercapai. Strategi terbaik diperkirakan memberi laba {{${ref}.profit}}, jadi mulai dari percobaan kecil.`;
  const gap = best.data_lengkap ? "" : ` Data belum lengkap, perkiraan rendahnya {{${ref}.profit_low}}.`;
  return ["propose_action", { branchId: best.branchId, action, reason: `${outcome}${gap} Kasus terburuk {{${ref}.worst}}.` }];
}

const CAUSE_NAMES: Record<string, string> = {
  volume: "pembeli berkurang", bauran_menu: "menu bermargin kecil lebih laku", harga_jual: "diskon lebih besar", harga_bahan: "harga bahan naik", limbah: "bahan terbuang bertambah", biaya_tetap: "biaya tetap naik",
};

const reply = (answer: string): Step => ["answer_owner", { answer }];

function explainChange(report: ReturnType<typeof investigate>): Step {
  if (!report.bisa_dibandingkan) return reply("Data belum cukup untuk membandingkan laba. Periksa catatan penjualan dan biaya kedua periode.");
  const first = report.penyebab?.[0];
  const cause = first ? ` Tekanan terbesar pada laba berasal dari ${CAUSE_NAMES[first.jenis]}${first.bahan ? ` (${first.bahan})` : ""} dengan dampak ${first.dampak.ref}.` : "";
  const gap = report.data_kurang.length ? " Biaya bahan terbuang belum tercatat." : "";
  return reply(`Laba periode lalu {{profit.previous}}, sekarang {{profit.now}}.${cause}${gap}`);
}

/** The strategy room only switches to a supplier like this, so the supplier room may not recommend another one. */
const isSuitable = (c: Comparison["kandidat"][number], current: Fact | null | undefined) =>
  !!current && c.memenuhi_spesifikasi && amount(c.biaya_per_bulan) < amount(current) && !c.harus_beli_lebih_dari_kebutuhan && c.belum_terverifikasi.length === 0;

function explainSuppliers(comparison?: Comparison & { sumber?: string }): Step {
  if (!comparison) return reply("Biaya pemasok belum bisa dibandingkan. Periksa bahan yang dipilih dan coba lagi.");
  const source = comparison.sumber === "data contoh" ? "katalog contoh" : comparison.sumber ?? "hasil sebelumnya";
  const [first] = comparison.kandidat;
  if (!first) return reply(`Belum ada pemasok yang sesuai di ${source}. Periksa nama dan satuan bahan pada data pembelian.`);
  const now = `Biaya bulanan saat ini ${comparison.biaya_sekarang_per_bulan?.ref ?? "belum diketahui"}. Menurut ${source}, `;
  const best = comparison.kandidat.find((c) => isSuitable(c, comparison.biaya_sekarang_per_bulan));
  if (!best) {
    const gap = first.belum_terverifikasi.length ? " Beberapa rincian biaya masih perlu dikonfirmasi." : "";
    const excess = first.harus_beli_lebih_dari_kebutuhan ? ", tapi minimal pembeliannya melebihi kebutuhanmu" : "";
    return reply(`${now}perkiraan biaya ${first.nama} ${first.biaya_per_bulan.ref}${excess}. Mutu belum diuji.${gap}`);
  }
  const cheaper = first !== best && first.harus_beli_lebih_dari_kebutuhan && amount(first.biaya_per_bulan) < amount(best.biaya_per_bulan)
    ? ` ${first.nama} lebih murah per bulan (${first.biaya_per_bulan.ref}), tapi minimal pembeliannya melebihi kebutuhanmu.` : "";
  return reply(`${now}${best.nama} paling cocok, dengan perkiraan biaya ${best.biaya_per_bulan.ref}.${cheaper} Mutu belum diuji.`);
}

function explainRisk(simulation?: Simulation): Step {
  const safest = simulation?.cabang.toSorted((a, b) => amount(b.kasus_terburuk) - amount(a.kasus_terburuk) || amount(b.laba) - amount(a.laba))[0];
  if (!safest) return reply("Pilih hasil simulasi strategi yang sudah diuji untuk melihat risikonya.");
  const outcome = safest.mencapai_target ? "mencapai target" : "belum mencapai target";
  return reply(`Dalam kasus terburuk, perkiraan laba tertinggi di antara strategi yang diuji adalah ${safest.kasus_terburuk.ref}. Pada kondisi biasa, perkiraan laba strategi ini ${safest.laba.ref} dan ${outcome}.`);
}

/** Limited mode cannot read a question, so it repeats the main numbers and says so. */
function answer(investigation: { penyebab?: Cause[] }, simulation: Simulation | undefined): Step {
  const [cause] = investigation.penyebab ?? [];
  const best = simulation?.cabang.toSorted((a, b) => amount(b.laba) - amount(a.laba))[0];
  return ["answer_owner", {
    answer: [
      "Mode terbatas belum bisa menjawab pertanyaan bebas, jadi ini ringkasannya.",
      `Laba sekarang {{profit.now}}${cause ? `, dan penyebab turunnya yang terbesar adalah ${CAUSE_NAMES[cause.jenis]}${cause.bahan ? `, yaitu ${cause.bahan}` : ""}` : ""}.`,
      ...(best ? [`Strategi dengan perkiraan laba tertinggi memberi {{branch_${best.branchId.toLowerCase()}.profit}}.`] : []),
    ].join(" "),
  }];
}

/**
 * Follows fixed rules on the tool results. It takes the place of the LLM in limited mode and
 * in tests. It is not AI: never present its output as the agent's own thinking.
 */
export function rulePlanner(): Model {
  let count = 0;

  const choose = (messages: Message[], tools: string[]): Step => {
    const results = messages.flatMap((m) => (m.role === "tool" ? [{ name: m.name, result: JSON.parse(m.content) }] : []));
    const last = results.at(-1);
    const later = messages.flatMap((m) => (m.role === "user" && /"(?:hasil_hitung_ulang|pesan_lanjutan)"/.test(m.content) ? [JSON.parse(m.content)] : []))[0];
    const simulation: Simulation | undefined =
      results.findLast((r) => r.name === "simulate_branches" && !r.result.error)?.result ?? later?.hasil_hitung_ulang;

    const [opening] = messages.flatMap((m) => (m.role === "user" && m.content.startsWith("{") && m.content.includes('"kondisi_usaha"') ? [JSON.parse(m.content)] : []));
    const business: Business = opening.kondisi_usaha;
    const investigation = results.find((r) => r.name === "investigate_margin")?.result ?? later?.penyebab ?? {};
    const comparison: Comparison | undefined = results.findLast((r) => r.name === "search_suppliers" && !r.result.error)?.result
      ?? opening.kondisi_usaha.perbandingan_pemasok ?? later?.pemasok?.[0];
    if (opening.ruang === "blackbox") {
      return tools.includes("investigate_margin") ? ["investigate_margin", {}] : explainChange(investigation);
    }
    if (opening.ruang === "doppelganger") {
      return tools.includes("search_suppliers")
        ? ["search_suppliers", { ingredient: opening.kondisi_usaha.bahan_pilihan }]
        : explainSuppliers(comparison);
    }
    if (opening.ruang === "domino") return explainRisk(simulation);
    const message: string = later?.pesan_lanjutan ?? opening.tujuan_pemilik;
    if (tools.includes("answer_owner") && (wantsAnswer(message) || (later && !asksForStep(message) && !tools.includes("simulate_branches")))) return answer(investigation, simulation);

    const isNudge = (r: { result: { error?: string } }) => /^Masih ada strategi/.test(r.result.error ?? "");
    const triedTasks = results.filter((r) => r.name === "propose_task" && !isNudge(r)).length;
    if (last && isNudge(last) && tools.includes("simulate_branches")) {
      const test = testWhatIsLeft(last.result.error);
      if (test) return test;
    }
    if (simulation) {
      const attempts = results.slice(results.findLastIndex((r) => r.name === "simulate_branches") + 1).filter((r) => r.name === "propose_action").length;
      const earlier = later?.pesan_lanjutan ? later.usulan_sebelumnya?.tindakan : undefined;
      const refused = earlier ? [nameOf(earlier.type === "jadwalkan_tugas" ? { type: earlier.task } : earlier)] : [];
      const next = propose(simulation, attempts, business, refused);
      if (typeof next !== "string" && tools.includes(next[0])) return next;
      const why = typeof next === "string" ? next : "Strategi yang ada belum bisa diusulkan karena tidak sesuai aturan pemilik.";
      return proposeTask(business, tools, triedTasks, why);
    }
    if (!last && !later) {
      return ["update_plan", { steps: ["Cari penyebab laba berubah", "Uji beberapa strategi", "Usulkan satu langkah kecil"], reason: "Penyebab perlu diketahui sebelum memilih strategi." }];
    }
    if (tools.includes("ask_owner") && !wantsAnswer(message)) return ["ask_owner", { question: "Laba per bulan yang ingin dicapai berapa rupiah?" }];
    if (last?.name === "update_plan" && tools.includes("investigate_margin")) return ["investigate_margin", {}];

    const causes: Cause[] = investigation.penyebab ?? [];
    if (!comparison && (last?.name === "investigate_margin" || (!last && later)) && causes[0]?.jenis === "harga_bahan" && tools.includes("search_suppliers")) {
      return ["search_suppliers", { ingredient: causes[0].bahan }];
    }
    if (tools.includes("simulate_branches")) {
      const current = comparison?.biaya_sekarang_per_bulan;
      const supplier = comparison?.kandidat.find(
        (c) => !c.pernah_ditolak_pemilik && isSuitable(c, current),
      );
      const change: Lever[] = supplier ? [{ type: "switch_supplier", supplierId: supplier.supplierId }] : [];
      const discount: Lever[] = causes.some((c) => c.jenis === "harga_jual") ? [{ type: "reduce_discount" }] : [];
      const special = change.length > 0 ? { name: "Ganti pemasok", levers: change } : { name: "Kurangi diskon", levers: discount };
      return ["simulate_branches", {
        branches: [
          ...(special.levers.length > 0 ? [special] : []),
          { name: "Paket hemat", levers: [{ type: "bundle" }] },
          { name: "Promo jam sepi", levers: [{ type: "promo" }] },
          { name: "Gabungan", levers: [...change, ...discount, { type: "reduce_waste" }, { type: "bundle" }, { type: "promo" }] },
        ],
      }];
    }
    return proposeTask(business, tools, triedTasks, "Belum ada tindakan yang cukup aman untuk diusulkan dari data yang ada.");
  };

  return {
    async next({ messages, tools }) {
      count += 1;
      const [name, args] = choose(messages, tools.map((t) => t.name));
      return { toolCalls: [{ id: `call_${count}`, name, arguments: JSON.stringify(args) }] };
    },
  };
}
