import { recipe, scaleAssumptions, type Business, type Location, type Scenario } from "@/lib/data/scenario";
import { toBase, type Assumptions, type SupplierOffer, type Unit } from "@/lib/domain/types";
import type { CauseKind } from "@/lib/engine/investigate-margin";

// Fictional businesses outside coffee, used to test that the engine and the agent are not
// tied to one industry. Each profile is combined with each situation. All numbers are assumptions.

type Amounts = Record<string, number>;

type Profile = {
  type: string;
  owner: string;
  location: Location;
  /** Price, units sold per 30 days, and ingredients per unit. */
  products: Record<string, { price: number; units: number; uses: Record<string, [number, Unit]> }>;
  ingredients: Business["ingredients"];
  mainIngredient: string;
  /** Per 30 days in purchase units. null = this business has next to nothing to throw away. */
  waste: Amounts | null;
  shelfLifeDays: number;
  /** Profit as a share of revenue in a normal month. Fixed costs are derived from it. */
  margin: number;
  /** Customers move from the first product to the second in the menu shift situation. */
  shift: [from: string, to: string];
};

type Situation = {
  id: string;
  label: string;
  /** What investigateMargin should find. null = nothing went wrong or there is nothing to compare. */
  expectedCause: CauseKind | null;
  story: (profile: Profile) => string;
};

const place = (name: string, openHour: number, weekendWeight: number, hourWeights: number[]): Location => ({
  name, openHour, weekendWeight, hourWeights,
});

/** Goods that are sold the way they were bought. */
const resale = (ingredient: string): Record<string, [number, Unit]> => ({ [ingredient]: [1, "pcs"] });

