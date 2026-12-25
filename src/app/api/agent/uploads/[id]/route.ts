import { agent } from "@/lib/server/runtime";

export async function DELETE(request: Request, { params }: RouteContext<"/api/agent/uploads/[id]">) {
  return agent().deleteUpload(request, (await params).id);
}
