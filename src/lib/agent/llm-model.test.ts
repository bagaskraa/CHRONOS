import { describe, expect, it } from "vitest";
import { llmModel, llmModelFromEnv, llmReader } from "@/lib/agent/llm-model";
import { runAgent } from "@/lib/agent/run";
import { generateDataset } from "@/lib/data/generate";
import { catalogSearch } from "@/lib/suppliers/catalog";

type Body = { model: string; messages: Record<string, unknown>[]; tools: { function: { parameters: object } }[] } & Record<string, unknown>;
type Reply = { status: number; body: unknown };

const signed = (name: string, args: object, signature = "sig") => ({
  role: "assistant",
  content: null,
  tool_calls: [
    {
      id: `id_${name}`,
      type: "function",
      function: { name, arguments: JSON.stringify(args) },
      extra_content: { google: { thought_signature: signature } },
    },
  ],
});
const ok = (message: object): Reply => ({ status: 200, body: { choices: [{ index: 0, finish_reason: "tool_calls", message }] } });
const fail = (status: number): Reply => ({ status, body: { error: { message: `failure ${status}` } } });

/** A stand-in for the provider's server. The real SDK runs in front of it. */
function server(replies: Reply[]) {
  const requests: { url: string; key: string | null; body: Body }[] = [];
  const fetch: typeof globalThis.fetch = async (url, init) => {
    requests.push({
      url: String(url),
      key: new Headers(init?.headers).get("authorization"),
      body: JSON.parse(String(init?.body)),
    });
    const reply = replies[requests.length - 1] ?? fail(500);
    return Response.json(reply.body, { status: reply.status });
  };
  const model = llmModel({ baseURL: "https://llm.test/v1", apiKey: "test-key", models: ["main", "backup"], fetch, maxRetries: 0 });
  return { requests, model };
}

const input = {
  messages: [{ role: "user" as const, content: "Halo" }],
  tools: [{ name: "finish", description: "Tutup", parameters: { $schema: "x", type: "object" } }],
  signal: new AbortController().signal,
};

