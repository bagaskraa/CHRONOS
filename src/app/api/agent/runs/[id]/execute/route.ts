import { agent } from "@/lib/server/runtime";

export async function POST(request: Request, { params }: RouteContext<"/api/agent/runs/[id]/execute">) {
  return agent().execute(request, (await params).id);
}