export const PROFILES: Record<string, Profile> = {
  geprek: {
    type: "warung makan",
    owner: "Bu Yati",
    location: place("Dekat kampus", 10, 0.85, [6, 14, 17, 10, 5, 4, 6, 11, 14, 9, 4]),
    products: {
      "Ayam Geprek": { price: 18_000, units: 1500, uses: { ayam: [180, "g"], beras: [100, "g"], cabai: [20, "g"], minyak: [30, "ml"], kemasan: [1, "pcs"] } },
      "Geprek Keju": { price: 23_000, units: 500, uses: { ayam: [180, "g"], beras: [100, "g"], cabai: [20, "g"], minyak: [30, "ml"], keju: [25, "g"], kemasan: [1, "pcs"] } },
      "Telur Geprek": { price: 13_000, units: 400, uses: { telur: [1, "pcs"], beras: [100, "g"], cabai: [20, "g"], minyak: [30, "ml"], kemasan: [1, "pcs"] } },
      "Es Teh": { price: 5_000, units: 1400, uses: { teh: [1, "pcs"], gula: [20, "g"], gelas: [1, "pcs"] } },
    },
    ingredients: {
      ayam: { unit: "kg", price: 38_000 }, beras: { unit: "kg", price: 14_000 }, cabai: { unit: "kg", price: 60_000 },
      minyak: { unit: "L", price: 19_000 }, keju: { unit: "kg", price: 110_000 }, telur: { unit: "pcs", price: 2_000 },
      teh: { unit: "pcs", price: 400 }, gula: { unit: "kg", price: 18_000 }, kemasan: { unit: "pcs", price: 700 }, gelas: { unit: "pcs", price: 500 },
    },
    mainIngredient: "ayam",
    waste: { ayam: 6, cabai: 3, beras: 5 },
    shelfLifeDays: 7,
    margin: 0.13,
    shift: ["Geprek Keju", "Telur Geprek"],
  },
  laundry: {
    type: "laundry kiloan",
    owner: "Pak Slamet",
    location: place("Permukiman", 7, 1.4, [10, 14, 13, 9, 7, 6, 5, 6, 9, 11, 10]),
    products: {
      "Cuci Setrika (kg)": { price: 8_000, units: 2600, uses: { deterjen: [20, "ml"], pewangi: [10, "ml"], gas: [60, "g"], plastik: [1, "pcs"] } },
      "Cuci Lipat (kg)": { price: 6_000, units: 1200, uses: { deterjen: [20, "ml"], pewangi: [10, "ml"], gas: [50, "g"], plastik: [1, "pcs"] } },
      "Kilat Satu Hari (kg)": { price: 13_000, units: 500, uses: { deterjen: [20, "ml"], pewangi: [10, "ml"], gas: [80, "g"], plastik: [1, "pcs"] } },
      "Bed Cover": { price: 30_000, units: 160, uses: { deterjen: [80, "ml"], pewangi: [30, "ml"], gas: [300, "g"], plastik: [2, "pcs"] } },
      "Cuci Sepatu": { price: 35_000, units: 120, uses: { deterjen: [40, "ml"], plastik: [1, "pcs"] } },
    },
    ingredients: {
      gas: { unit: "kg", price: 19_000 }, deterjen: { unit: "L", price: 22_000 }, pewangi: { unit: "L", price: 30_000 }, plastik: { unit: "pcs", price: 300 },
    },
    mainIngredient: "gas",
    waste: null,
    shelfLifeDays: 365,
    margin: 0.15,
    shift: ["Kilat Satu Hari (kg)", "Cuci Lipat (kg)"],
  },
  kelontong: {
    type: "toko kelontong",
    owner: "Bu Tuti",
    location: place("Permukiman", 6, 1.1, [8, 9, 7, 6, 6, 5, 5, 5, 6, 8, 10, 10, 9, 6]),
    products: {
      "Beras 5 kg": { price: 76_000, units: 260, uses: resale("beras 5 kg") },
      "Minyak Goreng 1 L": { price: 20_500, units: 420, uses: resale("minyak goreng 1 L") },
      "Telur 1 kg": { price: 31_000, units: 380, uses: resale("telur 1 kg") },
      "Gula 1 kg": { price: 19_000, units: 300, uses: resale("gula 1 kg") },
      "Mi Instan": { price: 3_500, units: 2600, uses: resale("mi instan") },
      "Kopi Saset": { price: 2_000, units: 1800, uses: resale("kopi saset") },
      "Air Mineral": { price: 4_000, units: 1500, uses: resale("air mineral") },
      "Sabun Mandi": { price: 5_500, units: 400, uses: resale("sabun mandi") },
    },
    ingredients: {
      "beras 5 kg": { unit: "pcs", price: 67_000 }, "minyak goreng 1 L": { unit: "pcs", price: 18_000 }, "telur 1 kg": { unit: "pcs", price: 27_500 },
      "gula 1 kg": { unit: "pcs", price: 17_000 }, "mi instan": { unit: "pcs", price: 2_900 }, "kopi saset": { unit: "pcs", price: 1_500 },
      "air mineral": { unit: "pcs", price: 2_600 }, "sabun mandi": { unit: "pcs", price: 4_200 },
    },
    mainIngredient: "beras 5 kg",
    waste: { "telur 1 kg": 8, "mi instan": 20 },
    shelfLifeDays: 180,
    margin: 0.05,
    shift: ["Air Mineral", "Kopi Saset"],
  },
  roti: {
    type: "toko roti",
    owner: "Mas Galih",
    location: place("Perumahan keluarga", 6, 1.5, [12, 15, 12, 9, 7, 6, 5, 6, 9, 10, 9]),
    products: {
      "Roti Tawar": { price: 18_000, units: 700, uses: { tepung: [300, "g"], mentega: [30, "g"], gula: [30, "g"], kemasan: [1, "pcs"] } },
      "Roti Cokelat": { price: 9_000, units: 1800, uses: { tepung: [60, "g"], mentega: [10, "g"], cokelat: [20, "g"], kemasan: [1, "pcs"] } },
      "Donat": { price: 7_000, units: 1600, uses: { tepung: [45, "g"], mentega: [8, "g"], gula: [15, "g"], kemasan: [1, "pcs"] } },
      "Bolu": { price: 45_000, units: 220, uses: { tepung: [200, "g"], mentega: [150, "g"], telur: [5, "pcs"], gula: [180, "g"], kotak: [1, "pcs"] } },
      "Kue Ulang Tahun": { price: 185_000, units: 60, uses: { tepung: [400, "g"], mentega: [350, "g"], telur: [8, "pcs"], gula: [350, "g"], cokelat: [150, "g"], kotak: [1, "pcs"] } },
    },
    ingredients: {
      mentega: { unit: "kg", price: 95_000 }, tepung: { unit: "kg", price: 13_000 }, gula: { unit: "kg", price: 18_000 },
      cokelat: { unit: "kg", price: 120_000 }, telur: { unit: "pcs", price: 2_000 }, kemasan: { unit: "pcs", price: 400 }, kotak: { unit: "pcs", price: 4_500 },
    },
    mainIngredient: "mentega",
    waste: { tepung: 10, mentega: 4, cokelat: 3 },
    shelfLifeDays: 60,
    margin: 0.12,
    shift: ["Bolu", "Donat"],
  },
  barbershop: {
    type: "barbershop",
    owner: "Bang Rizal",
    location: place("Pinggir jalan", 10, 1.9, [5, 7, 7, 7, 8, 9, 11, 13, 13, 11, 9]),
    products: {
      "Potong Rambut": { price: 35_000, units: 620, uses: { silet: [1, "pcs"], tisu: [2, "pcs"] } },
      "Potong dan Keramas": { price: 45_000, units: 260, uses: { silet: [1, "pcs"], sampo: [15, "ml"], tisu: [3, "pcs"] } },
      "Cukur Jenggot": { price: 20_000, units: 180, uses: { silet: [1, "pcs"], tisu: [1, "pcs"] } },
      "Semir Rambut": { price: 90_000, units: 70, uses: { "cat rambut": [1, "pcs"], sampo: [15, "ml"], tisu: [4, "pcs"] } },
      "Pomade": { price: 75_000, units: 45, uses: resale("pomade") },
    },
    ingredients: {
      "cat rambut": { unit: "pcs", price: 32_000 }, pomade: { unit: "pcs", price: 42_000 }, silet: { unit: "pcs", price: 1_500 },
      sampo: { unit: "L", price: 60_000 }, tisu: { unit: "pcs", price: 200 },
    },
    mainIngredient: "cat rambut",
    waste: null,
    shelfLifeDays: 365,
    margin: 0.16,
    shift: ["Potong dan Keramas", "Cukur Jenggot"],
  },
  bengkel: {
    type: "bengkel motor",
    owner: "Pak Agus",
    location: place("Pinggir jalan", 8, 1.2, [13, 14, 13, 11, 8, 8, 10, 12, 11]),
    products: {
      "Ganti Oli": { price: 65_000, units: 320, uses: resale("oli") },
      "Servis Ringan": { price: 75_000, units: 180, uses: resale("cairan pembersih") },
      "Ganti Ban": { price: 235_000, units: 60, uses: resale("ban") },
      "Ganti Kampas Rem": { price: 75_000, units: 110, uses: resale("kampas rem") },
      "Tambal Ban": { price: 15_000, units: 260, uses: resale("karet tambal") },
    },
    ingredients: {
      oli: { unit: "pcs", price: 45_000 }, ban: { unit: "pcs", price: 180_000 }, "kampas rem": { unit: "pcs", price: 42_000 },
      "cairan pembersih": { unit: "pcs", price: 8_000 }, "karet tambal": { unit: "pcs", price: 2_000 },
    },
    mainIngredient: "oli",
    waste: null,
    shelfLifeDays: 720,
    margin: 0.14,
    shift: ["Servis Ringan", "Tambal Ban"],
  },
  baju: {
    type: "toko baju online",
    owner: "Mbak Rara",
    location: place("Online", 9, 1.2, [4, 5, 6, 8, 6, 5, 5, 6, 7, 10, 14, 14, 10]),
    products: {
      "Kaos": { price: 79_000, units: 420, uses: { "kaos polos": [1, "pcs"], kemasan: [1, "pcs"] } },
      "Kemeja": { price: 149_000, units: 160, uses: { kemeja: [1, "pcs"], kemasan: [1, "pcs"] } },
      "Hijab": { price: 45_000, units: 380, uses: { hijab: [1, "pcs"], kemasan: [1, "pcs"] } },
      "Celana": { price: 169_000, units: 110, uses: { celana: [1, "pcs"], kemasan: [1, "pcs"] } },
    },
    ingredients: {
      "kaos polos": { unit: "pcs", price: 38_000 }, kemeja: { unit: "pcs", price: 82_000 }, hijab: { unit: "pcs", price: 21_000 },
      celana: { unit: "pcs", price: 92_000 }, kemasan: { unit: "pcs", price: 1_500 },
    },
    mainIngredient: "kaos polos",
    waste: { "kaos polos": 6, hijab: 5, kemeja: 3 },
    shelfLifeDays: 720,
    margin: 0.1,
    shift: ["Kemeja", "Hijab"],
  },
  percetakan: {
    type: "percetakan dan fotokopi",
    owner: "Koh Andi",
    location: place("Dekat kampus", 8, 0.4, [10, 12, 13, 11, 9, 11, 12, 10, 7, 5]),
    products: {
      "Fotokopi (10 lembar)": { price: 3_000, units: 5200, uses: { kertas: [10, "pcs"], tinta: [3, "ml"] } },
      "Cetak Warna": { price: 2_500, units: 3200, uses: { kertas: [1, "pcs"], tinta: [4, "ml"] } },
      "Jilid": { price: 9_000, units: 420, uses: { sampul: [1, "pcs"] } },
      "Spanduk (meter)": { price: 35_000, units: 180, uses: { "bahan spanduk": [1, "pcs"], tinta: [20, "ml"] } },
      "Stiker (lembar)": { price: 15_000, units: 300, uses: { "kertas stiker": [1, "pcs"], tinta: [8, "ml"] } },
    },
    ingredients: {
      kertas: { unit: "pcs", price: 110 }, tinta: { unit: "L", price: 180_000 }, sampul: { unit: "pcs", price: 3_000 },
      "bahan spanduk": { unit: "pcs", price: 14_000 }, "kertas stiker": { unit: "pcs", price: 4_500 },
    },
    mainIngredient: "kertas",
    waste: { kertas: 2000, "bahan spanduk": 10, "kertas stiker": 20 },
    shelfLifeDays: 365,
    margin: 0.13,
    shift: ["Stiker (lembar)", "Fotokopi (10 lembar)"],
  },
  petshop: {
    type: "toko hewan peliharaan",
    owner: "Mbak Nisa",
    location: place("Perumahan keluarga", 9, 1.6, [6, 9, 10, 9, 8, 8, 9, 11, 12, 10, 8]),
    products: {
      "Makanan Kucing 1 kg": { price: 65_000, units: 520, uses: resale("makanan kucing") },
      "Pasir Kucing 5 L": { price: 38_000, units: 340, uses: resale("pasir kucing") },
      "Mandi Kucing": { price: 75_000, units: 170, uses: { "sampo hewan": [40, "ml"], tisu: [3, "pcs"] } },
      "Vitamin": { price: 55_000, units: 110, uses: resale("vitamin") },
      "Mainan": { price: 25_000, units: 130, uses: resale("mainan") },
    },
    ingredients: {
      "makanan kucing": { unit: "pcs", price: 51_000 }, "pasir kucing": { unit: "pcs", price: 27_000 }, "sampo hewan": { unit: "L", price: 90_000 },
      tisu: { unit: "pcs", price: 200 }, vitamin: { unit: "pcs", price: 38_000 }, mainan: { unit: "pcs", price: 14_000 },
    },
    mainIngredient: "makanan kucing",
    waste: { "makanan kucing": 8, vitamin: 6 },
    shelfLifeDays: 300,
    margin: 0.08,
    shift: ["Mandi Kucing", "Mainan"],
  },
  bunga: {
    type: "toko bunga",
    owner: "Bu Sekar",
    location: place("Pusat kota", 8, 1.7, [7, 10, 12, 11, 9, 8, 9, 12, 12, 10]),
    products: {
      "Buket Kecil": { price: 85_000, units: 150, uses: { mawar: [5, "pcs"], daun: [3, "pcs"], "kertas buket": [1, "pcs"] } },
      "Buket Besar": { price: 260_000, units: 55, uses: { mawar: [20, "pcs"], daun: [8, "pcs"], "kertas buket": [2, "pcs"] } },
      "Bunga Meja": { price: 150_000, units: 50, uses: { mawar: [8, "pcs"], krisan: [6, "pcs"], vas: [1, "pcs"] } },
      "Papan Bunga": { price: 450_000, units: 16, uses: { krisan: [60, "pcs"], papan: [1, "pcs"] } },
    },
    ingredients: {
      mawar: { unit: "pcs", price: 6_000 }, krisan: { unit: "pcs", price: 3_000 }, daun: { unit: "pcs", price: 1_000 },
      "kertas buket": { unit: "pcs", price: 5_000 }, vas: { unit: "pcs", price: 30_000 }, papan: { unit: "pcs", price: 120_000 },
    },
    mainIngredient: "mawar",
    waste: { mawar: 250, krisan: 120 },
    shelfLifeDays: 7,
    margin: 0.14,
    shift: ["Buket Besar", "Buket Kecil"],
  },
  katering: {
    type: "katering rumahan",
    owner: "Bu Endah",
    location: place("Permukiman", 6, 0.7, [12, 15, 14, 14, 15, 10, 7, 5, 4, 4]),
    products: {
      "Nasi Kotak": { price: 27_000, units: 1400, uses: { ayam: [120, "g"], beras: [120, "g"], sayur: [80, "g"], minyak: [20, "ml"], kotak: [1, "pcs"] } },
      "Kotak Kue": { price: 16_000, units: 700, uses: { "kue basah": [3, "pcs"], kotak: [1, "pcs"] } },
      "Prasmanan (orang)": { price: 48_000, units: 400, uses: { ayam: [200, "g"], beras: [150, "g"], sayur: [150, "g"], minyak: [40, "ml"] } },
      "Tumpeng": { price: 380_000, units: 14, uses: { ayam: [1500, "g"], beras: [2000, "g"], sayur: [800, "g"], minyak: [200, "ml"] } },
    },
    ingredients: {
      ayam: { unit: "kg", price: 38_000 }, beras: { unit: "kg", price: 14_000 }, sayur: { unit: "kg", price: 18_000 },
      minyak: { unit: "L", price: 19_000 }, "kue basah": { unit: "pcs", price: 3_000 }, kotak: { unit: "pcs", price: 1_500 },
    },
    mainIngredient: "ayam",
    waste: { ayam: 6, sayur: 12 },
    shelfLifeDays: 7,
    margin: 0.12,
    shift: ["Prasmanan (orang)", "Kotak Kue"],
  },
};

