import { z } from "zod";

const money = z.int().min(0).max(1_000_000_000);

/** ECHO: what the owner holds on to. Checked by code, so no text can talk its way around it. */
export const ownerRulesSchema = z.strictObject({
  keepPrices: z.boolean(),
  keepStaff: z.boolean(),
  sampleBeforeSwitch: z.boolean(),
  maxSpendPerAction: money,
  maxSpendPerMonth: money,
});
export type OwnerRules = z.infer<typeof ownerRulesSchema>;

export const DEFAULT_RULES: OwnerRules = {
  keepPrices: true,
  keepStaff: true,
  sampleBeforeSwitch: true,
  maxSpendPerAction: 500_000,
  maxSpendPerMonth: 1_500_000,
};

/**
 * The agent can only propose the first four. The others are here so the same check also
 * covers a request that reaches the backend in another way.
 */
export type PolicyAction =
  | { type: "pesan_sampel"; maxCost: number }
  | { type: "aktifkan_promo" }
  | { type: "kurangi_diskon" }
  | { type: "jadwalkan_tugas" }
  | { type: "ganti_pemasok"; sampleApproved: boolean }
  | { type: "ubah_harga" }
  | { type: "ubah_karyawan" };

export type RuleName = keyof OwnerRules | "unknown_action";
export type Violation = { rule: RuleName; message: string };

const isAmount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/** Denies by default: an unknown action or a missing amount is a violation, not a pass. */
export function evaluatePolicy(action: PolicyAction, spentThisMonth: number, rules: OwnerRules): Violation[] {
  switch (action.type) {
    case "aktifkan_promo":
    case "kurangi_diskon": // The listed price stays the same.
    case "jadwalkan_tugas": // Costs nothing and changes nothing a customer sees.
      return [];
    case "ganti_pemasok":
      return rules.sampleBeforeSwitch && action.sampleApproved !== true
        ? [{ rule: "sampleBeforeSwitch", message: "Pemasok baru harus diuji lewat sampel dulu." }]
        : [];
    case "ubah_harga":
      return rules.keepPrices ? [{ rule: "keepPrices", message: "Pemilik ingin harga jual tetap." }] : [];
    case "ubah_karyawan":
      return rules.keepStaff ? [{ rule: "keepStaff", message: "Pemilik ingin jumlah karyawan tetap." }] : [];
    case "pesan_sampel": {
      if (!isAmount(action.maxCost) || !isAmount(spentThisMonth)) {
        return [{ rule: "maxSpendPerAction", message: "Biaya totalnya belum diketahui, jadi batas belanja tidak bisa dicek." }];
      }
      const violations: Violation[] = [];
      if (action.maxCost > rules.maxSpendPerAction) {
        violations.push({ rule: "maxSpendPerAction", message: "Melebihi batas belanja per tindakan dari pemilik." });
      }
      if (spentThisMonth + action.maxCost > rules.maxSpendPerMonth) {
        violations.push({ rule: "maxSpendPerMonth", message: "Melebihi batas belanja bulanan dari pemilik." });
      }
      return violations;
    }
    default:
      return [{ rule: "unknown_action", message: "Tindakan ini tidak dikenal." }];
  }
}
