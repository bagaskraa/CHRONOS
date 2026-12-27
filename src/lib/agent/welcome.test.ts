import { expect, it } from "vitest";
import { guideUpload, WELCOME, WORRIES } from "@/lib/agent/welcome";
import { CSV_NAMES } from "@/lib/data/upload";

it("offers every worry", () => {
  expect(WELCOME.worries.map((w) => w.id)).toEqual([...WORRIES]);
});

it.each(WORRIES)("asks for one file at a time until all are there: %s", (worry) => {
  const chosen: (typeof CSV_NAMES)[number][] = [];
  for (let guide = guideUpload(worry, chosen); guide.next; guide = guideUpload(worry, chosen)) {
    expect(chosen).not.toContain(guide.next);
    expect(guide.files.map((f) => f.name).toSorted()).toEqual(CSV_NAMES.toSorted());
    chosen.push(guide.next);
  }
  expect(guideUpload(worry, chosen)).toMatchObject({ ready: true, next: null });
  expect(chosen).toHaveLength(worry === "banyak_terbuang" ? 5 : 4);
});

it("starts with the file that proves the worry, and says what is left", () => {
  expect(guideUpload("bahan_mahal", [])).toMatchObject({ next: "pembelian", ready: false });
  expect(guideUpload("bahan_mahal", ["penjualan"]).message).toBe("Sudah dipilih: penjualan. Tinggal belanja bahan, resep, dan biaya tetap.");
});

it("does not hold up an owner who never wrote down waste", () => {
  const guide = guideUpload("banyak_terbuang", ["penjualan", "produk_bahan", "pembelian", "biaya"]);
  expect(guide).toMatchObject({ ready: true, next: "limbah" });
  expect(guide.message).toContain("belum bisa dicek");
});
