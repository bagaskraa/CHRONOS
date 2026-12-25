import { ALL_SCENARIOS } from "@/lib/data/all-scenarios";
import { GENERATOR_VERSION } from "@/lib/data/generate";
import { PERIODS } from "@/lib/data/scenario";
import type { Dataset } from "@/lib/domain/types";

/** The files in `data/` and the running app use the same seed, so they hold the same numbers. */
export const DATA_SEED = 2026;

/** Where the example data comes from and what it is not good for. PRD section 12.1 wants it on the screen. */
export function dataCard(dataset: Dataset) {
  const scenario = ALL_SCENARIOS[dataset.scenarioId];
  return {
    label: "sintetis — bukan data bisnis nyata",
    seed: DATA_SEED,
    versi_generator: GENERATOR_VERSION,
    rentang_tanggal: { mulai: scenario.unitsBefore ? PERIODS[0].start : dataset.current.start, selesai: PERIODS[2].end },
    periode_dibandingkan: { sebelumnya: dataset.previous, sekarang: dataset.current },
    satuan: { uang: "rupiah", volume: "L atau ml", berat: "kg atau g", lainnya: "pcs" },
    asal_parameter: {
      menu_harga_jual_dan_resep: "asumsi",
      harga_bahan_dan_pemasok: "asumsi",
      jumlah_terjual_dan_jam_ramai: "asumsi",
      limbah: "asumsi",
      biaya_tetap_dan_kapasitas: "asumsi",
      dampak_strategi: "asumsi",
    },
    batas_keberlakuan:
      "Usaha fiktif untuk demo dan pengujian. Tidak mewakili kondisi pasar atau penghematan yang benar-benar terjadi.",
  };
}

/** The same card for the owner's own files. Only the strategy effects are not theirs. */
export function uploadCard(dataset: Dataset) {
  const days = dataset.sales.map((s) => s.date).sort();
  return {
    label: "unggahan — data dari pemilik usaha",
    rentang_tanggal: { mulai: days[0], selesai: days.at(-1)! },
    periode_dibandingkan: { sebelumnya: dataset.previous, sekarang: dataset.current },
    satuan: { uang: "rupiah", volume: "L atau ml", berat: "kg atau g", lainnya: "pcs" },
    asal_parameter: {
      menu_harga_jual_dan_resep: "data pemilik",
      harga_bahan_dan_pemasok: "data pemilik",
      jumlah_terjual_dan_jam_ramai: "data pemilik",
      limbah: dataset.waste === null ? "belum dicatat" : "data pemilik",
      biaya_tetap_dan_kapasitas: "data pemilik",
      dampak_strategi: "angka acuan",
    },
    batas_keberlakuan: "Perhitungan mengikuti isi file. Dampak strategi memakai angka acuan, jadi hasil simulasi adalah perkiraan.",
  };
}
