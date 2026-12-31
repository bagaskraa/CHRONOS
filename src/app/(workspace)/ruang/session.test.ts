import { describe, expect, it } from "vitest";
import { isRoom, belongsTo, availableSources, changesFrom, replacedProposal, safestBranch, originalEvidence, isStrategy, sessionStatus, ingredientToCompare, hasReport } from "./session";

describe("ruang per pekerjaan", () => {
  const run = { scenarioId: "S1", id: "abc", module: "blackbox" };
  it("never reuses a selected run in a new, different or foreign room", () => {
    expect(belongsTo(run, "S1", "blackbox", "abc")).toBe(true);
    expect(belongsTo(run, "S1", "blackbox", "")).toBe(false);
    expect(belongsTo(run, "S1", "chronos", "abc")).toBe(false);
    expect(belongsTo(run, "S2", "blackbox", "abc")).toBe(false);
    expect(isRoom("constructor")).toBe(false);
  });
  it("only offers current, tested simulations as a risk source", () => {
    const good = { module: "chronos", snapshot: "a", tested: true, status: null };
    const rows = [good, {...good, snapshot:"b"}, {...good, tested:false}, {...good, module:"domino"}, {...good,status:"superseded"}];
    expect(availableSources(rows, "a")).toEqual([good]);
  });
  it("sends only changes explicitly made by the owner, including zero", () => {
    const form = new FormData();
    form.set("promo.cost", "0");
    form.set("wasteSaving", "100");
    expect(changesFrom([["promo.cost","Promo",25],["wasteSaving","Limbah",100]], form))
      .toEqual([{field:"promo.cost", value:0}]);
  });
});

it("only invalidates an approval that is explicitly replaced by this run", () => {
  const answer = { revisedFrom:null, followUp: { proposalId:"other" }, result:{status:"jawaban"} };
  expect(replacedProposal(answer)).toBeUndefined();
  expect(replacedProposal({...answer, result:{status:"usulan_siap"}})).toBe("other");
  expect(replacedProposal({...answer, revisedFrom:{id:"revised"}})).toBe("revised");
});
it("initially highlights the strongest downside in risk comparisons", () => {
  expect(safestBranch([{id:"A",worstCase:10,profit:{base:90}},{id:"B",worstCase:20,profit:{base:50}}])).toBe("B");
  expect(safestBranch([{id:"A",worstCase:20,profit:{base:50}},{id:"B",worstCase:20,profit:{base:90}}])).toBe("B");
  expect(safestBranch([])).toBeUndefined();
});
it("keeps the original investigation and supplier costs only within the same session", () => {
  const check = { tool:"investigate_margin", ok:true, input:null, output:{}, at:"", ms:5, snapshotId:"v" };
  const first = { id:"first", sessionId:"first", scenarioId:"S1", module:"blackbox", steps:[check], snapshotId:"v" };
  const later = {...first, id:"reply", steps:[]};
  expect(originalEvidence(later, first)).toEqual([check]);
  expect(originalEvidence(later, {...first,scenarioId:"S2"})).toEqual([]);
  expect(originalEvidence(later, {...first,sessionId:"other"})).toEqual([]);
  expect(originalEvidence(later, {...first,snapshotId:"old"})).toEqual([]);
  const cost = {...check,tool:"search_suppliers"};
  expect(originalEvidence({...later,module:"doppelganger"}, {...first,module:"doppelganger",steps:[cost]})).toEqual([cost]);
});

it("offers the ingredient whose price rose, or else the biggest expense", () => {
  const now = [{ ingredient: "kopi", usage: 58, cost: 14_700 }, { ingredient: "susu", usage: 500, cost: 12_000 }, { ingredient: "gula", usage: 0, cost: 0 }];
  const before = [{ ingredient: "kopi", usage: 58, cost: 14_700 }, { ingredient: "susu", usage: 500, cost: 10_500 }];
  expect(ingredientToCompare(now, before)).toBe("susu");
  // More milk at the same price is no reason to change supplier.
  expect(ingredientToCompare(now, [{ ingredient: "susu", usage: 250, cost: 6_000 }])).toBe("kopi");
  expect(ingredientToCompare(now)).toBe("kopi");
  expect(ingredientToCompare([])).toBe("");
});
it("lets only strategies, including those from before the rooms, become the current decision", () => {
  expect([{}, { module: "chronos" }, { module: "blackbox" }, { module: "doppelganger" }, { module: "domino" }].map(isStrategy))
    .toEqual([true, true, false, false, false]);
});
it("no longer calls an expired or outdated proposal pending", () => {
  const now = Date.parse("2026-12-28T00:00:00Z");
  const pending = { status: "pending_approval" as const, snapshot: "a", expiresAt: "2026-12-28T00:10:00Z" };
  expect(sessionStatus(pending, "a", now)).toBe("Menunggu persetujuan");
  expect(sessionStatus(pending, "b", now)).toBe("Tidak berlaku");
  expect(sessionStatus({ ...pending, expiresAt: "2026-12-28T00:00:00Z" }, "a", now)).toBe("Tidak berlaku");
  expect(sessionStatus({ ...pending, status: "approved" }, "b", now)).toBe("Disetujui");
  expect(sessionStatus({ ...pending, status: null }, "a", now)).toBeNull();
});

it("offers a report only for an analysis that came to an answer", () => {
  expect(["usulan_siap", "tanpa_usulan", "jawaban"].every(status => hasReport({ status }))).toBe(true);
  expect(["butuh_jawaban", "di_luar_topik", "batas_habis", "model_gagal"].some(status => hasReport({ status }))).toBe(false);
});
