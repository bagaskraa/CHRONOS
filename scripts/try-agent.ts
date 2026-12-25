import { rulePlanner } from "@/lib/agent/rule-planner";
import { formatRupiah } from "@/lib/agent/facts";
import { llmModelFromEnv, llmOptionsFromEnv, llmReader } from "@/lib/agent/llm-model";
import { runAgent } from "@/lib/agent/run";
import { ALL_SCENARIOS } from "@/lib/data/all-scenarios";
import { generateDataset } from "@/lib/data/generate";
import { catalogSearch, type SupplierSearch } from "@/lib/suppliers/catalog";
import { EXTRACT_PROMPT } from "@/lib/suppliers/extract";
import { searchKeysFromEnv, webSearch, type SearchKeys } from "@/lib/suppliers/web-search";

// npm run agent -- S1 "Naikkan laba jadi Rp25 juta"
// Shows one run in the terminal. Uses the rule-based stand-in unless --asli is given,
// which calls the real model and needs LLM_API_KEY in .env.local. With TAVILY_API_KEY or
// EXA_API_KEY it also searches the web for suppliers and shows what it found.

function searchWeb(dataset: ReturnType<typeof generateDataset>, keys: SearchKeys): SupplierSearch {
  const search = webSearch({
    dataset,
    keys,
    read: llmReader(llmOptionsFromEnv(), EXTRACT_PROMPT),
    cache: { get: async () => null, put: async () => {} },
    onError: (error) => console.log(`    pencarian: ${error instanceof Error ? error.message : error}`),
  });
  return async (ingredient, signal) => {
    const found = await search(ingredient, signal);
    console.log(`    sumber: ${found.source}, ${found.offers.length} penawaran`);
    for (const o of found.offers) console.log(`    - ${o.name}: ${formatRupiah(o.unitPrice)} per ${o.unit} ${o.source?.url ?? ""}`);
    return found;
  };
}

async function main() {
  const args = process.argv.slice(2);
  const isReal = args.includes("--asli");
  const [id = "S1", goal] = args.filter((a) => a !== "--asli");
  const scenario = ALL_SCENARIOS[id];
  if (!scenario) {
    console.error(`Kasus tidak dikenal: ${id}\nPilihan: ${Object.keys(ALL_SCENARIOS).join(", ")}`);
    process.exit(1);
  }

  const dataset = generateDataset(id, 2026);
  const searchKeys = searchKeysFromEnv(process.env);
  const ownerGoal = goal ?? `Naikkan laba jadi ${formatRupiah(scenario.targetProfit)}`;
  console.log(`[${isReal ? "AI ASLI" : "AI TIRUAN, bukan AI asli"}]\n${scenario.owner}, ${scenario.business.type}: "${ownerGoal}"\n`);

  const result = await runAgent({
    dataset,
    goal: ownerGoal,
    model: isReal ? llmModelFromEnv() : rulePlanner(),
    searchSuppliers: isReal && searchKeys ? searchWeb(dataset, searchKeys) : catalogSearch(dataset),
    onModelError: (error) => console.log(error instanceof Error ? error.message : error),
    onEvent(event) {
      if (event.type === "tool_started") console.log(`> ${event.tool}`);
      if (event.type === "plan") event.steps.forEach((step, i) => console.log(`    ${i + 1}. ${step}`));
      if (event.type === "tool_failed") console.log(`    ditolak: ${event.error}`);
    },
  });

  console.log(`\nHasil: ${result.status} (${result.calls} langkah)`);
  if (result.status === "usulan_siap") {
    const { action, reason, status } = result.proposal;
    const label =
      action.type === "pesan_sampel"
        ? `Pesan sampel ${action.quantity} ${action.unit} ${action.ingredient} dari ${action.supplierName}, ${formatRupiah(action.cost)}`
        : action.type === "kurangi_diskon"
          ? "Kurangi diskon"
          : action.type === "jadwalkan_tugas"
            ? `Tugas ${action.days} hari: ${action.task.replace("_", " ")}${action.ingredient ? ` ${action.ingredient}` : ""}`
            : `Aktifkan ${action.promo === "bundle" ? "paket hemat" : "promo jam sepi"}`;
    console.log(`${label}\n${reason}\nStatus: ${status}`);
  }
  if (result.status === "di_luar_topik") console.log(result.message);
  if (result.status === "jawaban") console.log(result.answer);
  if (result.status === "butuh_jawaban") console.log(result.question);
  if (result.status === "tanpa_usulan") console.log(result.reason);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
