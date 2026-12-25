import {
  ASSUMPTIONS, recipe, scaleAssumptions,
  type Business, type Location, type Scenario,
} from "@/lib/data/scenario";
import type { RecipeRow, SupplierOffer } from "@/lib/domain/types";

// Twelve fictional coffee shops. Every number is an assumption, not an observation.
// Price directions follow docs/RISET.md. S1-S3 are fixed by the PRD case study.

export const SCENARIO_IDS = ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "S9", "S10", "S11", "S12"] as const;
export type ScenarioId = (typeof SCENARIO_IDS)[number];

const NEIGHBOURHOOD: Location = {
  name: "Permukiman",
  openHour: 8,
  hourWeights: [6, 9, 9, 8, 10, 4, 4, 4, 9, 11, 10, 9, 7],
  weekendWeight: 1.3,
};
const FAMILY_AREA: Location = { ...NEIGHBOURHOOD, name: "Perumahan keluarga", weekendWeight: 1.6 };
const OFFICE: Location = {
  name: "Perkantoran",
  openHour: 7,
  hourWeights: [14, 16, 10, 7, 6, 12, 10, 6, 5, 7, 7],
  weekendWeight: 0.35,
};
const CAMPUS: Location = {
  name: "Dekat kampus",
  openHour: 10,
  hourWeights: [4, 6, 9, 8, 5, 4, 5, 7, 9, 12, 13, 11, 7],
  weekendWeight: 0.8,
};

const MENU = [
  { product: "Kopi Susu", price: 20_000 },
  { product: "Latte", price: 25_000 },
  { product: "Cappuccino", price: 25_000 },
  { product: "Americano", price: 18_000 },
  { product: "Matcha Latte", price: 28_000 },
  { product: "Roti Bakar", price: 15_000 },
  { product: "Kopi Gula Aren", price: 22_000 },
  { product: "Cokelat", price: 24_000 },
  { product: "Teh Lemon", price: 12_000 },
  { product: "Croissant", price: 20_000 },
];

const RECIPES: RecipeRow[] = [
  ...recipe("Kopi Susu", { susu: [120, "ml"], kopi: [14, "g"], gula: [20, "ml"], cup: [1, "pcs"] }),
  ...recipe("Latte", { susu: [180, "ml"], kopi: [18, "g"], cup: [1, "pcs"] }),
  ...recipe("Cappuccino", { susu: [150, "ml"], kopi: [18, "g"], cup: [1, "pcs"] }),
  ...recipe("Americano", { kopi: [18, "g"], cup: [1, "pcs"] }),
  ...recipe("Matcha Latte", { susu: [160, "ml"], matcha: [8, "g"], gula: [10, "ml"], cup: [1, "pcs"] }),
  ...recipe("Roti Bakar", { roti: [1, "pcs"] }),
  ...recipe("Kopi Gula Aren", { susu: [120, "ml"], kopi: [14, "g"], gula_aren: [25, "ml"], cup: [1, "pcs"] }),
  ...recipe("Cokelat", { susu: [180, "ml"], cokelat: [25, "g"], cup: [1, "pcs"] }),
  ...recipe("Teh Lemon", { teh: [1, "pcs"], gula: [20, "ml"], cup: [1, "pcs"] }),
  ...recipe("Croissant", { croissant: [1, "pcs"] }),
];

const INGREDIENTS: Business["ingredients"] = {
  susu: { unit: "L", price: 24_000 },
  kopi: { unit: "kg", price: 250_000 },
  gula: { unit: "L", price: 40_000 },
  matcha: { unit: "kg", price: 600_000 },
  cup: { unit: "pcs", price: 1_000 },
  roti: { unit: "pcs", price: 6_500 },
  gula_aren: { unit: "L", price: 55_000 },
  cokelat: { unit: "kg", price: 160_000 },
  teh: { unit: "pcs", price: 500 },
  croissant: { unit: "pcs", price: 9_000 },
};

const COFFEE_SHOP: Business = {
  type: "kedai kopi",
  menu: MENU,
  recipes: RECIPES,
  ingredients: INGREDIENTS,
  mainIngredient: "susu",
  capacityProducts: RECIPES.filter((r) => r.ingredient === "cup").map((r) => r.product),
};

const milkOffer = { ingredient: "susu", unit: "L", shipping: 0, shelfLifeDays: 180, meetsSpec: true } as const;

