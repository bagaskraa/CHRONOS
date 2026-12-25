import { describe, expect, it } from "vitest";
import { runAgent } from "@/lib/agent/run";
import { rulePlanner } from "@/lib/agent/rule-planner";
import type { AgentEvent, FollowUp, Model, ProposedAction, Revision, RunResult } from "@/lib/agent/types";
import { ALL_SCENARIOS } from "@/lib/data/all-scenarios";
import { generateDataset } from "@/lib/data/generate";
import type { Dataset } from "@/lib/domain/types";
import { computePeriodResult } from "@/lib/engine/period-result";
import { simulateBranches, type Lever } from "@/lib/engine/simulate-branches";
import { DEFAULT_RULES } from "@/lib/policy/echo";
import { catalogSearch } from "@/lib/suppliers/catalog";

/** Small and repeatable, so a failing seed can be run again. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** A model that often does something wrong: a closed tool, made-up ids, broken JSON, or a text that is not allowed. */
function confusedModel(random: () => number, dataset: Dataset): Model {
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
  const slips = (chance = 0.12) => random() < chance;
  let suppliers: string[] = [];
  let branches: { branchId: string; strategi: Lever[] }[] = [];

  const words = () => (slips(0.4)
    ? pick(["Laba jadi 99 juta.", "Lihat www.jahat.com", "{{x}}", "<b>pasti untung</b>", "Perkiraan mencapai target.", ""])
    : pick(["Target belum tercapai, uji langkah kecil dulu.", "Laba {{profit.now}}.", "Uji langkah kecil dulu."]));
  const lever = () => {
    const type = slips(0.03) ? "pecat_karyawan" : pick(["switch_supplier", "reduce_waste", "bundle", "promo", "reduce_discount"]);
    if (type !== "switch_supplier") return { type };
    return suppliers.length > 0 || slips() ? { type, supplierId: slips(0.05) ? "tidak-ada" : (pick(suppliers) ?? "A") } : { type: "bundle" };
  };
  const levers = () => {
    const some = [lever(), lever(), lever()].slice(0, 1 + Math.floor(random() * 3));
    return slips(0.05) ? [...some, ...some] : [...new Map(some.map((l) => [l.type, l])).values()];
  };
  const action = ({ type, ...rest }: { type: string }) =>
    type === "switch_supplier" ? { type: "pesan_sampel", ...rest } : type === "bundle" || type === "promo" ? { type: "aktifkan_promo", promo: type } : { type: type === "reduce_waste" ? "kurangi_limbah" : "kurangi_diskon" };

  const args: Record<string, () => unknown> = {
    update_plan: () => ({ steps: [words(), words()], reason: words() }),
    investigate_margin: () => ({}),
    search_suppliers: () => ({ ingredient: slips(0.05) ? "emas" : slips(0.5) ? dataset.mainIngredient : pick(dataset.recipes).ingredient }),
    simulate_branches: () => ({ branches: Array.from({ length: slips(0.05) ? 5 : 1 + Math.floor(random() * 4) }, () => ({ name: slips() ? words() : "Coba", levers: levers() })) }),
    propose_action: () => {
      const branch = pick(branches);
      if (!branch || slips()) return { branchId: pick(["A", "Z"]), action: pick([action(lever()), { type: "kirim_uang", amount: 1 }]), reason: words() };
      return { branchId: branch.branchId, action: action(pick(branch.strategi)), reason: words() };
    },
    ask_owner: () => ({ question: words() }),
    propose_task: () => ({ task: slips(0.05) ? "pecat_karyawan" : pick(["catat_limbah", "cek_hasil"]), reason: words() }),
    answer_owner: () => ({ answer: words() }),
    finish: () => ({ reason: words() }),
  };
  const order = ["investigate_margin", "search_suppliers", "simulate_branches", "propose_action", "propose_task", "answer_owner"];
  return {
    async next({ messages, tools }) {
      const seen = messages.flatMap((m) => ((m.role === "tool" || m.role === "user") && m.content.startsWith("{") ? [JSON.parse(m.content)] : []));
      suppliers = seen.flatMap((c) => [c, ...(c.pemasok ?? [])]).flatMap((c) => (c?.kandidat ?? []).map((k: { supplierId: string }) => k.supplierId));
      branches = seen.flatMap((c) => c.cabang ?? c.hasil_hitung_ulang?.cabang ?? []);
      if (slips(0.03)) return { toolCalls: [], text: "Halo" };
      const one = () => {
        const open = tools.map((t) => t.name).filter((t) => t !== "finish" || tools.length === 1 || slips(0.1));
        const next = order.filter((n) => open.includes(n));
        const name = slips(0.05) ? "execute_approved" : slips() ? pick(order) : slips(0.2) ? pick(open) : (pick(next) ?? pick(open));
        return { id: String(random()), name, arguments: slips(0.03) ? "{rusak" : JSON.stringify((args[name] ?? (() => ({})))()) };
      };
      return { toolCalls: slips(0.2) ? [one(), one()] : [one()] };
    },
  };
}

