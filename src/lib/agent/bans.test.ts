import { describe, expect, it } from "vitest";
import { decided, saidNow, type Ban } from "@/lib/agent/bans";

const each = (ban: Ban, expected: boolean | null, messages: string[]) =>
  it.each(messages)(`${ban} ${expected}: %s`, (message) => expect(decided(message, ban)).toBe(expected));

describe("what the owner clearly rules out or allows", () => {
  each("promo", true, [
    "jangan pakai promo", "Laba 25 juta, tanpa promo", "ga mau bikin paket", "gak usah promo", "I want no promo", "jangan kasih diskon", "tidak ingin ada promo lagi",
    "saya gak suka promo", "stop promo", "ogah promo", "promo jangan dulu", "paket gak usah deh", "Bisa bantu naikkan laba? Jangan pakai promo ya.", "kalau bisa jangan pakai promo", "boleh promo. Eh, jangan promo deh",
  ]);
  each("promo", false, [
    "yaudah boleh promo deh", "sekarang boleh promo", "oke promo aja", "promo boleh deh", "Mau bikin promo biar rame", "tanpa naikin harga tapi pakai promo", "Laba Rp12 juta, saya mau jual paket",
    "Tanpa naikin harga, bikin promo", "jangan kurangi porsi, promo boleh", "coba beberapa promo", "Jangan promo. Eh boleh deh pakai promo",
  ]);
  each("promo", null, [
    "Naikkan laba", "Promo kemarin rugi", "oke promo kemarin rugi", "oke, promo kemarin rugi ya", "sudah pakai promo tapi rugi", "Saya mau laba naik dari promo kemarin", "Diskon sekarang terlalu besar",
    "Kenapa harus pakai promo?", "Apa saya perlu bikin promo?", "Kalau pakai promo untungnya berapa?", "Kenapa tanpa promo?", "Kalau tanpa promo hasilnya gimana", "perlu promo gak", "boleh gak pakai promo", "misal tanpa promo",
    "jangan hapus promo", "jangan stop promo", "promo jangan dihapus", "jangan lupa promo", "jangan cuma promo", "jangan kurangi diskon", "jangan kurangin diskon", "jangan ubah diskon", "jangan ganti pemasok",
  ]);
  each("pemasok", true, ["jangan ganti pemasok", "Laba 25 juta tanpa ganti supplier", "ga mau pindah pemasok", "pemasok jangan diganti ya", "jangan cari pemasok baru", "jangan ganti pemasok tapi boleh promo"]);
  each("pemasok", false, ["boleh ganti pemasok", "ganti pemasok aja", "Coba cari pemasok lain", "pemasok boleh diganti", "ganti pemasok gapapa"]);
  each("pemasok", null, [
    "Kenapa ganti pemasok?", "kalau ganti pemasok gimana", "jangan ganti pemasok sebelum uji sampel", "jangan langsung ganti pemasok", "jangan ganti pemasok susu", "jangan ganti ke Pemasok B", "pemasok saya mahal", "jangan pakai promo",
  ]);
  each("diskon", true, ["jangan kurangi diskon", "jangan kurangin diskon", "diskon jangan dikurangi", "tanpa hapus diskon", "pertahankan diskon"]);
  each("diskon", false, ["boleh kurangi diskon", "kurangi diskon aja", "diskon boleh dikurangi"]);
  each("diskon", null, ["Kenapa diskon dikurangi?", "jangan kasih diskon", "diskonnya kebesaran", "tanpa promo"]);
});

describe("within one run", () => {
  it("plans without promos for an owner who supposes it, although that is not remembered", () => {
    expect(saidNow(["Kalau tanpa promo gimana?"], "promo")).toBe(true);
    expect(saidNow(["Kenapa harus pakai promo?"], "promo")).toBeNull();
  });
  it("lets the latest word count, and a question does not take it back", () => {
    expect(saidNow(["tanpa promo", "yaudah boleh promo deh", "makasih"], "promo")).toBe(false);
    expect(saidNow(["mau promo", "eh jangan promo"], "promo")).toBe(true);
    expect(saidNow(["tanpa promo", "Kenapa harus pakai promo?"], "promo")).toBe(true);
  });
});
