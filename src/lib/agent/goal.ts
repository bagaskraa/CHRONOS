const AMOUNT = /(?:\b(jadi|menjadi|ke|sampai|mencapai|capai|minimal|to|reach|of)\s+)?(?:laba\s+)?(?:rp\.?\s*)?(\d[\d.,]*)\s*(miliar|milyar|billion|juta|jt|million|ribu|rb)?(?![\w%])/gi;
const UNITS: Record<string, number> = {
  miliar: 1e9, milyar: 1e9, billion: 1e9, juta: 1e6, jt: 1e6, million: 1e6, ribu: 1e3, rb: 1e3,
};

function toRupiah(digits: string, unit: string | undefined): number | null {
  const number = digits.replace(/[.,]+$/, "");
  const isGrouped = /^\d{1,3}([.,]\d{3})+$/.test(number);
  if (!unit) {
    // "jadi 25" could mean anything, so only a full amount counts.
    const value = Number(isGrouped ? number.replace(/[.,]/g, "") : number);
    return Number.isInteger(value) && value >= 100_000 ? value : null;
  }
  const value = Math.round(Number(number.replace(",", ".")) * UNITS[unit.toLowerCase()]);
  return Number.isSafeInteger(value) ? value : null;
}

const PROFIT = /\b(laba|untung|keuntungan|profit)/i;
const TARGET = /\btarget/i;
const OTHER_MONEY = /\b(harga|biaya|omzet|penjualan|modal|gaji|sewa|ongkir|bahan|diskon|beli|belanja|bayar|utang|cicilan|pinjam|jual|anggaran|budget)/i;
/** The last of these before an amount says what it is: how things are, a change, or the wish. */
const MOOD =
  /\b(?:(turun|anjlok|merosot|jatuh|drop|tinggal|cuma|hanya|masih|baru)|(sekarang|saat ini|(?<=\b(?:laba|untung|keuntungan|profit)\s)(?:saya|gue|gua|gw|aku|kami))|(naik|naikkan|naikin|menaikkan|tambah|tambahin|nambah|tingkatkan|tingkatin)|(pengen|pengin|ingin|mau|balik|kembali|harus|harap|semoga|target|biar|supaya|agar))(?:nya)?\b/gi;
/** Between a wish and its amount there is room for a few small words only: "pengennya balik ke 25 juta". */
const ASKS_FOR =
  /\b(?:pengen|pengin|ingin|mau|balik|kembali|harus|harap|semoga|target)(?:nya)?(?:\s+(?:bisa|dapat|dapet|balik|kembali|jadi|ke|sampai|minimal|sekitar|laba|untung|yaitu|adalah|rp\.?))*[\s:=]*$/i;
/** "Naikkan jadi 25 juta", but not "susu naik jadi 24 ribu". */
const RAISE_TO = /\b(?:naikkan|naikin|menaikkan|tingkatkan|tingkatin)(?:\s+lagi)?\s*$/i;
const PURPOSE = /\b(?:biar|supaya|agar)\b/i;
/** "20-25 juta" and "antara 20 sampai 25 juta" name two amounts, and "-5 juta" is a loss. */
const RANGE_OR_LOSS = /(?:^|\s)[-–]\s*(?:rp\.?\s*)?\d|\d\s*(?:juta|jt|ribu|rb)?\s*[-–]\s*(?:rp\.?\s*)?\d|\bantara\b/i;
/** Everything is calculated per month, so an amount per day or year may not pass as one. */
const OTHER_PERIOD =
  /\b(?:harian|mingguan|tahunan|sehari|seminggu|setahun|(?:per|tiap|setiap|a)\s*(?:hari|minggu|tahun|day|week|year)|(?:dai|week|year)ly)\b|\/\s*(?:hari|minggu|tahun|day|week|year)\b/i;

