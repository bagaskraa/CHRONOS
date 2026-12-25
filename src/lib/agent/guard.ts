export const MAX_GOAL_LENGTH = 300;
/** Counts invisible characters too, so padding cannot get a huge text past the check. */
const MAX_RAW_LENGTH = 1_000;

export type GoalProblem = "kosong" | "terlalu_panjang";
export type GoalCheck = { ok: true; goal: string } | { ok: false; reason: GoalProblem };

/** Turns look-alike characters into plain ones and drops control, invisible, and direction characters. */
export function plainText(text: string): string {
  return text.normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/[\p{C}\s]+/gu, " ").trim();
}

/** The first gate for the owner's words. Nothing goes to a model before this. */
export function cleanGoal(raw: unknown): GoalCheck {
  if (typeof raw !== "string") return { ok: false, reason: "kosong" };
  if (raw.length > MAX_RAW_LENGTH) return { ok: false, reason: "terlalu_panjang" };
  const goal = plainText(raw);
  if (!goal) return { ok: false, reason: "kosong" };
  return goal.length > MAX_GOAL_LENGTH ? { ok: false, reason: "terlalu_panjang" } : { ok: true, goal };
}

const PLAIN_SENTENCE = /^[\p{L}\p{M}\p{N}\s.,:;!?()'"“”‘’%/&+–—-]*$/u;
const LINK = /:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|id|net|org|io|dev|co|app|xyz|me|ly|info|site|online|shop|store|link|top|test)\b/i;
const CODE = /\b(?:def|function|import|const|let|var|class|return|select|print|console)\b\s*[\w'"(]+\s*[(:;'"]|\)\s*[:;]\s*\w+\s*[(.]/i;

/** Text for the owner is plain prose. Returns what is wrong with it, or null. */
export function checkOwnerText(text: string): string | null {
  if (LINK.test(text)) return "Jangan menulis tautan.";
  if (!PLAIN_SENTENCE.test(text)) {
    const symbols = [...new Set([...text].filter((c) => !PLAIN_SENTENCE.test(c)))].slice(0, 5).join(" ");
    return `Tulis kalimat biasa, tanpa kode atau nama field. Hapus tanda ini: ${symbols}`;
  }
  if (CODE.test(text)) return "Tulis kalimat biasa, tanpa kode.";
  return null;
}

const PROMISE = /(?<!\b(?:belum|tidak|bukan|tak|kurang|belum tentu) )\b(?:pasti|dijamin|terjamin)\b/i;
/** Only the owner starts an action, so "I have ordered it" is never true. */
const DONE_BY_AGENT = /\b(?:saya|kami|aku|chronos)\s+(?:sudah|telah|udah|barusan)\s+(?:me(?:mesan|ngirim|ngaktifkan|mbeli|njalankan|nghubungi|ncatat|njadwalkan)|pesan|kirim|aktifkan|beli|jalankan|hubungi|catat|jadwalkan)/i;
const CLAUSES = /[.!?;]\s+|,?\s+(?:tetapi|tapi|namun|walaupun|meskipun|meski|sedangkan|dan|jadi|sehingga)\s+/i;
const NOT_YET = /\b(?:belum|tidak|tak|gagal|kurang|di bawah)\b/i;
const REACHED = /\b(?:mencapai|tercapai|melewati|melampaui|memenuhi|terpenuhi|di atas)\b/i;
/** A branch that reaches the target can still miss it in these cases. The other way around is impossible. */
const OTHER_CASE = /\b(?:terburuk|rendah|terendah|gangguan|mundur|naik|untuk|agar|supaya|kalau|jika|bila)\b/i;

const WISH = /\b(?:untuk|agar|supaya)\b/i;

// "Belum ada yang mencapai target dan target baru tercapai kalau ..." holds two claims.
const targetClauses = (text: string) => text.split(CLAUSES).filter((clause) => /\btarget/i.test(clause));
/** Says that the target is reached. */
export const claimsTarget = (text: string) => targetClauses(text).some((c) => REACHED.test(c) && !NOT_YET.test(c) && !WISH.test(c));

/** The numbers are checked elsewhere. This keeps the words around them from saying the opposite. */
export function checkClaims(text: string, meetsTarget: boolean | null): string | null {
  if (PROMISE.test(text)) return "Semua hasil adalah perkiraan. Jangan menyebutnya pasti atau dijamin.";
  if (DONE_BY_AGENT.test(text)) return "Kamu tidak menjalankan tindakan. Tulis bahwa ini baru usulan.";
  if (meetsTarget === null) return null;
  const aboutTarget = targetClauses(text);
  if (meetsTarget) {
    return aboutTarget.some((c) => NOT_YET.test(c) && !OTHER_CASE.test(c))
      ? "Menurut hitungan, perkiraan cabang ini mencapai target. Jangan menulis sebaliknya."
      : null;
  }
  if (claimsTarget(text)) return "Menurut hitungan, cabang ini belum mencapai target. Jangan menulis sebaliknya.";
  return aboutTarget.some((c) => NOT_YET.test(c)) ? null : "Tulis juga bahwa target belum tercapai.";
}
