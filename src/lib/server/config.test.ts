import { describe, expect, it } from "vitest";
import { readConfig } from "@/lib/server/config";
import { redactor, serverLogger } from "@/lib/server/log";
import { addressGroup, identify } from "@/lib/server/visitor";

const FULL = {
  NODE_ENV: "production", LLM_API_KEY: "sk-rahasia", LLM_BASE_URL: "http://10.0.0.5:9999/v1", LLM_MODEL: "a", LLM_FALLBACK_MODEL: "b", TAVILY_API_KEY: "tvly-rahasia", EXA_API_KEY: "exa-rahasia", RESEND_API_KEY: "re-rahasia", TEAM_INBOX: "tim@chronos.test",
  SUPABASE_URL: "https://proyek.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_rahasia", DEMO_SECRET: "s".repeat(32), DEMO_JUDGE_CODE: "j".repeat(16), DEMO_ADMIN_CODE: "a".repeat(16),
};
const read = (env: Record<string, string | undefined>) => readConfig({ ...FULL, ...env }, () => "acak");

describe("readConfig", () => {
  it.each(["DEMO_SECRET", "SUPABASE_URL", "SUPABASE_SECRET_KEY"])("blocks production AI without %s", (key) => {
    expect(read({ [key]: undefined }).aiBlocked).toBe("penghitung_belum_siap");
  });

  it("rejects swapped keys before either client can send them", () => {
    expect(read({ SUPABASE_SECRET_KEY: "sb_publishable_test", SUPABASE_PUBLISHABLE_KEY: "sb_secret_test" }))
      .toMatchObject({ supabase: null, auth: null, aiBlocked: "penghitung_belum_siap" });
  });

  it("allows AI in production only with a shared counter and a real secret", () => {
    expect(read({}).aiBlocked).toBeNull();
    expect(read({ SUPABASE_URL: "" }).aiBlocked).toBe("penghitung_belum_siap");
    expect(read({ DEMO_SECRET: "pendek" }).aiBlocked).toBe("penghitung_belum_siap");
    expect(read({ NODE_ENV: "development", SUPABASE_URL: "", DEMO_SECRET: "" })).toMatchObject({ aiBlocked: null, secret: "acak" });
  });

  it.each([["1", true], ["true", true], ["ya", true], ["0", false], ["false", false], ["", false], [undefined, false]])("reads AI_DISABLED=%s as %s", (value, off) => {
    expect(read({ AI_DISABLED: value }).aiBlocked).toBe(off ? "dimatikan" : null);
  });

  it("searches the web when at least one search key is set", () => {
    expect(read({ TAVILY_API_KEY: "" }).searchKeys).toEqual({ tavily: null, exa: "exa-rahasia" });
    expect(read({ EXA_API_KEY: undefined }).searchKeys).toEqual({ tavily: "tvly-rahasia", exa: null });
    expect(read({ TAVILY_API_KEY: "", EXA_API_KEY: "" }).searchKeys).toBeNull();
  });

  it("falls back to safe limits and drops codes that are easy to guess", () => {
    expect(read({ DEMO_LIMIT_DEVICE: "-1", DEMO_LIMIT_IP: "banyak", DEMO_LIMIT_TOTAL: "0" }).limits).toMatchObject({ device: 5, ip: 20, total: 0 });
    expect(read({ DEMO_JUDGE_CODE: "juri", DEMO_ADMIN_CODE: "admin" })).toMatchObject({ judgeCode: null, adminCode: null });
  });
});

describe("the log", () => {
  it("never holds a key or a server address", () => {
    const text = redactor(read({}))(new Error("sk-rahasia tvly-rahasia exa-rahasia re-rahasia tim@chronos.test sb_secret_rahasia ECONNREFUSED 10.0.0.5:9999 at http://10.0.0.5:9999/v1/chat, 10.0.0.5, proyek.supabase.co"));
    expect(text).not.toMatch(/rahasia|tim@|10\.0\.0\.5|proyek/);
    const lines: string[] = [];
    serverLogger(read({}), (line) => lines.push(line))("Model failed", new Error("line one\nline two"));
    expect(lines).toEqual(["[agent] Model failed: Error: line one line two"]);
  });
});

describe("addressGroup", () => {
  it.each([
    ["203.0.113.7", "203.0.113.7"],
    ["203.0.113.7, 10.0.0.1", "203.0.113.7"],
    ["::ffff:203.0.113.7", "203.0.113.7"],
    ["2001:db8:1:2:aaaa::1", "2001:db8:1:2"],
    ["2001:0db8:0001:0002:bbbb:cccc:dddd:eeee", "2001:db8:1:2"],
    ["2001:db8::1", "2001:db8:0:0"],
    ["bukan alamat", "unknown"],
    [null, "unknown"],
  ])("puts %s in the group %s", (raw, expected) => expect(addressGroup(raw)).toBe(expected));
});

describe("identify", () => {
  const who = (headers: Record<string, string>, day = "2027-01-02", trusts = true) => identify(new Headers(headers), new Date(`${day}T05:00:00Z`), { secret: "s".repeat(32), trustsForwardedAddress: trusts }, true);

  it("knows a device by its cookie and hides the address", () => {
    const first = who({ "x-forwarded-for": "203.0.113.7" });
    const cookie = first.setCookie!.split(";")[0];
    expect(who({ cookie: `lain=1; ${cookie}` })).toMatchObject({ owner: first.owner, setCookie: null });
    expect(first.owner).not.toContain(cookie.split("=")[1].split(".")[0]);
    expect(first.addressKey).not.toContain("203");
    expect(who({ "x-forwarded-for": "203.0.113.7" }, "2027-01-03").addressKey).not.toBe(first.addressKey);
  });

  it("ignores a forwarded address outside Vercel, because anybody can write one", () => {
    const one = who({ "x-forwarded-for": "1.1.1.1" }, undefined, false);
    expect(one.addressKey).toBe(who({ "x-forwarded-for": "2.2.2.2" }, undefined, false).addressKey);
  });

  it.each(["chronos_device=", "chronos_device=abc", "chronos_device=abc.def", "chronos_device=a.b.c"])("gives a new cookie for %s", (cookie) => {
    expect(who({ cookie }).setCookie).toContain("chronos_device=");
  });
});