/** The first offer per ingredient is the current supplier. */
export const MILK_SUPPLIERS: SupplierOffer[] = [
  { ...milkOffer, id: "A", name: "Pemasok A", unitPrice: 24_000, minOrder: 0 },
  { ...milkOffer, id: "B", name: "Pemasok B", unitPrice: 20_000, minOrder: 100 },
  { ...milkOffer, id: "C", name: "Pemasok C", unitPrice: 18_500, minOrder: 700 },
];

/** Cheap at first sight, but the listing does not mention shipping. */
const MILK_WITHOUT_SHIPPING: SupplierOffer = {
  ...milkOffer, id: "D", name: "Pemasok D", unitPrice: 19_500, minOrder: 60, shipping: null,
};

const beanOffer = { ingredient: "kopi", unit: "kg", meetsSpec: true } as const;

const BEAN_SUPPLIERS: SupplierOffer[] = [
  { ...beanOffer, id: "KA", name: "Pemasok Kopi A", unitPrice: 310_000, minOrder: 0, shipping: 0, shelfLifeDays: 60 },
  { ...beanOffer, id: "KB", name: "Pemasok Kopi B", unitPrice: 265_000, minOrder: 5, shipping: 150_000, shelfLifeDays: 60 },
  // Lowest price per kg, but the minimum order goes stale before it is used up.
  { ...beanOffer, id: "KC", name: "Pemasok Kopi C", unitPrice: 230_000, minOrder: 150, shipping: 0, shelfLifeDays: 45 },
  // Different beans than the menu needs.
  { ...beanOffer, id: "KD", name: "Pemasok Kopi D", unitPrice: 150_000, minOrder: 10, shipping: 0, shelfLifeDays: 60, meetsSpec: false },
];

