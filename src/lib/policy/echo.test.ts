import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, evaluatePolicy, type OwnerRules, type PolicyAction, type RuleName } from "@/lib/policy/echo";

const sample = (maxCost: number): PolicyAction => ({ type: "pesan_sampel", maxCost });
const broken = (action: PolicyAction, spent = 0, rules: Partial<OwnerRules> = {}) =>
  evaluatePolicy(action, spent, { ...DEFAULT_RULES, ...rules }).map((v) => v.rule);

describe("ECHO", () => {
  it.each<[RuleName, PolicyAction, Partial<OwnerRules>, PolicyAction, Partial<OwnerRules>]>([
    ["keepPrices", { type: "ubah_harga" }, {}, { type: "ubah_harga" }, { keepPrices: false }],
    ["keepStaff", { type: "ubah_karyawan" }, {}, { type: "ubah_karyawan" }, { keepStaff: false }],
    ["sampleBeforeSwitch", { type: "ganti_pemasok", sampleApproved: false }, {}, { type: "ganti_pemasok", sampleApproved: true }, {}],
    ["maxSpendPerAction", sample(500_001), {}, sample(500_000), {}],
    ["maxSpendPerMonth", sample(400_000), { maxSpendPerMonth: 399_999 }, sample(400_000), { maxSpendPerMonth: 400_000 }],
  ])("%s blocks and allows", (rule, bad, badRules, good, goodRules) => {
    expect(broken(bad, 0, badRules)).toContain(rule);
    expect(broken(good, 0, goodRules)).toEqual([]);
  });

  it("counts what was already spent this month", () => {
    expect(broken(sample(400_000), 1_100_000)).toEqual([]);
    expect(broken(sample(400_000), 1_100_001)).toEqual(["maxSpendPerMonth"]);
  });

  it("allows nothing when the limit is zero, except a free sample", () => {
    expect(broken(sample(1), 0, { maxSpendPerAction: 0 })).toEqual(["maxSpendPerAction"]);
    expect(broken(sample(0), 0, { maxSpendPerAction: 0, maxSpendPerMonth: 0 })).toEqual([]);
  });

  it("denies what it cannot judge", () => {
    for (const cost of [NaN, Infinity, -5, 1.5]) expect(broken(sample(cost))).toEqual(["maxSpendPerAction"]);
    expect(broken(sample(10), NaN)).toEqual(["maxSpendPerAction"]);
    expect(broken({ type: "hapus_semua" } as unknown as PolicyAction)).toEqual(["unknown_action"]);
  });

  it("lets the agent's promo actions through", () => {
    expect(broken({ type: "aktifkan_promo" })).toEqual([]);
    expect(broken({ type: "kurangi_diskon" })).toEqual([]);
  });
});
