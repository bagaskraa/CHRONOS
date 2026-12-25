import { agent } from "@/lib/server/runtime";

export async function POST(request: Request, { params }: RouteContext<"/api/agent/runs/[id]/contact">) {
  return agent().contactOpened(request, (await params).id);
}