export const SITUATIONS: Situation[] = [
  { id: "bahan-naik", label: "Bahan naik", expectedCause: "harga_bahan", story: (p) => `Harga ${p.mainIngredient} naik 20 persen, jumlah pembeli tetap.` },
  { id: "sepi", label: "Sepi", expectedCause: "volume", story: () => "Pembeli berkurang sekitar 18 persen, harga bahan tetap." },
  { id: "terbuang", label: "Terbuang", expectedCause: "limbah", story: () => "Stok terlalu banyak, sehingga barang yang rusak atau kedaluwarsa naik tiga kali lipat." },
  { id: "diskon", label: "Diskon", expectedCause: "harga_jual", story: () => "Semua dijual diskon 15 persen. Pembeli naik 10 persen, tetapi laba turun." },
  { id: "biaya-naik", label: "Biaya naik", expectedCause: "biaya_tetap", story: () => "Sewa naik 30 persen dan gaji naik 8 persen pada bulan yang sama." },
  { id: "menu-geser", label: "Menu geser", expectedCause: "bauran_menu", story: (p) => `Pembeli pindah dari ${p.shift[0]} ke ${p.shift[1]} yang untungnya lebih kecil.` },
  { id: "tumbuh", label: "Tumbuh", expectedCause: null, story: () => "Pembeli naik 15 persen dan laba ikut naik." },
  { id: "catatan-bolong", label: "Catatan bolong", expectedCause: "volume", story: () => "Pembeli berkurang 10 persen dan barang yang dibuang tidak pernah dicatat." },
  { id: "baru-buka", label: "Baru buka", expectedCause: null, story: () => "Baru buka 24 November, jadi belum ada bulan lalu untuk dibandingkan." },
  { id: "jatuh", label: "Jatuh", expectedCause: "volume", story: () => "Jalan di depan tempat usaha diperbaiki, sehingga pembeli hilang hampir separuh." },
];