describe("llmModel", () => {
  it("sends the tools and reads the tool call", async () => {
    const { model, requests } = server([ok(signed("finish", { reason: "x" }))]);
    const turn = await model.next(input);
    expect(turn.toolCalls).toEqual([{ id: "id_finish", name: "finish", arguments: '{"reason":"x"}' }]);
    expect(requests[0]).toMatchObject({
      url: "https://llm.test/v1/chat/completions",
      key: "Bearer test-key",
      body: { model: "main", tool_choice: "required", reasoning_effort: "low", max_completion_tokens: 4096 },
    });
    expect(requests[0].body.tools[0].function.parameters).toEqual({ type: "object" });
  });

  it("completes a run and returns every signed turn untouched", async () => {
    const first = signed("investigate_margin", {}, "sig-1");
    const { model, requests } = server([ok(first), ok(signed("propose_task", { task: "cek_hasil", reason: "Laba dicek lagi seminggu lagi." }, "sig-2"))]);
    const dataset = generateDataset("S3", 1);
    const result = await runAgent({ dataset, goal: "Laba jadi 25 juta", model, targetProfit: 1, searchSuppliers: catalogSearch(dataset) });
    expect(result).toMatchObject({ status: "usulan_siap", calls: 2 });
    const [assistant, tool] = requests[1].body.messages.slice(-2);
    expect(assistant).toEqual(first);
    expect(tool).toMatchObject({ role: "tool", tool_call_id: "id_investigate_margin" });
  });

  it.each([429, 500, 503])("moves to the backup model after a %i and stays there", async (status) => {
    const { model, requests } = server([fail(status), ok(signed("finish", {})), ok(signed("finish", {}))]);
    await model.next(input);
    await model.next(input);
    expect(requests.map((r) => r.body.model)).toEqual(["main", "backup", "backup"]);
    expect(model.current()).toBe("backup");
  });

  it("swaps signatures the backup model cannot check", async () => {
    const { model, requests } = server([ok(signed("investigate_margin", {}, "from-main")), fail(429), ok(signed("finish", {}))]);
    const turn = await model.next(input);
    const messages = [...input.messages, { role: "assistant" as const, ...turn }, { role: "tool" as const, callId: "id_investigate_margin", name: "investigate_margin", content: "{}" }];
    await model.next({ ...input, messages });
    expect(JSON.stringify(requests[1].body)).toContain("from-main");
    expect(JSON.stringify(requests[2].body)).not.toContain("from-main");
    expect(JSON.stringify(requests[2].body)).toContain("skip_thought_signature_validator");
  });

  it("does not hide a wrong key or a bad request behind the backup model", async () => {
    for (const status of [400, 401, 403]) {
      const { model, requests } = server([fail(status)]);
      await expect(model.next(input)).rejects.toThrow(String(status));
      expect(requests).toHaveLength(1);
    }
  });

  it("lists allowed values as enum, because some models ignore const", async () => {
    const { model, requests } = server([ok(signed("finish", {}))]);
    const type = { type: "string", const: "pesan_sampel" };
    const parameters = { type: "object", properties: { action: { oneOf: [{ type: "object", properties: { type } }] } } };
    await model.next({ ...input, tools: [{ name: "finish", description: "Tutup", parameters }] });
    expect(requests[0].body.tools[0].function.parameters).toEqual({
      type: "object",
      properties: { action: { oneOf: [{ type: "object", properties: { type: { type: "string", enum: ["pesan_sampel"] } } }] } },
    });
  });

  it("moves to the backup model when the main one does not answer in time", async () => {
    const asked: string[] = [];
    const fetch: typeof globalThis.fetch = async (_url, init) => {
      const { model } = JSON.parse(String(init?.body));
      asked.push(model);
      if (model === "backup") return Response.json(ok(signed("finish", {})).body);
      return new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))));
    };
    const model = llmModel({ baseURL: "https://llm.test/v1", apiKey: "k", models: ["main", "backup"], fetch, answerTimeoutMs: 30 });
    expect((await model.next(input)).toolCalls).toHaveLength(1);
    expect(asked).toEqual(["main", "backup"]);
  }, 1000);

  it("gives every request its chance on the backup model when several fail at once", async () => {
    const asked: string[] = [];
    const fetch: typeof globalThis.fetch = async (_url, init) => {
      const { model } = JSON.parse(String(init?.body));
      asked.push(model);
      return model === "main" ? new Response("{}", { status: 503 }) : Response.json({ choices: [{ message: { role: "assistant", content: "ok" } }] });
    };
    const read = llmReader({ baseURL: "https://llm.test/v1", apiKey: "k", models: ["main", "backup"], fetch, maxRetries: 0 }, "Baca.");
    const pages = ["a", "b", "c"].map((page) => read(page, new AbortController().signal));
    expect(await Promise.all(pages)).toEqual(["ok", "ok", "ok"]);
    expect(asked.sort()).toEqual(["backup", "backup", "backup", "main", "main", "main"]);
  });

  it("fails when every model is out of quota", async () => {
    const { model } = server([fail(429), fail(429)]);
    await expect(model.next(input)).rejects.toThrow("429");
  });

  it("treats an answer without a tool call as talk", async () => {
    const { model } = server([ok({ role: "assistant", content: "Halo juga" })]);
    expect(await model.next(input)).toMatchObject({ toolCalls: [], text: "Halo juga" });
  });
});

describe("llmModelFromEnv", () => {
  it("says which setting is missing", () => {
    expect(() => llmModelFromEnv({})).toThrow("LLM_API_KEY");
  });

  it("needs only the key", () => {
    expect(llmModelFromEnv({ LLM_API_KEY: "k", LLM_MODEL: "" }).current()).toBe("gemini-3.5-flash-lite");
  });
});
