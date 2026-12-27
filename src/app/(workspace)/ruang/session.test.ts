import { describe, expect, it } from "vitest";
import { isRoom, belongsTo, availableSources, changesFrom, replacedProposal, safestBranch, originalEvidence } from "./session";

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
  expect(safestBranch([{id:"A",worstCase:10},{id:"B",worstCase:20}])).toBe("B");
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
