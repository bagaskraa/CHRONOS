import { plainText } from "@/lib/agent/guard";

const REFERENCE = /\{\{\s*([\w.]+)\s*\}\}/g;
const NUMBER_WORDS =
  /\p{N}|%|\b(?:se)?(?:puluh|belas|ratus|ribu|juta|miliar|milyar|triliun)\b|\b(?:persen|jt|rb)\b/iu;

export type Rendered = { ok: true; text: string } | { ok: false; error: string };

export function formatRupiah(value: number): string {
  return `${value < 0 ? "-" : ""}Rp${Math.abs(value).toLocaleString("id-ID")}`;
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Every number the agent may show. The model refers to them as {{id}}, and the code fills
 * them in, so a number the engine did not produce cannot reach the screen.
 */
export class FactStore {
  readonly #facts = new Map<string, number>();
  readonly #names: string[] = [];

  /** Names may contain digits, such as "Beras 5 kg". */
  constructor(names: string[] = []) {
    this.addNames(names);
  }

  addNames(names: string[]): void {
    this.#names.push(...names);
    this.#names.sort((a, b) => b.length - a.length);
  }

  /** Stores a rupiah amount and returns the form shown to the model. */
  add(id: string, value: number): { ref: string; value: string } {
    this.#facts.set(id, value);
    return { ref: `{{${id}}}`, value: formatRupiah(value) };
  }

  render(raw: string): Rendered {
    const template = plainText(raw);
    let rest = template.replace(REFERENCE, " ");
    for (const name of this.#names) rest = rest.replaceAll(new RegExp(escapeRegExp(name), "gi"), " ");

    const unknown = [...template.matchAll(REFERENCE)].map((m) => m[1]).filter((id) => !this.#facts.has(id));
    if (!template) return { ok: false, error: "Teks kosong." };
    if (unknown.length > 0) return { ok: false, error: `Rujukan tidak dikenal: ${unknown.join(", ")}.` };
    if (/\{\{|\}\}/.test(rest)) return { ok: false, error: "Penulisan rujukan salah. Contoh: {{profit.now}}." };
    if (NUMBER_WORDS.test(rest)) return { ok: false, error: "Jangan menulis angka sendiri. Pakai rujukan {{...}} dari hasil alat." };
    let text = template
      .replace(REFERENCE, (_, id) => formatRupiah(this.#facts.get(id)!))
      // Models write "Rp{{x}}" and "turun {{x}}", although the amount already holds both the currency and the minus.
      .replace(/\bRp\.?\s*(?=-?Rp\d)/g, "")
      .replace(/\b(turun|berkurang|menyusut)((?:\s+(?:sekitar|sebesar|kira-kira))?\s+)-(?=Rp\d)/gi, "$1$2");
    // Data uses names like gula_aren. The owner reads "gula aren".
    for (const name of this.#names.filter((n) => n.includes("_"))) text = text.replaceAll(name, name.replaceAll("_", " "));
    return { ok: true, text };
  }
}