function leverOf(action: ProposedAction): Lever {
  if (action.type === "pesan_sampel") return { type: "switch_supplier", supplierId: action.supplierId };
  if (action.type === "aktifkan_promo") return { type: action.promo };
  return { type: action.type === "kurangi_diskon" ? "reduce_discount" : "reduce_waste" };
}

function checkResult(result: RunResult, dataset: Dataset, targetProfit: number, assumptions = dataset.assumptions) {
  expect(result.calls).toBeLessThanOrEqual(8);
  const shown = JSON.stringify([result.plan, result.tested.map((b) => b.name), "reason" in result ? result.reason : "", "answer" in result ? result.answer : "", result.status === "usulan_siap" ? result.proposal.reason : ""]);
  expect(shown).not.toMatch(/99 juta|www|<b>|\{\{|\bpasti\b/);
  if (result.status !== "usulan_siap") return;
  const { proposal, offers, tested } = result;
  const { action } = proposal;
  if (proposal.branchId === null) {
    // A task that promises no profit shows no numbers either.
    expect(action.type).toBe("jadwalkan_tugas");
    expect([proposal.branchName, proposal.profit, proposal.worstCase, proposal.meetsTarget]).toEqual([null, null, null, null]);
    if (action.type === "jadwalkan_tugas" && action.task === "catat_limbah") expect(dataset.waste).toBeNull();
    return;
  }
  const branch = tested.find((b) => b.id === proposal.branchId)!;
  // Worked out again from scratch, so nothing the model said can have changed a number.
  const compute = (levers: Lever[]) => simulateBranches({ dataset: { ...dataset, suppliers: offers, assumptions }, targetProfit, branches: [{ id: "X", name: "x", levers }] }).branches[0];
  expect(proposal.profit).toEqual(compute(branch.levers).profit);
  const now = computePeriodResult(dataset, dataset.current).profit;
  expect(proposal.profit!.base).toBeGreaterThan(now);
  const lever = leverOf(action);
  // The one step the owner approves has to help by itself, not lean on the rest of the branch.
  expect(compute([lever]).profit.base).toBeGreaterThan(now);
  if (action.type === "pesan_sampel") {
    expect(offers.find((o) => o.id === action.supplierId)?.meetsSpec).toBe(true);
    expect(action.maxCost).toBeLessThanOrEqual(DEFAULT_RULES.maxSpendPerAction);
    expect(action.maxCost).toBeGreaterThanOrEqual(action.cost);
  }
}

describe("a model that behaves badly", () => {
  it.each(Object.keys(ALL_SCENARIOS))("cannot break a run or a revision of %s", async (id) => {
    const dataset = generateDataset(id, 2026);
    const { targetProfit } = ALL_SCENARIOS[id];
    let proposals = 0;
    for (let seed = 0; seed < 8; seed++) {
      const random = randomFrom(seed);
      const events: AgentEvent[] = [];
      const base = { dataset, goal: "Naikkan laba", targetProfit, searchSuppliers: catalogSearch(dataset), onEvent: (e: AgentEvent) => void events.push(e) };
      let result = await runAgent({ ...base, model: confusedModel(random, dataset) });
      checkResult(result, dataset, targetProfit);
      if (result.status === "usulan_siap") proposals += 1;
      // The owner keeps changing things, more often than anybody would.
      for (let round = 0; round < 3 && result.tested.length > 0; round++) {
        const revision: Revision = {
          cause: random() < 0.5 && result.status === "usulan_siap" ? "usulan_ditolak" : "asumsi_berubah",
          branches: result.tested.map(({ name, levers }) => ({ name, levers })),
          offers: result.offers,
          previousAction: result.status === "usulan_siap" ? result.proposal.action : null,
        };
        const followUp: FollowUp = {
          question: random() < 0.5 ? "Kenapa begitu?" : "Coba yang lain",
          history: [{ question: base.goal, answer: "Coba langkah kecil dulu." }],
          branches: revision.branches,
          offers: revision.offers,
          previousAction: revision.previousAction,
          decision: "menunggu",
        };
        result = await runAgent({ ...base, ...(random() < 0.4 ? { followUp } : { revision }), model: random() < 0.3 ? rulePlanner() : confusedModel(random, dataset) });
        checkResult(result, dataset, targetProfit);
        if (result.status === "usulan_siap") proposals += 1;
        expect(result.tested.length).toBeLessThanOrEqual(8);
      }
      expect(events.at(-1)?.type).toBe("finished");
    }
    expect(proposals).toBeGreaterThan(3);
  });
});
