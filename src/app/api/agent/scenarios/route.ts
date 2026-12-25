import { connection } from "next/server";
import { agent } from "@/lib/server/runtime";

export async function GET() {
  await connection(); // The service reads its settings when it starts, so a build must not run it.
  return agent().scenarios();
}
