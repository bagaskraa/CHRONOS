import { describe, expect, it } from "vitest";
import { asksForStep, isQuestion, wantsAnswer, parseLaterTarget, parseTargetProfit, refusesPromo } from "@/lib/agent/goal";

describe("parseTargetProfit", () => {
  it.each([
    ["Naikkan laba dari 15 juta ke 25 juta", 25_000_000],
    ["naikkan laba saya jadi Rp25 juta.", 25_000_000],
    ["Saya mau laba 25.000.000 per bulan", 25_000_000],
    ["target laba 12,5 jt", 12_500_000],
    ["Laba harus jadi 1,2 miliar dalam 3 bulan", 1_200_000_000],
    ["Harga susu naik ke 24 ribu, saya mau laba jadi 20 juta", 20_000_000],
    ["Laba gue turun terus nih, bingung. Pengennya balik ke Rp25 juta sebulan", 25_000_000],
    ["Susu makin mahal, gimana biar tetap untung Rp25 juta tanpa naikin harga?", 25_000_000],
    ["I want my coffee shop profit to reach Rp25 million a month", 25_000_000],
    ["naikkan laba dari 15 juta ke 25 juta tanpa mengurangi karyawan", 25_000_000],
    ["laba 25jt", 25_000_000],
    ["Pengen untung 25 juta sebulan", 25_000_000],
    ["mau laba 25 jt/bulan", 25_000_000],
    ["laba bersih 25.000.000", 25_000_000],
    ["Laba saya 15 juta, pengen 25 juta", 25_000_000],
    ["omzet 60 juta, target laba 20 juta", 20_000_000],
    ["target 20 juta", 20_000_000],
    ["targetnya 20 juta per bulan", 20_000_000],
    ["laba minimal 18,5 juta", 18_500_000],
    ["laba 1,2 miliar", 1_200_000_000],
    ["laba 25 juta dalam 3 bulan", 25_000_000],
    ["dalam 3 bulan laba jadi 25 juta", 25_000_000],
    ["laba naik 5 juta jadi 20 juta", 20_000_000],
    ["reach profit of 25 million", 25_000_000],
    ["laba 25 juta, modal cuma 2 juta", 25_000_000],
    ["laba 25 juta tapi belanja max 500 ribu", 25_000_000],
    ["laba 20 juta. naikkan jadi 25 juta", 25_000_000],
    ["biar laba gue 25 juta", 25_000_000],
    ["gimana supaya laba saya bisa 25 juta?", 25_000_000],
    ["laba sekarang 15, pengen 25 juta", 25_000_000],
    ["Laba 25 juta, mau buka cabang 50 juta", 25_000_000],
    ["laba turun terus mau jadi 25 juta", 25_000_000],
    ["laba turun ke 15 juta, naikkan jadi 20 juta", 20_000_000],
    ["naikin laba saya ke 25 juta", 25_000_000],
    ["jualan sehari 50 cup, laba pengen 25 juta", 25_000_000],
    ["laba kedai 25 juta bisa ga", 25_000_000],
    ["Tolong bikin kedai saya untung 25 juta per bulan", 25_000_000],
    ["Kedai saya rugi, targetnya untung 5 juta", 5_000_000],
    ["laba jadi 25 juta/bulan", 25_000_000],
    ["laba masih 15 juta padahal target 25 juta", 25_000_000],
    ["increase profit from 15 million to 25 million", 25_000_000],
    ["gaji karyawan 3 juta, laba 15 juta ingin 25 juta", 25_000_000],
  ])("%s", (text, expected) => {
    expect(parseTargetProfit(text)).toBe(expected);
  });

  // An unclear target must lead to a question, never to a guess.
  it.each([
    "Naikkan laba",
    "naikkan laba 10 juta",
    "naikkan laba 20 persen",
    "naikkan laba jadi 25",
    "Harga susu naik ke 24 ribu, tolong dong",
    "Laba turun. Saya mau beli mesin sampai 5 juta",
    "Laba turun. Susu naik ke 24 ribu",
    "Mau balik ke 25 juta",
    "Naikkan laba 10 juta tanpa naikin harga",
    "laba jadi 20 juta atau laba jadi 30 juta",
    "laba sekarang 15 juta mau jadi 25",
    "naikin laba 10 juta",
    "naikkan laba 10%",
    "harga susu naik jadi 24 ribu, laba turun",
    "Rp25 juta",
    "25 juta",
    "laba harian 1 juta",
    "laba per hari 1 juta",
    "laba setahun 300 juta",
    "laba 300 juta per tahun",
    "untung 5 juta per minggu",
    "laba antara 20 sampai 25 juta",
    "laba 20-25 juta",
    "laba jadi dua puluh lima juta",
    "Biar gak rugi",
    "laba jadi 0",
    "laba jadi -5 juta",
    "balik modal 50 juta",
    "tambah laba 5 juta",
    "laba turun 5 juta, balikin",
    "laba turun dari 25 juta ke 15 juta, bantu naikin",
    "Laba turun ke 15 juta",
    "laba anjlok jadi 15 juta gimana dong",
    "laba gue 15 juta sebulan, gimana nih",
    "target omzet 60 juta",
    "dalam setahun laba jadi 25 juta",
    "jangan sampai laba turun ke 15 juta",
    "",
  ])("does not guess: %s", (text) => {
    expect(parseTargetProfit(text)).toBeNull();
  });
});

