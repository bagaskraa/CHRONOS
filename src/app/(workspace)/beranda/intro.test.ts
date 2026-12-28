import { expect, it } from "vitest";
import { guideUpload, WELCOME } from "@/lib/agent/welcome";
import { firstRoom, firstTask, gaps, introOf, queue, script, sign, type Answers } from "./intro";

const nothing: Answers = { name: "", notes: [] };
const all: Answers = {
  mood: "capek", name: "Kedai Senja", worry: "bahan_mahal", notes: ["pembelian", "penjualan"], capacity: 40,
};

it("opens with the agent's own welcome and answers what was said before", () => {
  const turns = script(all);
  expect(turns[0].reply).toBe(WELCOME.message);
  expect(turns.map(turn => turn.said)).toEqual([
    undefined, "Lumayan capek", "Kedai Senja", "Bahan makin mahal", "Belanja bahan dan penjualan", "40 porsi per jam",
  ]);
  expect(turns[2].reply).toBe("Salam kenal, Kedai Senja.");
  expect(turns[3].reply).toBe(guideUpload("bahan_mahal", []).message);
  expect(turns[4].reply).toContain("resep dan biaya tetap");
  expect(turns[5].reply).toContain("40 porsi per jam");
});

it("never asks for a profit target before the owner knows the problem", () => {
  for (const { ask, reply } of script(all)) expect(ask + reply).not.toMatch(/target/i);
});

it("accepts every question without an answer and does not fill in a number", () => {
  const turns = script(nothing);
  expect(turns.slice(2).map(turn => turn.said)).toEqual(["Nanti saja", "Belum tahu", "Belum ada catatan", "Belum tahu"]);
  expect(turns[5].reply).toContain("jam tersibuk");
  expect(turns.map(turn => turn.reply).join(" ")).not.toMatch(/undefined|null|NaN|\b0\b/);
});

it("starts the home page with the notes that are still missing", () => {
  expect(firstTask("bahan_mahal", []).title).toBe("Mulai dari catatan belanja bahan");
  expect(firstTask("banyak_terbuang", []).title).toBe("Mulai dari catatan bahan terbuang");
  // Having only the optional file still leaves all four required ones.
  expect(firstTask("banyak_terbuang", ["limbah"]).title).toBe("Mulai dari catatan penjualan");
  expect(firstTask("tidak_tahu", ["penjualan", "produk_bahan", "biaya"]).title).toBe("Tinggal catatan belanja bahan");
  // After a skipped greeting there was no answer to react to.
  expect(firstTask("tidak_tahu", []).text).not.toContain("Tidak apa-apa");
  const ready = firstTask("tidak_tahu", ["penjualan", "produk_bahan", "biaya", "pembelian"]);
  expect(ready.title).toBe("Catatan wajibmu sudah ada");
  // Nothing was uploaded yet, so nothing was read either.
  expect(ready.text).toContain("Unggah");
});

it("points out only what the owner left open", () => {
  const rules = { keepPrices: true, keepStaff: true, sampleBeforeSwitch: true, maxSpendPerAction: 0, maxSpendPerMonth: 0 };
  expect(gaps(nothing).map(gap => gap.step)).toEqual([1, 2, 3, 4, 5]);
  expect(gaps({ ...nothing, worry: "tidak_tahu" }).map(gap => gap.step)).toContain(2);
  expect(gaps(all, rules)).toEqual([{ step: 3, text: "Catatan resep dan biaya tetap belum ada" }]);
  // The waste log is optional, so it is not a gap.
  expect(gaps({ ...all, notes: ["pembelian", "penjualan", "produk_bahan", "biaya"] }, rules)).toEqual([]);
});

it("suggests a room that needs no profit target", () => {
  expect(firstRoom("bahan_mahal")).toBe("doppelganger");
  for (const worry of ["pembeli_sepi", "banyak_terbuang", "tidak_tahu"] as const) expect(firstRoom(worry)).toBe("blackbox");
});

it("leaves out a half-typed capacity that the upload would refuse", () => {
  expect(introOf({ ...all, name: "  Kedai Senja " })).toEqual({ name: "Kedai Senja", notes: ["pembelian", "penjualan"], capacity: 40 });
  for (const capacity of [-5, 0, 1.5, 10_001, undefined]) expect(introOf({ ...all, capacity }).capacity).toBeUndefined();
});

it("keeps the drawing readable for any name and number", () => {
  expect(sign("  ")).toEqual({ text: "Kedaimu", size: 30 });
  expect(sign("Kedai Senja").size).toBe(30);
  const long = sign("Warung Kopi dan Roti Bakar Keluarga Pak Hendra Jaya Abadi");
  expect(long.text).toHaveLength(30);
  expect(long.text.endsWith("…")).toBe(true);
  expect(long.size).toBeGreaterThanOrEqual(13);
  expect([undefined, 1, 40, 10_000].map(queue)).toEqual([0, 1, 4, 8]);
});
