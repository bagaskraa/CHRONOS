import { agent } from "@/lib/server/runtime";

export function POST(request: Request) {
  return agent().emailStatus(request);
}