describe("a later message", () => {
  it.each<[string, boolean, number | null]>([
    ["25 juta aja", true, 25_000_000],
    ["Rp25.000.000", true, 25_000_000],
    ["kurang tau", true, null],
    ["Targetnya ganti jadi 30 juta", false, 30_000_000],
    ["Turunin targetnya jadi 20 juta", false, 20_000_000],
    ["Kalau target dinaikkan ke 30 juta?", false, 30_000_000],
    ["Laba jadi 20 juta aja deh", false, 20_000_000],
    ["Kalau targetnya 30 juta gimana?", false, 30_000_000],
    ["Dari mana laba 26 juta itu?", false, null],
    ["Kenapa laba bisa jadi 26 juta?", false, null],
    ["Harga susu 25 ribu", false, null],
  ])("%s (answer: %s) gives %s", (text, answers, target) => expect(parseLaterTarget(text, answers)).toBe(target));

  it.each(["Kenapa pilih Pemasok C?", "kok labanya turun", "gimana cara hitungnya", "Itu aman ga?", "Which supplier is best"])("%s is a question", (t) => expect(isQuestion(t)).toBe(true));
  it.each(["Naikkan laba dong", "Oke makasih", "Coba yang lain"])("%s is not a question", (t) => expect(isQuestion(t)).toBe(false));
  it.each(["Kenapa laba saya turun?", "Kenapa ganti pemasok?", "Berapa laba kalau tanpa promo?", "Itu aman ga?"])("%s wants an answer", (t) => expect(wantsAnswer(t)).toBe(true));
  it.each(["Kalau tanpa promo gimana?", "Gimana caranya naikin laba?", "Naikkan laba dong"])("%s wants a step", (t) => expect(wantsAnswer(t)).toBe(false));
  it.each(["Coba cara lain", "cariin yang lain dong", "Jangan pakai promo", "lanjutkan"])("%s asks for a step", (t) => expect(asksForStep(t)).toBe(true));
  it.each(["makasih ya", "oh gitu", "Kenapa ganti pemasok?"])("%s does not", (t) => expect(asksForStep(t)).toBe(false));

  it.each([
    "jangan pakai promo", "Laba 25 juta, tanpa promo", "ga mau bikin paket", "gak usah promo", "I want no promo", "jangan kasih diskon", "tidak ingin ada promo lagi",
  ])("%s rules promos out", (t) => expect(refusesPromo([t])).toBe(true));
  it.each([
    "Mau bikin promo biar rame", "tanpa naikin harga tapi pakai promo", "Tanpa naikin harga, bikin promo", "jangan hapus promo", "jangan lupa promo", "jangan kurangi diskon", "jangan cuma promo", "Naikkan laba",
  ])("%s does not", (t) => expect(refusesPromo([t])).toBe(false));
  it("lets the latest word about promos count", () => {
    expect(refusesPromo(["tanpa promo", "yaudah boleh promo deh", "makasih"])).toBe(false);
    expect(refusesPromo(["mau promo", "eh jangan promo"])).toBe(true);
  });
});
