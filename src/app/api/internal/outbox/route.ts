import { readConfig } from "@/lib/server/config";
import { serverLogger } from "@/lib/server/log";
import { outbox } from "@/lib/server/outbox";
import { handleOutbox } from "@/lib/server/outbox-handler";
import { sqlStore, supabaseRpc } from "@/lib/server/sql-store";

export const maxDuration = 60;

export function POST(request: Request) {
  return handleOutbox(request, process.env.CRON_SECRET, async () => {
    const config = readConfig(process.env, () => "");
    if (!config.supabase || !config.email || !config.secret) throw new Error("Worker configuration incomplete");
    const { url, secretKey } = config.supabase;
    const store = sqlStore(supabaseRpc(url, secretKey));
    const worker = outbox({ config, store, log: serverLogger(config), now: () => new Date() });
    return worker.drainOutbox(new Date(), 5);
  });
}