const scale = (amounts: Amounts, factor: number): Amounts =>
  Object.fromEntries(Object.entries(amounts).map(([key, value]) => [key, Math.round(value * factor)]));
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
/** Rounds to a price or amount a person would write down. */
const tidy = (value: number) => {
  const step = value >= 1_000_000 ? 50_000 : value >= 10_000 ? 500 : value >= 1_000 ? 50 : 1;
  return Math.max(1, Math.round(value / step) * step);
};

function monthly(profile: Profile, units: Amounts, prices: Amounts = {}) {
  const priceOf = (ingredient: string) => {
    const { unit, price } = profile.ingredients[ingredient];
    return (prices[ingredient] ?? price) / toBase(1, unit).quantity;
  };
  const products = Object.entries(profile.products);
  return {
    revenue: sum(products.map(([name, p]) => units[name] * p.price)),
    ingredients: sum(products.flatMap(([name, p]) =>
      Object.entries(p.uses).map(([ingredient, [amount, unit]]) => units[name] * toBase(amount, unit).quantity * priceOf(ingredient)))),
    need: sum(products.map(([name, p]) => units[name] * (p.uses[profile.mainIngredient]?.[0] ?? 0))) /
      toBase(1, profile.ingredients[profile.mainIngredient].unit).quantity,
  };
}

