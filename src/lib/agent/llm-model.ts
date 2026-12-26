import OpenAI, { APIConnectionError, APIError } from "openai";
import type { Message, Model, TokenUsage, ToolDefinition } from "@/lib/agent/types";

type ChatMessage = OpenAI.Chat.ChatCompletionMessageParam;
type AssistantMessage = OpenAI.Chat.ChatCompletionMessage;
/** What `raw` holds: the provider's own message and the model that signed it. */
type SignedTurn = { model: string; message: AssistantMessage };
type SignedToolCall = { extra_content?: { google?: { thought_signature?: string } } };

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
// Thinking counts towards this limit, so a small number can leave the answer empty.
const MAX_OUTPUT_TOKENS = 4096;
// One hard choice took the model up to 26 seconds. A run has 90, so a silent model still leaves room for the next one.
const ANSWER_TIMEOUT_MS = 30_000;
// Documented by Google for history that another model produced.
const SKIP_SIGNATURE = "skip_thought_signature_validator";

function withSkippedSignatures(message: AssistantMessage): AssistantMessage {
  const toolCalls = message.tool_calls?.map((call) =>
    (call as SignedToolCall).extra_content?.google?.thought_signature
      ? { ...call, extra_content: { google: { thought_signature: SKIP_SIGNATURE } } }
      : call,
  );
  return { ...message, ...(toolCalls && { tool_calls: toolCalls }) };
}

function toChatMessage(message: Message, model: string): ChatMessage {
  if (message.role === "tool") return { role: "tool", tool_call_id: message.callId, content: message.content };
  if (message.role !== "assistant") return { role: message.role, content: message.content };
  const signed = message.raw as SignedTurn;
  return signed.model === model ? signed.message : withSkippedSignatures(signed.message);
}

/** Gemini ignores `const` and then guesses the value, so a fixed value is sent as a one-item `enum`. */
function constToEnum(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(constToEnum);
  if (typeof schema !== "object" || schema === null) return schema;
  return Object.fromEntries(
    Object.entries(schema).map(([key, value]) => (key === "const" ? ["enum", [value]] : [key, constToEnum(value)])),
  );
}

function toChatTool({ name, description, parameters }: ToolDefinition): OpenAI.Chat.ChatCompletionTool {
  const schema = constToEnum(parameters) as Record<string, unknown>;
  delete schema.$schema;
  return { type: "function", function: { name, description, parameters: schema } };
}

/** Out of quota or temporarily down. A wrong key or a bad request would fail on every model. */
function isUnavailable(error: unknown): boolean {
  if (error instanceof APIConnectionError) return true;
  return error instanceof APIError && (error.status === 429 || (error.status ?? 0) >= 500);
}

export type LlmOptions = {
  baseURL: string;
  apiKey: string;
  /** In order of preference. The next one takes over when a model is unavailable. */
  models: string[];
  fetch?: typeof globalThis.fetch;
  maxRetries?: number;
  /** How long one model may take for one answer, retries included. */
  answerTimeoutMs?: number;
};

type Request = Omit<OpenAI.Chat.ChatCompletionCreateParamsNonStreaming, "model" | "reasoning_effort" | "max_completion_tokens">;

/** Sends requests to the first model that answers, and stays with it for the rest of the run. */
function llmClient(options: LlmOptions) {
  const { baseURL, apiKey, models, fetch, maxRetries = 1, answerTimeoutMs = ANSWER_TIMEOUT_MS } = options;
  const client = new OpenAI({ baseURL, apiKey, fetch, maxRetries });
  let index = 0;

  return {
    current: () => models[index],
    async send(build: (model: string) => Request, signal: AbortSignal) {
      while (true) {
        const used = index;
        const model = models[used];
        const tooSlow = AbortSignal.timeout(answerTimeoutMs);
        try {
          const completion = await client.chat.completions.create(
            { ...build(model), model, reasoning_effort: "low", max_completion_tokens: MAX_OUTPUT_TOKENS },
            { signal: AbortSignal.any([signal, tooSlow]) },
          );
          const message = completion.choices?.[0]?.message;
          if (!message) throw new Error("Model tidak mengirim jawaban.");
          const usage = { input: completion.usage?.prompt_tokens ?? 0, output: completion.usage?.completion_tokens ?? 0 };
          return { model, message, usage };
        } catch (error) {
          if (signal.aborted) throw error;
          if (used === models.length - 1) {
            throw tooSlow.aborted ? new Error(`Model ${model} tidak menjawab dalam ${answerTimeoutMs / 1000} detik.`) : error;
          }
          if (!tooSlow.aborted && !isUnavailable(error)) throw error;
          // Requests can run side by side, and only the first failure may switch.
          index = Math.max(index, used + 1);
        }
      }
    },
  };
}

/** A real LLM behind the OpenAI-compatible format. Create one per run. */
export function llmModel(options: LlmOptions): Model & { current: () => string } {
  const client = llmClient(options);
  return {
    current: client.current,
    async next({ messages, tools, signal }) {
      const { model, message, usage } = await client.send(
        (name) => ({
          messages: messages.map((m) => toChatMessage(m, name)),
          tools: tools.map(toChatTool),
          tool_choice: "required",
        }),
        signal,
      );
      const raw: SignedTurn = { model, message };
      return {
        toolCalls: (message.tool_calls ?? [])
          .filter((call) => call.type === "function")
          .map((call) => ({ id: call.id, name: call.function.name, arguments: call.function.arguments })),
        text: message.content ?? undefined,
        usage,
        raw,
      };
    },
  };
}

/** Reads text from strangers. It gets no tools, so nothing in that text can make it act. */
export function llmReader(options: LlmOptions, instructions: string, onUsage?: (usage: TokenUsage) => void) {
  const client = llmClient(options);
  return async (text: string, signal: AbortSignal): Promise<string> => {
    const { message, usage } = await client.send(
      () => ({ messages: [{ role: "system", content: instructions }, { role: "user", content: text }] }),
      signal,
    );
    onUsage?.(usage);
    return message.content ?? "";
  };
}

/** Reads the settings on the server. Only the key is required. */
export function llmOptionsFromEnv(env: Record<string, string | undefined> = process.env): LlmOptions {
  if (!env.LLM_API_KEY) throw new Error("LLM_API_KEY belum diisi di .env.local.");
  return {
    baseURL: env.LLM_BASE_URL || GEMINI_URL,
    apiKey: env.LLM_API_KEY,
    models: [env.LLM_MODEL || "gemini-3.5-flash-lite", env.LLM_FALLBACK_MODEL || "gemini-helium"],
  };
}

export function llmModelFromEnv(env?: Record<string, string | undefined>) {
  return llmModel(llmOptionsFromEnv(env));
}
