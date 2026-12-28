import { expect, it } from "vitest";
import { sameAccount, entryMode, pendingReviews, resumeLink, shouldWelcome } from "./entry";

it("shows sign-in only to signed-out visitors with a configured account service", () => {
  expect(entryMode({loggedIn: false, canLogIn: true})).toBe("login");
  expect(entryMode({loggedIn: false, canLogIn: false})).toBe("demo");
  expect(entryMode({loggedIn: true, canLogIn: true})).toBe("account");
});

it("keeps sample figures out of a new owner's welcome and resumes existing work", () => {

  const first = { sample: true, canWrite: true, started: false, activity: 0 };
  expect(shouldWelcome(first)).toBe(true);
  expect(shouldWelcome({...first, started: true})).toBe(false);
  expect(shouldWelcome({...first, activity: 1})).toBe(false);
  expect(shouldWelcome({...first, sample: false})).toBe(false);
  expect(shouldWelcome({...first, canWrite: false})).toBe(false);
});

it("links to the latest run without letting its ID change the room or query", () => {
  expect(resumeLink({module: "blackbox", id: "run&x=1"})).toBe("/ruang/blackbox?run=run%26x%3D1");
});

it("filters duplicate or resolved proposals out of this tab's unexpired reviews", () => {
  const waiting = [{id:"a"}, {id:"b"}, {id:"b"}, {id:"c"}];
  const events = [
    {runId:"a", kind:"rejected"}, {runId:"c", kind:"superseded"},
    {runId:"a", kind:"pending_approval"}, {runId:"b", kind:"revision_failed"},
  ];
  expect(pendingReviews(waiting, events)).toEqual([{id:"b"}]);
});
it("shows a fresh review after a price change reopens the same proposal", () => {
  const waiting = [{id:"a"}];
  expect(pendingReviews(waiting, [
    {runId:"a",kind:"pending_approval"}, {runId:"a",kind:"approved"},
  ])).toEqual(waiting);
});
it("invalidates the entire workspace on another tab's login, logout or role change", () => {
  const a = {loggedIn:true,email:"ana@example.test",role:"owner" as const};
  expect(sameAccount(a,{...a})).toBe(true);
  expect(sameAccount(a,{...a,email:"bea@example.test"})).toBe(false);
  expect(sameAccount(a,{...a,loggedIn:false,email:null})).toBe(false);
  expect(sameAccount(a,{...a,role:"viewer"})).toBe(false);
});
