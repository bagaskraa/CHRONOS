import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { RequestError } from "@/lib/server/http";
import type { Delivery } from "@/lib/server/world";

/** An old request that somebody recorded may not be played back. */
const MAX_AGE_SECONDS = 5 * 60;

const DELIVERY: Record<string, Delivery> = {
  "email.delivered": "sampai",
  "email.delivery_delayed": "tertunda",
  "email.bounced": "terpental",
  "email.failed": "terpental",
  "email.suppressed": "terpental",
};

const eventSchema = z.object({
  type: z.string(),
  data: z.object({ email_id: z.string().max(100), tags: z.object({ owner: z.string(), scenario: z.string(), run: z.string() }).optional().catch(undefined) }),
});

export type EmailEvent = { owner: string; scenarioId: string; runId: string; messageId: string; delivery: Delivery };

/** Checks the signature over the exact text that arrived, the way Resend (Svix) signs it. */
function checkSignature(headers: Headers, body: string, secret: string, now: Date): void {
  const id = headers.get("svix-id");
  const time = headers.get("svix-timestamp") ?? "";
  if (!id || !/^\d{1,12}$/.test(time) || Math.abs(now.getTime() / 1000 - Number(time)) > MAX_AGE_SECONDS) throw new RequestError("tanda_tangan_salah");
  const expected = createHmac("sha256", Buffer.from(secret.replace(/^whsec_/, ""), "base64")).update(`${id}.${time}.${body}`).digest();
  // Several signatures can come along while a secret is being replaced.
  const isValid = (headers.get("svix-signature") ?? "").split(" ").some((part) => {
    const [version, value] = part.split(",");
    const given = Buffer.from(value ?? "", "base64");
    return version === "v1" && given.length === expected.length && timingSafeEqual(given, expected);
  });
  if (!isValid) throw new RequestError("tanda_tangan_salah");
}

/** Null for messages that say nothing about one of our emails, such as an opened link. */
export function readEmailEvent(headers: Headers, body: string, secret: string, now: Date): EmailEvent | null {
  checkSignature(headers, body, secret, now);
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new RequestError("tidak_valid");
  }
  const event = eventSchema.safeParse(json);
  if (!event.success) return null;
  const { type, data } = event.data;
  if (!Object.hasOwn(DELIVERY, type) || !data.tags || !z.uuid().safeParse(data.tags.run).success) return null;
  return { owner: data.tags.owner, scenarioId: data.tags.scenario, runId: data.tags.run, messageId: data.email_id, delivery: DELIVERY[type] };
}
