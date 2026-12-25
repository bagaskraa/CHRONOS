import { agent } from "@/lib/server/runtime";

export async function POST(request: Request, { params }: RouteContext<"/api/agent/runs/[id]/undo">) {
  return agent().undo(request, (await params).id);
}
