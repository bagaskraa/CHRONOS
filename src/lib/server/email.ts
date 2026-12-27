import { z } from "zod";
import { toEmail } from "@/lib/suppliers/contact";

const SEND_URL = "https://api.resend.com/emails";
const TIMEOUT_MS = 10_000;
const MAX_INBOXES = 5;
const DEFAULT_FROM = "CHRONOS <onboarding@resend.dev>";

export type EmailConfig = { apiKey: string; from: string; inbox: string[] };
/** The tags come back with every message about this email. Letters, digits, dashes, and underscores only. */
export type Email = { subject: string; text: string; tags: Record<string, string> };
export type SendResult = { status: "terkirim"; id: string } | { status: "gagal" | "tidak_pasti" | "jatah_habis"; id: null; retry?: boolean };

/** Null unless there is a key and an inbox of the team. One bad address switches it off, so a typo gets noticed. */
export function emailFromEnv(env: Record<string, string | undefined>): EmailConfig | null {
  const inbox = (env.TEAM_INBOX ?? "").split(",").filter((a) => a.trim()).map(toEmail);
  if (!env.RESEND_API_KEY || inbox.length === 0 || inbox.length > MAX_INBOXES || inbox.includes(null)) return null;
  return { apiKey: env.RESEND_API_KEY, from: env.RESEND_FROM || DEFAULT_FROM, inbox: inbox as string[] };
}

/**
 * Sends to the team's inbox and nowhere else: there is no way to pass a recipient. The same `key`
 * within 24 hours never sends a second email, as long as the email itself is the same.
 */
export async function sendToTeam(config: EmailConfig, email: Email, key: string, onError: (error: unknown) => void, fetch = globalThis.fetch): Promise<SendResult> {
  try {
    const response = await fetch(SEND_URL, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${config.apiKey}`, "idempotency-key": key },
      body: JSON.stringify({ from: config.from, to: config.inbox, subject: email.subject.replace(/\s+/g, " ").slice(0, 200), text: email.text, tags: Object.entries(email.tags).map(([name, value]) => ({ name, value })) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (response.ok) return { status: "terkirim", id: z.object({ id: z.string().max(100) }).parse(await response.json()).id };
    onError(new Error(`Email service answered with status ${response.status}`));
    // 409: the same key is still being handled. From 500 on, it is unclear how far it got.
    if (response.status === 429) {
      const body = await response.json().catch(() => null);
      return body?.name === "rate_limit_exceeded" ? { status: "gagal", id: null, retry: true } : { status: "jatah_habis", id: null };
    }
    const isUnclear = response.status === 408 || response.status === 409 || response.status >= 500;
    return { status: isUnclear ? "tidak_pasti" : "gagal", id: null };
  } catch (error) {
    onError(error);
    return { status: "tidak_pasti", id: null };
  }
}
