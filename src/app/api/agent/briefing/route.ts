import { connection } from "next/server";
import { agent } from "@/lib/server/runtime";

export async function GET(request: Request) {
  await connection(); // The answer changes all the time, so a build must not store it.
  return agent().briefing(request);
}
