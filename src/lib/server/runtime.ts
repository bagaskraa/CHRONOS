import "server-only";
import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { agentService } from "@/lib/server/agent-service";
import { readConfig } from "@/lib/server/config";
import { serverLogger } from "@/lib/server/log";
import { memoryStore } from "@/lib/server/memory-store";
import { sqlStore, supabaseRpc } from "@/lib/server/sql-store";
import type { AgentStore } from "@/lib/server/store";

// Kept outside the module, so a hot reload during development does not forget the counters.
// Version the in-memory store when its interface changes. Fast Refresh can
// otherwise reuse an older implementation without audit and outbox methods.
const shared = globalThis as { chronosStoreV2?: AgentStore; chronosSecret?: string };

function create() {
  const config = readConfig(process.env, () => (shared.chronosSecret ??= randomBytes(32).toString("base64url")));
  const { supabase } = config;
  return agentService({
    config,
    store: supabase ? sqlStore(supabaseRpc(supabase.url, supabase.secretKey)) : (shared.chronosStoreV2 ??= memoryStore()),
    log: serverLogger(config),
    background: (work) => after(() => work),
  });
}

let service: ReturnType<typeof create> | undefined;

/** Created on the first request, because a build has no settings. */
export function agent() {
  return (service ??= create());
}
