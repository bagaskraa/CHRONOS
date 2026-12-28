import { connection } from "next/server";
import { agent } from "@/lib/server/runtime";

export async function GET(request: Request) {
  await connection();
  return agent().sessions(request);
}

export async function POST(request: Request) {
  return agent().saveProfile(request);
}
