import { expect, it } from "vitest";
import type { StreamEvent } from "@/lib/agent/events";
import type { TestedBranch } from "@/lib/agent/types";
import { currentWork, liveCalls, savedCalls, toSteps } from "./trace";

const margin = {
  bisa_dibandingkan: true, arah: "turun", perubahan: { value: "-Rp1.485.500" },
  penyebab: [{ jenis: "harga_bahan", bahan: "susu", dampak: { value: "-Rp1.500.000" } }],
};
const started = (tool: string): StreamEvent => ({ type: "tool_started", tool });
const finished = (tool: string, result: unknown, ms = 1): StreamEvent => ({ type: "tool_finished", tool, input: {}, result, ms });
const failed = (tool: string, violations: string[] = []): StreamEvent => ({ type: "tool_failed", tool, violations, ms: 1 });
const branch = (meetsTarget: boolean) => ({ meetsTarget, stress: [{ kind: "pemasok_mundur" }, { kind: "harga_bahan_naik" }] }) as TestedBranch;
const first = { revisedFrom: null, result: { tested: [] } };

it("reads the same steps from the live stream and from the saved run", () => {
  const supplier = { bahan: "biji_kopi", kandidat: [{}, {}], biaya_sekarang_per_bulan: { value: "Rp12.000.000" } };
  const live = toSteps(liveCalls([
    started("update_plan"), finished("update_plan", { ok: true }),
    started("investigate_margin"), finished("investigate_margin", margin),
    started("search_suppliers"), finished("search_suppliers", supplier),
  ]));
  expect(live).toEqual([
    { title: "Periksa perubahan laba", note: "Laba turun Rp1.485.500. Tekanan terbesar dari harga bahan susu.", state: "done", ms: 1 },
    { title: "Cari pemasok biji kopi", note: "2 penawaran diperiksa. Biaya saat ini Rp12.000.000 per bulan.", state: "done", ms: 1 },
  ]);
  expect(toSteps(savedCalls([
    { tool: "investigate_margin", output: margin, ok: true, ms: 1 },
    { tool: "search_suppliers", output: supplier, ok: true, ms: 1 },
  ], first))).toEqual(live);
});

it("replaces a running step with its own result when two calls overlap", () => {
  const calls = liveCalls([
    started("search_suppliers"), started("search_suppliers"),
    finished("search_suppliers", { bahan: "susu", kandidat: [] }),
  ]);
  expect(calls.map(c => c.state)).toEqual(["done", "running"]);
  expect(toSteps(calls)[0].note).toBe("Belum ada penawaran yang bisa dibandingkan.");
});

it("folds a refused call into the corrected one and keeps a final refusal visible", () => {
  const corrected = toSteps(liveCalls([failed("propose_action", ["Melebihi batas."]), finished("propose_action", { ok: true })]),
    { type: "kurangi_diskon" });
  expect(corrected).toMatchObject([{ state: "done", note: "Kurangi diskon. Lolos setelah 1 perbaikan." }]);
  expect(toSteps(liveCalls([failed("propose_action", ["Melebihi batas."])]))).toMatchObject([{ state: "failed", note: "Melebihi batas." }]);
});

it("does not judge strategies that had no target", () => {
  const note = (cabang: unknown[]) => toSteps(liveCalls([finished("simulate_branches", { cabang })]))[0].note;
  expect(note([{ mencapai_target: true, gangguan: [{ jenis: "a" }] }, { mencapai_target: false, gangguan: [{ jenis: "a" }, { jenis: "b" }] }]))
    .toBe("2 strategi dihitung dan diuji pada 2 gangguan. 1 mencapai target.");
  expect(note([{ mencapai_target: null }])).toBe("1 strategi dihitung.");
});

it("shows the recalculation before the new proposal, but never twice", () => {
  const steps = [
    { tool: "investigate_margin", output: margin, ok: true, ms: 1 },
    { tool: "propose_action", output: { ok: true }, ok: true, ms: 1 },
  ];
  const tested = [branch(true), branch(false)];
  const revised = { revisedFrom: { id: "a", cause: "usulan_ditolak" as const }, result: { tested } };
  expect(toSteps(savedCalls(steps, revised)).map(s => s.title)).toEqual(["Periksa perubahan laba", "Hitung ulang strategi", "Susun usulan"]);
  expect(toSteps(savedCalls(steps, revised))[1].note).toBe("2 strategi dihitung dan diuji pada 2 gangguan. 1 mencapai target.");
  expect(savedCalls(steps, { ...revised, revisedFrom: null })).toHaveLength(2);
  const simulated = [...steps, { tool: "simulate_branches", output: {}, ok: true, ms: 1 }];
  expect(savedCalls(simulated, revised)).toHaveLength(3);
  expect(toSteps(liveCalls([{ type: "recalculated", tested }]))[0].title).toBe("Hitung ulang strategi");
});

it("says what the agent is busy with, also between two calls", () => {
  expect(currentWork([])).toBe("Membaca data usaha");
  expect(currentWork([started("simulate_branches")])).toBe("Uji strategi");
  expect(currentWork([started("simulate_branches"), finished("simulate_branches", {})])).toBe("Menentukan langkah berikutnya");
});
