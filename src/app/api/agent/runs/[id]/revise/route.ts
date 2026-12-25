import { agent } from "@/lib/server/runtime";

export const maxDuration = 120;

/** After a changed assumption or a refused proposal. Streams like a new run. */
export async function POST(request: Request, { params }: RouteContext<"/api/agent/runs/[id]/revise">) {
  return agent().revise(request, (await params).id);
}
