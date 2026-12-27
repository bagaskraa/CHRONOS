// Opt-in scheduler for a persistent host. Run one process per deployment.
import { setTimeout as wait } from "node:timers/promises";
const { OUTBOX_ORIGIN, CRON_SECRET } = process.env;
if (!CRON_SECRET || CRON_SECRET.length < 32 || !OUTBOX_ORIGIN) throw Error("Set OUTBOX_ORIGIN and CRON_SECRET");
const url = new URL("/api/internal/outbox", OUTBOX_ORIGIN);
if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) throw Error("HTTPS required");
do {
  try {
    const response = await fetch(url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(55000),
      headers: { authorization: "Bearer " + CRON_SECRET },
    });
    if (!response.ok) throw Error();
    console.log("Processed", (await response.json()).processed);
  } catch {
    console.error("Outbox worker unavailable");
    if (process.argv.includes("--once")) process.exitCode = 1;
  }
  if (process.argv.includes("--once")) break;
  await wait(60000);
} while (true);
