import { agent } from "@/lib/server/runtime";

export async function POST(request: Request, { params }: RouteContext<"/api/agent/runs/[id]/supplier-price">) {
  return agent().movePrice(request, (await params).id);
}
