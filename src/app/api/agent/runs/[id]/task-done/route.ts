import { agent } from "@/lib/server/runtime";

export async function POST(request: Request, { params }: RouteContext<"/api/agent/runs/[id]/task-done">) {
  return agent().finishTask(request, (await params).id);
}
