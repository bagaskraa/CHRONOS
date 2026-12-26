import { agent } from "@/lib/server/runtime";

export const maxDuration = 120;

/** Starts a run and streams its steps, one JSON object per line. */
export function POST(request: Request) {
  return agent().start(request);
}