/** Five typical offers: today's, a better one, bulk only, one without shipping info, and a wrong product. */
function supplierOffers(profile: Profile, price: number, need: number): SupplierOffer[] {
  const { mainIngredient: ingredient, shelfLifeDays } = profile;
  const { unit } = profile.ingredients[ingredient];
  const offer = (n: number, factor: number, minOrder: number, shipping: number | null, meetsSpec = true): SupplierOffer => ({
    id: `P${n}`,
    name: `Pemasok ${n}`,
    ingredient,
    unit,
    unitPrice: tidy(price * factor),
    minOrder: Math.round(minOrder),
    shipping,
    shelfLifeDays,
    meetsSpec,
  });
  return [
    offer(1, 1, 0, 0),
    offer(2, 0.87, need * 0.2, tidy(price * need * 0.02)),
    offer(3, 0.78, Math.max(need * 2.5, need + 2), 0),
    offer(4, 0.82, need * 0.1, null),
    offer(5, 0.6, 0, 0, false),
  ];
}

/** Effects follow revenue, and extra sales cost at least the goods sold. Thin margins can lose money. */
function strategyAssumptions(revenue: number, ingredientShare: number, unitsPerDay: number): Assumptions {
  const base = scaleAssumptions(revenue / 100_000_000);
  const costOf = (strategy: Assumptions["bundle"]) => {
    const cost = Math.round(strategy.revenue.base * ingredientShare * 1.1);
    return { cost: { low: cost, base: cost, high: cost }, extraUnitsPerDay: unitsPerDay * 0.06 };
  };
  return { ...base, bundle: { ...base.bundle, ...costOf(base.bundle) }, promo: { ...base.promo, ...costOf(base.promo) } };
}

