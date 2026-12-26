import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ALL_SCENARIOS } from "@/lib/data/all-scenarios";
import { PROFILES, SITUATIONS } from "@/lib/data/businesses";
import { datasetToCsv } from "@/lib/data/csv";
import { DATA_SEED, dataCard } from "@/lib/data/data-card";
import { generateDataset } from "@/lib/data/generate";
import { SCENARIO_IDS } from "@/lib/data/scenarios";
import { toBase, type Dataset } from "@/lib/domain/types";
import { investigateMargin, type CauseKind } from "@/lib/engine/investigate-margin";
import { landedCost } from "@/lib/engine/landed-cost";
import { computePeriodResult } from "@/lib/engine/period-result";
import { simulateBranches, type Lever } from "@/lib/engine/simulate-branches";

// npm run data            writes the 12 coffee shops and one example per other business
// npm run data -- --all   also writes every business to data/all, which git ignores

const EXAMPLE_SITUATION = "bahan-naik";

const CAUSE_NAMES: Record<CauseKind, string> = {
  volume: "pembeli berkurang",
  bauran_menu: "menu bermargin kecil lebih laku",
  harga_jual: "diskon",
  harga_bahan: "harga naik",
  limbah: "bahan terbuang",
  biaya_tetap: "biaya tetap naik",
};

const million = (value: number) => (value / 1_000_000).toFixed(1).replace(".", ",");

/** Every strategy at once, with the best supplier that needs no order beyond one month of use. */
function combinedStrategy(dataset: Dataset, targetProfit: number) {
  const { ingredients } = computePeriodResult(dataset, dataset.current);
  const usable = dataset.suppliers.filter((s) => {
    const used = ingredients.find((i) => i.ingredient === s.ingredient);
    if (!used || !s.meetsSpec) return false;
    const cost = landedCost(s, used.usage / toBase(1, s.unit).quantity);
    return cost.leftover === 0 && cost.unverified.length === 0;
  });
  const results = usable.map((supplier) => {
    const levers: Lever[] = [
      { type: "switch_supplier", supplierId: supplier.id },
      { type: "reduce_waste" },
      { type: "bundle" },
      { type: "promo" },
    ];
    return simulateBranches({ dataset, targetProfit, branches: [{ id: "all", name: "all", levers }] }).branches[0];
  });
  return results.reduce((best, r) => (r.profit.base > best.profit.base ? r : best));
}

function writeScenario(id: string, root: string) {
  const scenario = ALL_SCENARIOS[id];
  const dataset = generateDataset(id, DATA_SEED);
  const folder = join("data", root, id);
  mkdirSync(folder, { recursive: true });

  for (const [name, text] of Object.entries(datasetToCsv(dataset))) {
    writeFileSync(join(folder, `${name}.csv`), text);
  }

  const card = {
    skenario: scenario.name,
    jenis_usaha: scenario.business.type,
    pemilik_fiktif: scenario.owner,
    lokasi: scenario.location.name,
    cerita: scenario.story,
    target_laba: scenario.targetProfit,
    kejadian: scenario.events ?? [],
    ...dataCard(dataset),
  };
  writeFileSync(join(folder, "data-card.json"), JSON.stringify(card, null, 2) + "\n");
}

function coffeeShopRow(id: string): string {
  const scenario = ALL_SCENARIOS[id];
  const dataset = generateDataset(id, DATA_SEED);
  const { comparable, previousProfit, currentProfit, topCauses } = investigateMargin(dataset);
  const { profit, worstCase, meetsTarget } = combinedStrategy(dataset, scenario.targetProfit);
  const [cause] = topCauses;
  const causeText = !comparable
    ? "belum bisa dibandingkan"
    : cause
      ? `${CAUSE_NAMES[cause.kind]}${cause.ingredient ? ` (${cause.ingredient})` : ""}`
      : "tidak ada, laba naik";
  const cells = [
    scenario.name, scenario.owner, scenario.story, comparable ? million(previousProfit) : "belum buka", million(currentProfit),
    causeText, million(scenario.targetProfit), `${million(profit.low)} / ${million(profit.base)} / ${million(profit.high)}`,
    million(worstCase), meetsTarget ? "ya" : "tidak",
  ];
  return `| ${cells.join(" | ")} |`;
}

function businessRow(key: string): string {
  const profits = SITUATIONS.map(({ id }) => {
    if (!ALL_SCENARIOS[`${key}-${id}`]) return "–";
    const dataset = generateDataset(`${key}-${id}`, DATA_SEED);
    return million(computePeriodResult(dataset, dataset.current).profit);
  });
  const normal = generateDataset(`${key}-${EXAMPLE_SITUATION}`, DATA_SEED);
  const before = computePeriodResult(normal, normal.previous).profit;
  return `| ${PROFILES[key].type} | ${PROFILES[key].owner} | ${million(before)} | ${profits.join(" | ")} |`;
}

const businessKeys = Object.keys(PROFILES);
for (const id of SCENARIO_IDS) writeScenario(id, "scenarios");
for (const key of businessKeys) writeScenario(`${key}-${EXAMPLE_SITUATION}`, "scenarios");
if (process.argv.includes("--all")) {
  for (const id of Object.keys(ALL_SCENARIOS)) writeScenario(id, "all");
}

const total = Object.keys(ALL_SCENARIOS).length;
const readme = `# Data usaha contoh

Dibuat otomatis oleh \`npm run data\`. Jangan diedit manual.

Ada ${total} kasus: ${SCENARIO_IDS.length} kedai kopi dan ${total - SCENARIO_IDS.length} kasus dari ${businessKeys.length} jenis usaha lain. Semua usaha, pemilik, dan angkanya **sintetis, bukan data bisnis nyata**. Laba dalam juta rupiah per 30 hari.

Cerita, penyebab, dan nama kasus hanya untuk tim. Agen tidak boleh menerimanya, karena agen harus menemukan penyebabnya sendiri.

## Kedai kopi

Demo memakai kedai kopi, sesuai PRD.

| Kedai | Pemilik | Cerita | Laba sebelumnya | Laba sekarang | Penyebab utama | Target | Semua strategi (rendah / tengah / tinggi) | Jika semuanya apes | Target tercapai |
|---|---|---|---:|---:|---|---:|---|---:|---|
${SCENARIO_IDS.map(coffeeShopRow).join("\n")}

- **Jika semuanya apes:** dampak strategi rendah, pemasok baru mundur, dan harga bahan utama naik 40 persen sekaligus.
- Pemasok yang dipakai adalah yang termurah tanpa harus membeli lebih dari kebutuhan sebulan.
- Target dinilai dari angka tengah. Jika ada data yang bolong, dinilai dari angka rendah.

## Usaha lain

Dipakai untuk menguji agen di luar kopi. Isi tabel adalah laba setelah kejadian di judul kolom. Tanda – berarti kejadian itu tidak berlaku.

| Usaha | Pemilik | Bulan normal | ${SITUATIONS.map((s) => s.label).join(" | ")} |
|---|---|---:|${SITUATIONS.map(() => "---:").join("|")}|
${businessKeys.map(businessRow).join("\n")}

CSV yang disimpan di repo hanya kedai kopi dan satu contoh per usaha. Jalankan \`npm run data -- --all\` untuk menulis semuanya ke \`data/all\`.

Semua angka awal adalah asumsi di \`src/lib/data\`, bukan hasil pengamatan.
`;
writeFileSync(join("data", "README.md"), readme);
console.log(`${total} cases ready`);
