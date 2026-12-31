import { isQuestion } from "@/lib/agent/goal";
import type { ProposedAction } from "@/lib/agent/types";

/** What the owner can rule out in their own words. */
export const BANS = ["promo", "pemasok", "diskon"] as const;
export type Ban = (typeof BANS)[number];

const ACTION_OF: Record<Ban, ProposedAction["type"]> = { promo: "aktifkan_promo", pemasok: "pesan_sampel", diskon: "kurangi_diskon" };
export const isBanned = (bans: Ban[], action: ProposedAction) => bans.some((ban) => ACTION_OF[ban] === action.type);

/** "Kamu pernah menolak ..." */
export const BAN_NAMES: Record<Ban, string> = { promo: "semua promo", pemasok: "ganti pemasok", diskon: "pengurangan diskon" };

const NO = "(?:ga|gak|nggak|ngga|enggak|tidak|tak)";
const DONT = `(?:jangan|tanpa|no|without|${NO}\\s+(?:usah|mau|ingin|pengen|pengin|boleh|perlu|suka))`;
const STOP = `(?<!\\b${DONT}\\s+)(?:stop|setop|ogah|males|malas|kapok|hindari|berhenti)`;
/** The words after a subject that still belong to a plain statement. "Promo jangan dihapus" goes on, so it does not end here. */
const END = "(?=\\s*(?:$|[,.;!)]|(?:dulu|lagi|ya|deh|dong|aja|saja|kok|sih|sekarang|tapi|tetapi|dan|atau|karena|soalnya|biar|supaya)\\b))";
const FINE = "(?:boleh|oke|ok|gapapa|silakan|gas)";
const YES = "(?:mau|boleh|coba|oke|ok|setuju|silakan|gas|yuk|ayo)";
const FILLER = "(?:(?:mau|boleh|coba|pakai|pake|bikin|buat|ada|jual|jalankan|lagi|aja|saja|juga|satu|beberapa|sebuah|langsung)\\s+)*";
const PAST = "(?<!\\b(?:sudah|udah|udh|dah|pernah|habis|kemarin|hasil|selama)\\s+)";

const PROMO = "(?:promo|promosi|paket|bundling|diskon)(?:nya)?";
/** These start another thought: "tanpa naikin harga tapi pakai promo". */
const OTHER_THOUGHT = "tapi|tetapi|dan|pakai|pake|bikin|buat|harga|karyawan|pecat|cuma|hanya|lupa|stop|pemasok|supplier|(?:matikan|hentikan|hapus|kurang|kurangi|potong|turun|ubah|ganti)(?:i|in|kan)?";
const OFFER = "(?:promo|promosi|paket|bundling)(?:nya)?";
const SWITCH = "(?:ganti|gonta-ganti|pindah|tukar|cari)(?:in|kan)?(?:\\s+ke)?";
const SUPPLIER = "(?:pemasok|supplier|vendor)(?:nya)?(?:\\s+(?:baru|lain))?";
const CUT = "(?:kurang|kurangi|potong|turun|hapus|ubah|hilang|cabut)(?:i|in|kan)?";
const DISCOUNT = "(?:diskon|potongan harga)(?:nya)?";

const words = (...sources: string[]) => new RegExp(sources.map((s) => `(?:${s})`).join("|"), "i");
const RULES: Record<Ban, { no: RegExp; yes: RegExp }> = {
  promo: {
    no: words(
      `\\b(?:${DONT}|${STOP})\\b(?:\\s+(?:pakai|pake|bikin|buat)(?:in|kan)?\\b)?(?:(?!\\b(?:${OTHER_THOUGHT})\\b)[^,.;!?]){0,25}\\b(?:promo|promosi|paket|bundling|diskon)`,
      `\\b${PROMO}\\s+(?:jangan|stop|${NO}\\s+(?:usah|perlu|mau))${END}`,
    ),
    yes: words(
      `${PAST}\\b(?:${YES}|pakai|pake|bikin(?:in)?|buat(?:in|kan)|adakan|adain|jalankan|ajukan|kasih|tambah)\\s+${FILLER}${OFFER}\\b(?!\\s+(?:kemarin|lama|sebelumnya|bulan))`,
      `^\\W*buat\\s+${OFFER}\\b`,
      `\\b${OFFER}\\s+(?:juga\\s+|sekarang\\s+)?${FINE}${END}`,
    ),
  },
  pemasok: {
    no: words(`\\b(?:${DONT}|${STOP})\\s+${SWITCH}\\s+${SUPPLIER}${END}`, `\\b${SUPPLIER}\\s+(?:jangan|${NO}\\s+(?:usah|perlu|mau))\\s+(?:diganti|ganti|dipindah|ditukar)${END}`),
    yes: words(`\\b${YES}\\s+${FILLER}${SWITCH}\\s+${SUPPLIER}`, `^\\W*${SWITCH}\\s+${SUPPLIER}`, `\\b${SUPPLIER}\\s+boleh\\s+(?:diganti|ganti)`, `\\b${SWITCH}\\s+${SUPPLIER}\\s+${FINE}${END}`),
  },
  diskon: {
    no: words(`\\b(?:${DONT}|${STOP})\\s+${CUT}\\s+${DISCOUNT}${END}`, `\\b${DISCOUNT}\\s+(?:jangan|${NO}\\s+(?:usah|perlu|mau))\\s+di(?:${CUT})${END}`, `\\bpertahankan\\s+${DISCOUNT}${END}`),
    yes: words(`\\b${YES}\\s+${FILLER}${CUT}\\s+${DISCOUNT}`, `^\\W*${CUT}\\s+${DISCOUNT}`, `\\b${DISCOUNT}\\s+boleh\\s+di(?:${CUT})`),
  },
};

/** Asking or supposing is not deciding: "kalau tanpa promo hasilnya gimana", "perlu promo gak". */
const UNDECIDED = words(
  "\\b(?:kalau|kalo|klo|jika|bila|misal(?:nya|kan)?|seandainya|andai(?:kan)?)\\b(?!\\s+(?:bisa|boleh)\\b)",
  "\\b(?:gimana|bagaimana|kenapa|knp|mengapa|berapa)\\b",
  `\\b(?:boleh|bisa|perlu|mau|harus)\\s+${NO}\\s+(?!usah|mau|perlu)`,
  `\\b${NO}\\W*$`,
);
const isUndecided = (sentence: string) => isQuestion(sentence) || UNDECIDED.test(sentence);

/** true = ruled out, false = allowed again, null = this message does not decide it. The last sentence about it counts. */
function verdict(message: string, ban: Ban, { countsSupposing }: { countsSupposing: boolean }): boolean | null {
  const { no, yes } = RULES[ban];
  let last: boolean | null = null;
  for (const sentence of message.split(/(?<=[.!?])\s+|\n+/)) {
    const isOpen = isUndecided(sentence);
    if (no.test(sentence)) last = isOpen && !countsSupposing ? last : true;
    else if (yes.test(sentence) && !isOpen) last = false;
  }
  return last;
}

/** What may be remembered: only a clear statement. */
export const decided = (message: string, ban: Ban) => verdict(message, ban, { countsSupposing: false });

/** What counts for the run itself. "Kalau tanpa promo gimana?" wants a plan without promos, but only now. */
export const saidNow = (messages: string[], ban: Ban): boolean | null =>
  messages.reduce<boolean | null>((last, message) => verdict(message, ban, { countsSupposing: true }) ?? last, null);
