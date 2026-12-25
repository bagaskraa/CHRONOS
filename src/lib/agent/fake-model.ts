import type { Message, Model } from "@/lib/agent/types";

// A stand-in for a real LLM, for tests only.

/** Tool name and arguments. A string is sent as is, to imitate broken JSON. */
export type ScriptStep = [name: string, args: unknown];

/** Plays back fixed steps and records what the agent showed it. */
export function scriptedModel(steps: ScriptStep[]) {
  const offeredTools: string[][] = [];
  const seenMessages: Message[] = [];
  const model: Model = {
    async next({ messages, tools }) {
      const step = steps[offeredTools.length];
      offeredTools.push(tools.map((t) => t.name));
      seenMessages.splice(0, seenMessages.length, ...messages);
      if (!step) throw new Error("The script has no more steps");
      const [name, args] = step;
      const text = typeof args === "string" ? args : JSON.stringify(args);
      return { toolCalls: [{ id: `call_${offeredTools.length}`, name, arguments: text }] };
    },
  };
  return { ...model, offeredTools, seenMessages };
}
