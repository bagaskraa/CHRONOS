import { agent } from "@/lib/server/runtime";

export async function POST(request: Request, { params }: RouteContext<"/api/agent/runs/[id]/budget">) {
  return agent().changeBudget(request, (await params).id);
}
