import { agent } from "@/lib/server/runtime";

export const maxDuration = 120;

/** The owner writes again after a result. Streams like a new run. */
export async function POST(request: Request, { params }: RouteContext<"/api/agent/runs/[id]/ask">) {
  return agent().ask(request, (await params).id);
}
