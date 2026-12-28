import type { StreamEvent } from "@/lib/agent/events";
import type { ProposedAction, TestedBranch } from "@/lib/agent/types";
import type { RunRecord, StepLog } from "@/lib/server/store";
import { actionName, label, money } from "./format";

// The live stream and a saved run describe the same work. Both end up as the same list of steps.

export type Call = { tool: string; state: "running" | "done" | "failed"; output?: unknown; ms?: number };
export type Step = { title: string; note: string; state: Call["state"]; ms: number };

type Value = { value: string };
/** The parts of a tool answer that the owner reads here. Every amount was written by the engine. */
type Output = {
  bisa_dibandingkan?: boolean; arah?: string; perubahan?: Value; penyebab?: { jenis: string; bahan?: string }[];
  bahan?: string; kandidat?: unknown[]; biaya_sekarang_per_bulan?: Value | null;
  cabang?: { mencapai_target?: boolean | null; gangguan?: { jenis: string }[] }[];
  violations?: string[];
};

/** The engine itself tests the old strategies again when the owner changes something. That is work, but no tool call. */
const recalculation = (tested: TestedBranch[]): Call => ({ tool: "recalculate", state: "done", output: {
  cabang: tested.map(b => ({ mencapai_target: b.meetsTarget, gangguan: b.stress.map(s => ({ jenis: s.kind })) })),
} satisfies Output });

type Run = { result: { tested: TestedBranch[] } } & Pick<RunRecord, "module" | "revisedFrom">;
export function savedCalls(steps: Pick<StepLog, "tool" | "output" | "ok" | "ms">[], run: Run): Call[] {
  const calls = steps.map(({ tool, output, ok, ms }): Call => ({ tool, output, ms, state: ok ? "done" : "failed" }));
  const { tested } = run.result;
  if (tested.length && (run.revisedFrom || run.module === "domino") && !calls.some(call => call.tool === "simulate_branches")) {
    const ending = calls.findIndex(call => ["propose_action", "ask_owner", "answer_owner"].includes(call.tool));
    calls.splice(ending < 0 ? calls.length : ending, 0, recalculation(tested));
  }
  return calls;
}

export function liveCalls(events: StreamEvent[]): Call[] {
  const calls: Call[] = [];
  for (const event of events) {
    if (event.type === "tool_started") calls.push({ tool: event.tool, state: "running" });
    if (event.type === "recalculated") calls.push(recalculation(event.tested));
    if (event.type !== "tool_finished" && event.type !== "tool_failed") continue;
    const ended: Call = event.type === "tool_finished"
      ? { tool: event.tool, state: "done", output: event.result, ms: event.ms }
      : { tool: event.tool, state: "failed", output: { violations: event.violations }, ms: event.ms };
    const started = calls.findIndex(call => call.tool === event.tool && call.state === "running");
    if (started < 0) calls.push(ended);
    else calls[started] = ended;
  }
  return calls;
}

function finding(tool: string, output: Output, action?: ProposedAction): string {
  switch (tool) {
    case "investigate_margin": {
      if (!output.bisa_dibandingkan) return "Belum ada dua periode lengkap untuk dibandingkan.";
      const cause = output.penyebab?.[0];
      const change = output.arah === "tetap" || !output.perubahan ? "Laba tidak berubah."
        : "Laba " + output.arah + " " + output.perubahan.value.replace(/^[-−+]/, "") + ".";
      return change + (cause ? " Tekanan terbesar dari " + [label(cause.jenis).toLowerCase(), cause.bahan].filter(Boolean).join(" ") + "." : "");
    }
    case "search_suppliers": {
      const count = output.kandidat?.length ?? 0;
      if (!count) return "Belum ada penawaran yang bisa dibandingkan.";
      const now = output.biaya_sekarang_per_bulan?.value;
      return count + " penawaran diperiksa." + (now ? " Biaya saat ini " + now + " per bulan." : "");
    }
    case "recalculate":
    case "simulate_branches": {
      const branches = output.cabang ?? [];
      if (!branches.length) return "";
      const risks = new Set(branches.flatMap(b => b.gangguan?.map(g => g.jenis) ?? [])).size;
      const judged = branches.some(b => typeof b.mencapai_target === "boolean");
      const met = branches.filter(b => b.mencapai_target).length;
      return branches.length + " strategi dihitung" + (risks ? " dan diuji pada " + risks + " gangguan." : ".") +
        (judged ? " " + (met ? met + " mencapai target." : "Belum ada yang mencapai target.") : "");
    }
    case "propose_action":
      if (!action) return "Satu tindakan siap ditinjau.";
      return actionName(action) + (action.type === "pesan_sampel" ? " · " + money(action.cost) : "") + ".";
    case "ask_owner": return "Agen butuh jawabanmu sebelum melanjutkan.";
    case "answer_owner": return "Jawaban disusun dari bukti yang tersedia.";
    default: return "";
  }
}

/** The plan is shown above the list. A refused call disappears once the agent has corrected it. */
export function toSteps(calls: Call[], action?: ProposedAction): Step[] {
  const refused = new Map<string, number>();
  return calls.flatMap((call, index): Step[] => {
    const { tool, state, ms = 0 } = call;
    if (tool === "update_plan") return [];
    const output = (call.output ?? {}) as Output;
    if (state === "failed") {
      if (calls.slice(index + 1).some(next => next.tool === tool)) {
        refused.set(tool, (refused.get(tool) ?? 0) + 1);
        return [];
      }
      return [{ title: label(tool), note: output.violations?.join(" ") || "Tidak lolos pemeriksaan.", state, ms }];
    }
    const retries = refused.get(tool);
    if (state === "done") refused.delete(tool);
    const note = state === "running" ? "" : finding(tool, output, action);
    return [{
      title: label(tool) + (tool === "search_suppliers" && output.bahan ? " " + output.bahan.replaceAll("_", " ") : ""),
      note: note + (retries && state === "done" ? " Lolos setelah " + retries + " perbaikan." : ""),
      state, ms,
    }];
  });
}

/** What the agent is busy with. Between two calls a model is deciding what to do next. */
export function currentWork(events: StreamEvent[]): string {
  const calls = liveCalls(events);
  const running = calls.find(call => call.state === "running");
  if (running) return label(running.tool);
  return calls.length ? "Menentukan langkah berikutnya" : "Membaca data usaha";
}
