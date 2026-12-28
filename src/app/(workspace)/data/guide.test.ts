import { expect, it } from "vitest";
import { uploadStep, afterUpload } from "./guide";

it("asks for one relevant CSV at a time and keeps selected files available for correction", () => {
  const start = uploadStep("bahan_mahal", [], false);
  expect(start.visible).toEqual(["pembelian"]);
  const more = uploadStep("bahan_mahal", ["pembelian"], false);
  expect(more.visible).toEqual(["pembelian", "penjualan"]);
  expect(more.ready).toBe(false);
  expect(uploadStep("bahan_mahal", ["pembelian"], true).visible).toHaveLength(5);
});

it("can continue past missing waste records without marking the required set complete", () => {
  const skip = uploadStep("banyak_terbuang", [], false, true);
  expect(skip.visible).toEqual(["penjualan"]);
  expect(skip.ready).toBe(false);
  const complete = uploadStep("banyak_terbuang", ["penjualan","produk_bahan","pembelian","biaya"], false, true);
  expect(complete.ready).toBe(true);
  expect(complete.visible).toContain("limbah");
  expect(complete.message).toContain("belum bisa dicek");
});

it("returns to the chosen room, defaulting to the summary for standalone or malformed links", () => {
  expect(afterUpload("doppelganger", "bahan_mahal")).toBe("/ruang/doppelganger?worry=bahan_mahal");
  expect(afterUpload("", "tidak_tahu")).toBe("/twin");
  expect(afterUpload("constructor", "tidak_tahu")).toBe("/twin");
});