/** Monthly profit target in the owner's own words. null = unclear, so the agent has to ask. */
export function parseTargetProfit(goal: string): number | null {
  const text = goal
    // "Tanpa naikin harga" is a condition and says nothing about the target.
    .replace(/\btanpa\b[^,;.!?]*/gi, " ")
    // "Dari 15 juta" is where the owner is now.
    .replace(/\b(?:dari|from)\s+(?:laba\s+)?(?:rp\.?\s*)?\d[\d.,]*\d*\s*(?:miliar|milyar|billion|juta|jt|million|ribu|rb)?\b/gi, " ");
  const wished = new Set<number>();
  const plain = new Set<number>();
  // Other amounts, such as an ingredient price, sit in other parts of the sentence.
  for (const clause of text.split(/[,;.!?](?=\s|$)|\b(?:dan|tapi|tetapi|atau|karena)\b/i)) {
    const namesProfit = PROFIT.test(clause);
    // "Laba turun terus. Pengennya balik ke 25 juta" names the profit only once.
    const isAboutTarget = !OTHER_MONEY.test(clause) && (TARGET.test(clause) || PROFIT.test(text));
    if (!namesProfit && !isAboutTarget) continue;
    for (const match of clause.matchAll(AMOUNT)) {
      const [, marker, digits, unit] = match;
      const value = toRupiah(digits, unit);
      if (value === null) continue;
      if (RANGE_OR_LOSS.test(clause) || OTHER_PERIOD.test(clause)) return null;
      const before = clause.slice(0, match.index);
      const [, low, now, raise] = [...before.matchAll(MOOD)].at(-1) ?? [];
      // "Laba turun ke 15 juta" tells how things are.
      if (low) continue;
      if (ASKS_FOR.test(before) || (marker && (namesProfit || RAISE_TO.test(before)))) wished.add(value);
      // "Naikkan laba 10 juta" is an increase, and "laba saya 15 juta" may be today's profit.
      else if (namesProfit && !raise && (!now || PURPOSE.test(before))) plain.add(value);
    }
  }
  const found = wished.size > 0 ? wished : plain;
  return found.size === 1 ? [...found][0] : null;
}

/**
 * The amount in a later message. "25 juta aja" after "how much profit?" names no profit, so
 * `answersQuestion` fills that in. Otherwise "dari mana 26 juta itu?" must not become a target.
 */
export function parseLaterTarget(text: string, answersQuestion: boolean): number | null {
  if (answersQuestion) return parseTargetProfit(text) ?? parseTargetProfit(`laba jadi ${text}`);
  if (!TARGET.test(text)) return isQuestion(text) ? null : parseTargetProfit(text);
  // "Targetnya diturunin jadi 20 juta" is about the target, not about a profit that fell.
  return parseTargetProfit(text.replace(CHANGED, " "));
}

const CHANGED = /\b(?:di)?(?:ganti|ubah|rubah|turun|naik)(?:in|kan)?\b/gi;
const QUESTION = /\?|^\W*(?:kenapa|knp|mengapa|napa|kok|apa|apakah|berapa|bagaimana|gimana|siapa|kapan|mana|yang mana|dari mana|why|how|what|which)\b/i;
/** Asking something, instead of asking for something to be done. */
export const isQuestion = (text: string) => QUESTION.test(text);

const STEP = /\b(?:coba|cari(?:in|kan)?|ajukan|usul(?:in|kan)?|bikin(?:in)?|buat(?:in|kan)?|ganti|yang lain|cara lain|selain|tanpa|jangan|lanjut(?:in|kan)?|langkah|naik(?:in|kan))\b/i;
/** "Coba yang lain" wants a new step, and "makasih ya" does not. */
export const asksForStep = (text: string) => STEP.test(text) && !isQuestion(text);

const ASKS_WHY = /\b(?:kenapa|knp|mengapa|napa|kok|berapa|dari mana|why)\b/i;
/** "Kenapa laba turun?" wants an answer, and "kalau tanpa promo gimana?" wants something tested. */
export const wantsAnswer = (text: string) => isQuestion(text) && (ASKS_WHY.test(text) || !STEP.test(text));

const REFUSAL = "jangan|tanpa|no|without|(?:ga|gak|nggak|ngga|enggak|tidak|tak)\\s+(?:usah|mau|ingin|pengen|pengin|boleh|perlu|suka)";
/** These start another thought: "tanpa naikin harga tapi pakai promo". */
const OTHER_THOUGHT = "tapi|tetapi|dan|pakai|pake|bikin|buat|harga|karyawan|pecat|matikan|hentikan|hapus|stop|kurangi|cuma|hanya|lupa";
const NO_PROMO = new RegExp(`\\b(?:${REFUSAL})\\b(?:\\s+(?:pakai|pake|bikin|buat)(?:in|kan)?\\b)?(?:(?!\\b(?:${OTHER_THOUGHT})\\b)[^,.;!?]){0,25}\\b(?:promo|promosi|paket|bundling|diskon)`, "i");
const PROMO = /\b(?:promo|promosi|paket|bundling|diskon)/i;
/** The owner's own words can rule promos out. The latest message about promos counts. */
export function refusesPromo(messages: string[]): boolean {
  return NO_PROMO.test(messages.findLast((m) => PROMO.test(m)) ?? "");
}
