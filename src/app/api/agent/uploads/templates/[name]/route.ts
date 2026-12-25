import { connection } from "next/server";
import { agent } from "@/lib/server/runtime";

export async function GET(_request: Request, { params }: RouteContext<"/api/agent/uploads/templates/[name]">) {
  await connection();
  return agent().template((await params).name);
}
