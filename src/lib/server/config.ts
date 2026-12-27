import type { Features } from "@/lib/agent/features";
import { llmOptionsFromEnv, type LlmOptions } from "@/lib/agent/llm-model";
import { emailFromEnv, type EmailConfig } from "@/lib/server/email";
import { searchKeysFromEnv, type SearchKeys } from "@/lib/suppliers/web-search";

type Env = Record<string, string | undefined>;

export type Limits = { device: number; ip: number; total: number; judge: number; limited: number };

export type ServerConfig = {
  llm: LlmOptions | null;
  searchKeys: SearchKeys | null;
  /** Null = approved samples are ordered without an email, and the screen says so. */
  email: EmailConfig | null;
  /** Checks the messages about sent emails. Null = the screen only knows that an email went out. */
  emailWebhookSecret: string | null;
  supabase: { url: string; secretKey: string } | null;
  /** Null = nobody can log in, and every device has a business of its own. */
  auth: { url: string; publishableKey: string } | null;
  /** The extra modules can be switched off one by one. */
  features: Features;
  /** Signs the device cookie and hides addresses. */
  secret: string;
  limits: Limits;
  judgeCode: string | null;
  adminCode: string | null;
  /** Why the AI may not run at all, or null. */
  aiBlocked: "dimatikan" | "belum_diatur" | "penghitung_belum_siap" | null;
  /** Only Vercel overwrites the forwarded address. Elsewhere a visitor could write any address there. */
  trustsForwardedAddress: boolean;
};

const MIN_SECRET = 32;
const MIN_CODE = 16;

const count = (value: string | undefined, fallback: number) => (value && /^\d{1,6}$/.test(value) ? Number(value) : fallback);
/** A short code could be guessed, so it counts as not set. */
const code = (value: string | undefined) => (value && value.length >= MIN_CODE ? value : null);

export function readConfig(env: Env, randomSecret: () => string): ServerConfig {
  const llm = env.LLM_API_KEY ? llmOptionsFromEnv(env) : null;
  const supabase = env.SUPABASE_URL && env.SUPABASE_SECRET_KEY?.startsWith("sb_secret_")
    ? { url: env.SUPABASE_URL, secretKey: env.SUPABASE_SECRET_KEY }
    : null;
  const secret = (env.DEMO_SECRET?.length ?? 0) >= MIN_SECRET ? env.DEMO_SECRET! : null;
  // Without a shared counter every server counts for itself, and the limits would mean nothing.
  const canCount = env.NODE_ENV !== "production" || (supabase !== null && secret !== null);
  const isOff = !["", "0", "false"].includes((env.AI_DISABLED ?? "").trim().toLowerCase());

  const off = (env.FEATURES_OFF ?? "").toLowerCase().split(",").map((f) => f.trim());

  return {
    llm,
    searchKeys: searchKeysFromEnv(env),
    email: emailFromEnv(env),
    emailWebhookSecret: code(env.RESEND_WEBHOOK_SECRET),
    supabase,
    auth: env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_") ? { url: env.SUPABASE_URL, publishableKey: env.SUPABASE_PUBLISHABLE_KEY } : null,
    features: { mirror: !off.includes("mirror"), morph: !off.includes("morph"), phoenix: !off.includes("phoenix") },
    secret: secret ?? randomSecret(),
    limits: {
      device: count(env.DEMO_LIMIT_DEVICE, 5),
      ip: count(env.DEMO_LIMIT_IP, 20),
      total: count(env.DEMO_LIMIT_TOTAL, 150),
      judge: count(env.DEMO_LIMIT_JUDGE, 50),
      // Limited mode costs no model calls, but it still uses the server and the database.
      limited: count(env.DEMO_LIMIT_LIMITED, 200),
    },
    judgeCode: code(env.DEMO_JUDGE_CODE),
    adminCode: code(env.DEMO_ADMIN_CODE),
    aiBlocked: isOff ? "dimatikan" : !llm ? "belum_diatur" : !canCount ? "penghitung_belum_siap" : null,
    trustsForwardedAddress: env.VERCEL === "1",
  };
}
