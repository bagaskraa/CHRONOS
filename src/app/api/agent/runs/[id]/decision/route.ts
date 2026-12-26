import { agent } from "@/lib/server/runtime";

export async function POST(request: Request, { params }: RouteContext<"/api/agent/runs/[id]/decision">) {
  return agent().decide(request, (await params).id);
}