export const SCENARIOS: Record<ScenarioId, Scenario> = {
  S1: {
    name: "S1 Kedai Kopi Sehat",
    owner: "Bu Rina",
    business: COFFEE_SHOP,
    location: NEIGHBOURHOOD,
    story: "Pelanggan tetap ramai, tetapi pemasok menaikkan harga susu dari Rp21.000 ke Rp24.000 per liter.",
    targetProfit: 25_000_000,
    unitsBefore: { "Kopi Susu": 1520, Latte: 1010, Cappuccino: 410, Americano: 690, "Matcha Latte": 480, "Roti Bakar": 550 },
    unitsNow: { "Kopi Susu": 1500, Latte: 1000, Cappuccino: 400, Americano: 700, "Matcha Latte": 500, "Roti Bakar": 560 },
    pricesBefore: { susu: 21_000 },
    waste: {
      before: { kopi: 8, roti: 200, matcha: 1.5, gula: 20 },
      now: { kopi: 8, roti: 200, matcha: 1.5, gula: 20 },
    },
    costsBefore: { gaji: 26_000_000, sewa: 10_000_000, listrik_air: 4_000_000, lainnya: 1_760_000 },
    costsNow: { gaji: 26_000_000, sewa: 10_000_000, listrik_air: 4_000_000, lainnya: 1_760_000 },
    capacityPerHour: 40,
    suppliers: MILK_SUPPLIERS,
    assumptions: ASSUMPTIONS,
  },
  S2: {
    name: "S2 Kedai Kopi Tertekan",
    owner: "Pak Dedi",
    business: COFFEE_SHOP,
    location: NEIGHBOURHOOD,
    story: "Pembeli berkurang sekitar 9 persen dan jam siang sepi. Harga bahan tidak berubah.",
    targetProfit: 10_000_000,
    unitsBefore: { "Kopi Susu": 1430, Latte: 715, Cappuccino: 286, Americano: 715, "Matcha Latte": 286, "Roti Bakar": 429 },
    unitsNow: { "Kopi Susu": 1300, Latte: 650, Cappuccino: 260, Americano: 650, "Matcha Latte": 260, "Roti Bakar": 390 },
    waste: {
      before: { kopi: 7, roti: 100, matcha: 1, gula: 10 },
      now: { kopi: 7, roti: 100, matcha: 1, gula: 10 },
    },
    costsBefore: { gaji: 22_000_000, sewa: 9_000_000, listrik_air: 4_000_000, lainnya: 1_900_000 },
    costsNow: { gaji: 22_000_000, sewa: 9_000_000, listrik_air: 4_000_000, lainnya: 1_900_000 },
    capacityPerHour: 40,
    suppliers: MILK_SUPPLIERS,
    assumptions: ASSUMPTIONS,
  },
  S3: {
    name: "S3 Kedai Kopi Tumbuh",
    owner: "Mbak Tia",
    business: COFFEE_SHOP,
    location: NEIGHBOURHOOD,
    story: "Penjualan naik dan laba ikut naik, tetapi barista mulai kewalahan di jam ramai.",
    targetProfit: 35_000_000,
    unitsBefore: { "Kopi Susu": 2025, Latte: 1350, Cappuccino: 540, Americano: 945, "Matcha Latte": 675, "Roti Bakar": 756 },
    unitsNow: { "Kopi Susu": 2250, Latte: 1500, Cappuccino: 600, Americano: 1050, "Matcha Latte": 750, "Roti Bakar": 840 },
    waste: {
      before: { kopi: 8, roti: 200, matcha: 1.5, gula: 20 },
      now: { kopi: 8, roti: 200, matcha: 1.5, gula: 20 },
    },
    costsBefore: { gaji: 38_000_000, sewa: 14_000_000, listrik_air: 6_000_000, lainnya: 2_000_000 },
    costsNow: { gaji: 38_000_000, sewa: 14_000_000, listrik_air: 6_000_000, lainnya: 2_000_000 },
    capacityPerHour: 24,
    suppliers: MILK_SUPPLIERS,
    assumptions: ASSUMPTIONS,
  },
  S4: {
    name: "S4 Harga Biji Kopi Naik",
    owner: "Pak Hendra",
    business: COFFEE_SHOP,
    location: OFFICE,
    story: "Pekerja kantor banyak memesan kopi hitam. Harga biji kopi naik dari Rp250.000 ke Rp310.000 per kg.",
    targetProfit: 20_000_000,
    unitsBefore: { "Kopi Susu": 1410, Latte: 1090, Cappuccino: 500, Americano: 1310, Croissant: 490 },
    unitsNow: { "Kopi Susu": 1400, Latte: 1100, Cappuccino: 500, Americano: 1300, Croissant: 500 },
    pricesNow: { kopi: 310_000 },
    waste: {
      before: { kopi: 8, croissant: 160 },
      now: { kopi: 8, croissant: 160 },
    },
    costsBefore: { gaji: 26_000_000, sewa: 11_000_000, listrik_air: 3_500_000, lainnya: 1_500_000 },
    costsNow: { gaji: 26_000_000, sewa: 11_000_000, listrik_air: 3_500_000, lainnya: 1_500_000 },
    capacityPerHour: 45,
    suppliers: [...BEAN_SUPPLIERS, ...MILK_SUPPLIERS],
    assumptions: ASSUMPTIONS,
  },
  S5: {
    name: "S5 Banyak Terbuang",
    owner: "Bu Wulan",
    business: COFFEE_SHOP,
    location: FAMILY_AREA,
    story: "Stok roti dan croissant ditambah untuk akhir tahun, tetapi banyak yang tidak laku dan dibuang.",
    targetProfit: 13_000_000,
    unitsBefore: { "Kopi Susu": 890, Latte: 705, "Matcha Latte": 300, "Roti Bakar": 910, Cokelat: 395, Croissant: 1090 },
    unitsNow: { "Kopi Susu": 900, Latte: 700, "Matcha Latte": 300, "Roti Bakar": 900, Cokelat: 400, Croissant: 1100 },
    waste: {
      before: { kopi: 4, matcha: 0.5, roti: 150, croissant: 150 },
      now: { kopi: 4, matcha: 1, roti: 450, croissant: 500 },
    },
    costsBefore: { gaji: 22_000_000, sewa: 9_000_000, listrik_air: 3_500_000, lainnya: 1_500_000 },
    costsNow: { gaji: 22_000_000, sewa: 9_000_000, listrik_air: 3_500_000, lainnya: 1_500_000 },
    capacityPerHour: 40,
    suppliers: MILK_SUPPLIERS,
    assumptions: scaleAssumptions(0.9),
  },
  S6: {
    name: "S6 Ramai Tapi Tipis",
    owner: "Mas Bayu",
    business: COFFEE_SHOP,
    location: CAMPUS,
    story: "Ikut perang diskon 20 persen. Antrean lebih panjang, tetapi laba malah turun.",
    targetProfit: 18_000_000,
    unitsBefore: { "Kopi Susu": 1800, Latte: 700, "Matcha Latte": 500, "Roti Bakar": 500, "Kopi Gula Aren": 900, "Teh Lemon": 900 },
    unitsNow: { "Kopi Susu": 2070, Latte: 805, "Matcha Latte": 575, "Roti Bakar": 575, "Kopi Gula Aren": 1035, "Teh Lemon": 1035 },
    discountPctNow: 20,
    waste: {
      before: { kopi: 6, roti: 120, gula: 10 },
      now: { kopi: 6, roti: 120, gula: 10 },
    },
    costsBefore: { gaji: 28_000_000, sewa: 10_000_000, listrik_air: 4_500_000, lainnya: 1_500_000 },
    costsNow: { gaji: 28_000_000, sewa: 10_000_000, listrik_air: 4_500_000, lainnya: 1_500_000 },
    capacityPerHour: 40,
    suppliers: MILK_SUPPLIERS,
    assumptions: ASSUMPTIONS,
    events: [{ start: "2026-11-24", end: "2026-12-23", note: "diskon 20 persen untuk semua menu", factor: 1 }],
  },
  S7: {
    name: "S7 Biaya Tetap Naik",
    owner: "Bu Nur",
    business: COFFEE_SHOP,
    location: NEIGHBOURHOOD,
    story: "Kontrak sewa diperpanjang dengan harga lebih tinggi dan ada satu karyawan paruh waktu baru.",
    targetProfit: 12_000_000,
    unitsBefore: { "Kopi Susu": 1310, Latte: 895, Cappuccino: 400, Americano: 605, Cokelat: 395, Croissant: 395 },
    unitsNow: { "Kopi Susu": 1300, Latte: 900, Cappuccino: 400, Americano: 600, Cokelat: 400, Croissant: 400 },
    waste: {
      before: { kopi: 6, croissant: 100, cokelat: 2 },
      now: { kopi: 6, croissant: 100, cokelat: 2 },
    },
    costsBefore: { gaji: 24_000_000, sewa: 10_000_000, listrik_air: 4_000_000, lainnya: 1_500_000 },
    costsNow: { gaji: 27_000_000, sewa: 13_000_000, listrik_air: 4_000_000, lainnya: 1_500_000 },
    capacityPerHour: 40,
    suppliers: MILK_SUPPLIERS,
    assumptions: scaleAssumptions(0.9),
  },
  S8: {
    name: "S8 Selera Bergeser",
    owner: "Mas Arif",
    business: COFFEE_SHOP,
    location: FAMILY_AREA,
    story: "Jumlah pembeli sama, tetapi banyak yang pindah dari latte dan matcha ke teh yang marginnya kecil.",
    targetProfit: 16_000_000,
    unitsBefore: { "Kopi Susu": 900, Latte: 1300, Americano: 500, "Matcha Latte": 800, "Teh Lemon": 400, Croissant: 300 },
    unitsNow: { "Kopi Susu": 900, Latte: 800, Americano: 500, "Matcha Latte": 400, "Teh Lemon": 1300, Croissant: 300 },
    waste: {
      before: { kopi: 5, matcha: 1.5, croissant: 80 },
      now: { kopi: 5, matcha: 1.5, croissant: 80 },
    },
    costsBefore: { gaji: 24_000_000, sewa: 10_500_000, listrik_air: 4_000_000, lainnya: 1_500_000 },
    costsNow: { gaji: 24_000_000, sewa: 10_500_000, listrik_air: 4_000_000, lainnya: 1_500_000 },
    capacityPerHour: 40,
    suppliers: MILK_SUPPLIERS,
    assumptions: scaleAssumptions(0.8),
  },
  S9: {
    name: "S9 Catatan Bolong",
    owner: "Pak Joko",
    business: COFFEE_SHOP,
    location: NEIGHBOURHOOD,
    story: "Pembeli berkurang, susu naik sedikit, dan bahan yang dibuang tidak pernah dicatat.",
    targetProfit: 15_000_000,
    unitsBefore: { "Kopi Susu": 1375, Latte: 880, Cappuccino: 330, Americano: 660, "Roti Bakar": 440 },
    unitsNow: { "Kopi Susu": 1250, Latte: 800, Cappuccino: 300, Americano: 600, "Roti Bakar": 400 },
    pricesBefore: { susu: 23_000 },
    waste: null,
    costsBefore: { gaji: 20_000_000, sewa: 8_000_000, listrik_air: 3_500_000, lainnya: 1_500_000 },
    costsNow: { gaji: 20_000_000, sewa: 8_000_000, listrik_air: 3_500_000, lainnya: 1_500_000 },
    capacityPerHour: 40,
    suppliers: [...MILK_SUPPLIERS, MILK_WITHOUT_SHIPPING],
    assumptions: scaleAssumptions(0.7),
  },
  S10: {
    name: "S10 Baru Buka",
    owner: "Mbak Dinda",
    business: COFFEE_SHOP,
    location: CAMPUS,
    story: "Baru buka 24 November, jadi belum ada bulan lalu untuk dibandingkan. Bulan pertama masih rugi.",
    targetProfit: 3_000_000,
    unitsBefore: null,
    unitsNow: { "Kopi Susu": 600, Latte: 350, "Kopi Gula Aren": 500, "Teh Lemon": 300, Croissant: 200 },
    waste: {
      before: {  },
      now: { kopi: 4, croissant: 80, gula: 7 },
    },
    costsBefore: { gaji: 14_000_000, sewa: 7_500_000, listrik_air: 2_500_000, lainnya: 1_000_000 },
    costsNow: { gaji: 14_000_000, sewa: 7_500_000, listrik_air: 2_500_000, lainnya: 1_000_000 },
    capacityPerHour: 30,
    suppliers: MILK_SUPPLIERS,
    assumptions: scaleAssumptions(0.4),
  },
  S11: {
    name: "S11 Kampus Libur",
    owner: "Bu Lestari",
    business: COFFEE_SHOP,
    location: CAMPUS,
    story: "Mahasiswa pulang kampung sejak 14 Desember, sehingga penjualan jatuh dan bulan ini rugi.",
    targetProfit: 10_000_000,
    unitsBefore: { "Kopi Susu": 1500, Latte: 600, "Roti Bakar": 500, "Kopi Gula Aren": 1000, "Teh Lemon": 900 },
    unitsNow: { "Kopi Susu": 975, Latte: 390, "Roti Bakar": 325, "Kopi Gula Aren": 650, "Teh Lemon": 585 },
    waste: {
      before: { kopi: 5, roti: 150, gula: 10 },
      now: { kopi: 5, roti: 150, gula: 10 },
    },
    costsBefore: { gaji: 22_000_000, sewa: 10_000_000, listrik_air: 4_000_000, lainnya: 2_000_000 },
    costsNow: { gaji: 22_000_000, sewa: 10_000_000, listrik_air: 4_000_000, lainnya: 2_000_000 },
    capacityPerHour: 40,
    suppliers: MILK_SUPPLIERS,
    assumptions: scaleAssumptions(0.6),
    events: [{ start: "2026-12-14", end: "2026-12-23", note: "libur semester", factor: 0.3 }],
  },
  S12: {
    name: "S12 Kena Semua",
    owner: "Pak Ridwan",
    business: COFFEE_SHOP,
    location: OFFICE,
    story: "Pembeli berkurang, harga susu dan kopi naik, dan sewa ikut naik pada bulan yang sama.",
    targetProfit: 15_000_000,
    unitsBefore: { "Kopi Susu": 1512, Latte: 972, Cappuccino: 432, Americano: 756, "Matcha Latte": 324, "Roti Bakar": 432 },
    unitsNow: { "Kopi Susu": 1400, Latte: 900, Cappuccino: 400, Americano: 700, "Matcha Latte": 300, "Roti Bakar": 400 },
    pricesBefore: { susu: 21_000 },
    pricesNow: { kopi: 310_000 },
    waste: {
      before: { kopi: 7, roti: 150, matcha: 1, gula: 15 },
      now: { kopi: 7, roti: 150, matcha: 1, gula: 15 },
    },
    costsBefore: { gaji: 25_000_000, sewa: 9_000_000, listrik_air: 4_000_000, lainnya: 2_000_000 },
    costsNow: { gaji: 25_000_000, sewa: 11_000_000, listrik_air: 4_000_000, lainnya: 2_000_000 },
    capacityPerHour: 40,
    suppliers: [...MILK_SUPPLIERS, ...BEAN_SUPPLIERS],
    assumptions: ASSUMPTIONS,
    events: [{ start: "2026-12-07", end: "2026-12-09", note: "gedung sebelah direnovasi", factor: 0.6 }],
  },
};