function buildScenario(profile: Profile, situation: Situation): Scenario {
  const { products, ingredients, mainIngredient } = profile;
  const normal: Amounts = Object.fromEntries(Object.entries(products).map(([name, p]) => [name, p.units]));
  const normalWaste = profile.waste ?? {};
  const wasteCost = (waste: Amounts) => sum(Object.entries(waste).map(([name, amount]) => amount * ingredients[name].price));
  const month = monthly(profile, normal);
  const fixedCosts = month.revenue * (1 - profile.margin) - month.ingredients - wasteCost(normalWaste);

  let unitsNow = normal;
  let wasteNow = normalWaste;
  let priceNow = ingredients[mainIngredient].price;
  let discountPctNow = 0;
  const costsBefore = {
    gaji: tidy(fixedCosts * 0.6),
    sewa: tidy(fixedCosts * 0.23),
    listrik_air: tidy(fixedCosts * 0.12),
    lainnya: tidy(fixedCosts * 0.05),
  };
  let costsNow = costsBefore;
  let events: Scenario["events"];

  switch (situation.id) {
    case "bahan-naik":
      priceNow = Math.round(priceNow * 1.2);
      break;
    case "sepi":
      unitsNow = scale(normal, 0.82);
      break;
    case "terbuang":
      wasteNow = scale(normalWaste, 3);
      break;
    case "diskon":
      unitsNow = scale(normal, 1.1);
      discountPctNow = 15;
      break;
    case "biaya-naik":
      costsNow = { ...costsBefore, gaji: tidy(costsBefore.gaji * 1.08), sewa: tidy(costsBefore.sewa * 1.3) };
      break;
    case "menu-geser": {
      const [from, to] = profile.shift;
      const moved = Math.round(normal[from] * 0.5);
      unitsNow = { ...normal, [from]: normal[from] - moved, [to]: normal[to] + moved };
      break;
    }
    case "tumbuh":
      unitsNow = scale(normal, 1.15);
      break;
    case "catatan-bolong":
      unitsNow = scale(normal, 0.9);
      break;
    case "baru-buka":
      unitsNow = scale(normal, 0.6);
      wasteNow = scale(normalWaste, 0.6);
      costsNow = { ...costsBefore, gaji: tidy(costsBefore.gaji * 0.7) };
      break;
    case "jatuh":
      unitsNow = scale(normal, 0.55);
      events = [{ start: "2026-11-30", end: "2026-12-23", note: "perbaikan jalan", factor: 0.4 }];
      break;
  }

  const now = monthly(profile, unitsNow, { [mainIngredient]: priceNow });
  const profitNow =
    now.revenue * (1 - discountPctNow / 100) - now.ingredients - wasteCost(wasteNow) - sum(Object.values(costsNow));
  const isNew = situation.id === "baru-buka";
  // Owners aim a little above their last good month.
  const reference = Math.max(profitNow, isNew ? 0 : month.revenue * profile.margin, 1_000_000);

  return {
    name: `${profile.type}: ${situation.label.toLowerCase()}`,
    owner: profile.owner,
    business: {
      type: profile.type,
      menu: Object.entries(products).map(([product, { price }]) => ({ product, price })),
      recipes: Object.entries(products).flatMap(([product, { uses }]) => recipe(product, uses)),
      ingredients,
      mainIngredient,
      capacityProducts: Object.keys(products),
    },
    location: profile.location,
    story: situation.story(profile),
    targetProfit: Math.ceil((reference * 1.15) / 500_000) * 500_000,
    unitsBefore: isNew ? null : normal,
    unitsNow,
    pricesNow: { [mainIngredient]: priceNow },
    discountPctNow,
    waste: situation.id === "catatan-bolong" ? null : { before: normalWaste, now: wasteNow },
    costsBefore,
    costsNow,
    // Room for 40 percent more than an average peak hour.
    capacityPerHour: Math.ceil(((sum(Object.values(normal)) / 30) * Math.max(...profile.location.hourWeights) * 1.4) / 100),
    suppliers: supplierOffers(profile, priceNow, now.need),
    assumptions: strategyAssumptions(month.revenue, month.ingredients / month.revenue, sum(Object.values(normal)) / 30),
    events,
  };
}

/** Ids look like "laundry-sepi". The id gives away the cause, so never pass it to the agent. */
export const BUSINESS_SCENARIOS: Record<string, Scenario> = Object.fromEntries(
  Object.entries(PROFILES).flatMap(([key, profile]) =>
    SITUATIONS
      // Without anything to throw away, these two situations cannot happen.
      .filter((s) => profile.waste !== null || (s.id !== "terbuang" && s.id !== "catatan-bolong"))
      .map((situation) => [`${key}-${situation.id}`, buildScenario(profile, situation)]),
  ),
);
