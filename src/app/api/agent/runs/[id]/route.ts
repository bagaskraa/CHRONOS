import { agent } from "@/lib/server/runtime";

export async function GET(request: Request, { params }: RouteContext<"/api/agent/runs/[id]">) {
  return agent().read(request, (await params).id);
}
