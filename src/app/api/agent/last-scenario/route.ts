import { connection } from "next/server";
import { agent } from "@/lib/server/runtime";

export async function GET(request: Request) {
  await connection();
  return agent().lastScenario(request);
}
