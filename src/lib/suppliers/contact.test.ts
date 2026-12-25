import { describe, expect, it } from "vitest";
import type { SupplierOffer } from "@/lib/domain/types";
import { contactLinks, toE164, toEmail } from "@/lib/suppliers/contact";

const offer = (phone: string | null, email: string | null): SupplierOffer => ({
  id: "web-1", name: "Toko & Susu", ingredient: "gula_aren", unit: "L", unitPrice: 1, minOrder: null, shipping: null, shelfLifeDays: null,
  meetsSpec: true, source: { url: "https://toko.test/a", checkedAt: "2026-12-30T00:00:00.000Z", phone, email },
});

describe("contact details", () => {
  it.each([
    ["0812-3456-7890", "+6281234567890"], ["+62 812 3456 7890", "+6281234567890"], ["62 (21) 555 1234", "+62215551234"],
    ["12345", null], ["+1 202 555 0100", null], ["0812abc45678", null], ["0112345678", null], ["", null],
  ])("reads phone %j as %j", (raw, expected) => expect(toE164(raw)).toBe(expected));

  it.each([
    ["Sales@Toko.co.id", "sales@toko.co.id"], ["a@b", null], ["a@b.com?bcc=x@y.com", null], ["a@b.com\nBcc: x@y.com", null], ["a b@c.com", null],
  ])("reads email %j as %j", (raw, expected) => expect(toEmail(raw)).toBe(expected));

  it("fills in the message and encodes it", () => {
    const { whatsapp, email } = contactLinks({ offer: offer("081234567890", "sales@toko.test"), quantity: 2 });
    expect(whatsapp).toMatch(/^https:\/\/wa\.me\/6281234567890\?text=Halo%20Toko%20%26%20Susu/);
    expect(new URL(whatsapp!).searchParams.get("text")).toContain("sampel gula aren sebanyak 2 L");
    expect(email).toMatch(/^mailto:sales@toko\.test\?subject=Permintaan%20sampel%20gula%20aren&body=/);
  });

  it("gives no link without a usable contact", () => {
    expect(contactLinks({ offer: offer("0215551234", null), quantity: 2 })).toEqual({ whatsapp: null, email: null });
    expect(contactLinks({ offer: { ...offer(null, null), source: undefined }, quantity: 2 })).toEqual({ whatsapp: null, email: null });
  });
});
