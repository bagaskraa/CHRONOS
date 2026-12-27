import { expect, it, vi } from "vitest";
import { handleOutbox } from "./outbox-handler";

const secret = "a".repeat(32);
const request = (value: string) => new Request("http://localhost/api/internal/outbox", {
  method: "POST", headers: { authorization: "Bearer " + value },
});

it("requires a configured scheduler token before draining", async () => {
  const drain = vi.fn(async () => 2);
  for (const [given, configured] of [["", ""], ["bad", secret], ["short", "short"]]) {
    expect((await handleOutbox(request(given), configured, drain)).status).toBe(401);
  }
  expect(drain).not.toHaveBeenCalled();
  const result = await handleOutbox(request(secret), secret, drain);
  expect(await result.json()).toEqual({ processed: 2 });
  expect(drain).toHaveBeenCalledTimes(1);
});

it("reports an unavailable worker without exposing provider errors", async () => {
  const result = await handleOutbox(request(secret), secret, async () => { throw Error("private"); });
  expect(result.status).toBe(503);
  expect(await result.text()).not.toContain("private");
});
