import type { SupplierOffer } from "@/lib/domain/types";

/** Indonesian numbers only, as +62 followed by 8 to 12 digits. */
export function toE164(raw: string): string | null {
  const digits = raw.replace(/[\s().-]/g, "");
  const match = /^(?:\+?62|0)([2-9]\d{7,11})$/.exec(digits);
  return match && `+62${match[1]}`;
}

export function toEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return email.length <= 100 && /^[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(email) ? email : null;
}

export type SampleRequest = { offer: SupplierOffer; quantity: number };

export function sampleText({ offer, quantity }: SampleRequest): string {
  const item = offer.ingredient.replaceAll("_", " ");
  return `Halo ${offer.name}, saya ingin menanyakan sampel ${item} sebanyak ${quantity} ${offer.unit}. Apakah tersedia, dan berapa harga beserta ongkirnya? Terima kasih.`;
}

/** Links that open the owner's own app with a filled-in message. The owner presses send, not the agent. */
export function contactLinks(request: SampleRequest): { whatsapp: string | null; email: string | null } {
  const { phone, email } = request.offer.source ?? { phone: null, email: null };
  const text = encodeURIComponent(sampleText(request));
  const mobile = phone && toE164(phone);
  const address = email && toEmail(email);
  const subject = encodeURIComponent(`Permintaan sampel ${request.offer.ingredient.replaceAll("_", " ")}`);
  return {
    // WhatsApp needs a mobile number, and those start with 8 in Indonesia.
    whatsapp: mobile?.startsWith("+628") ? `https://wa.me/${mobile.slice(1)}?text=${text}` : null,
    email: address ? `mailto:${encodeURIComponent(address).replace("%40", "@")}?subject=${subject}&body=${text}` : null,
  };
}
