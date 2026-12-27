import { z } from "zod";
import type { AccountView } from "@/lib/agent/events";
import { jakartaDay } from "@/lib/server/clock";
import type { ServerConfig } from "@/lib/server/config";
import { guard, jsonResponse, parse, readJson, RequestError } from "@/lib/server/http";
import type { Logger } from "@/lib/server/log";
import type { AgentStore } from "@/lib/server/store";
import { endSessionCookie, sessionCookie, sessionOf, type Account } from "@/lib/server/visitor";

const TIMEOUT_MS = 10_000;
/** Against guessing passwords. Supabase has its own limit too, but it only sees the address of this server. */
const LOGINS_PER_ADDRESS = 50;

const credentials = z.strictObject({ email: z.email().max(254), password: z.string().min(8).max(72) });
const nothing = z.strictObject({});
const userSchema = z.object({
  id: z.uuid(),
  email: z.string().nullish(),
  /** Only the team can write this part, in the Supabase dashboard. */
  app_metadata: z.object({ role: z.string().optional(), owner_id: z.string().optional() }).optional(),
});

export type AccountDeps = {
  config: Pick<ServerConfig, "auth" | "secret">;
  store: AgentStore;
  log: Logger;
  now: () => Date;
  addressKeyOf: (request: Request) => string;
  isSecure: (request: Request) => boolean;
  fetch?: typeof globalThis.fetch;
};

/** A viewer sees the business of one owner. Without a valid owner the account only sees its own, empty one. */
function accountOf({ id, email, app_metadata }: z.infer<typeof userSchema>): Account {
  const isViewer = app_metadata?.role === "viewer";
  const watched = z.uuid().safeParse(app_metadata?.owner_id);
  return { userId: isViewer && watched.success ? watched.data : id, email: email ?? null, role: isViewer ? "viewer" : "owner" };
}

/**
 * Accounts from Supabase Auth. Supabase checks the password, and after that this server hands out a signed
 * cookie of its own, so no Supabase token ever reaches the browser.
 */
export function accountService({ config, store, log, now, addressKeyOf, isSecure, fetch = globalThis.fetch }: AccountDeps) {
  const guarded = (work: () => Promise<Response>) => guard(log, work);
  const view = (account: Account | null): AccountView => ({ loggedIn: account !== null, email: account?.email ?? null, role: account?.role ?? "owner", canLogIn: config.auth !== null });
  const loggedIn = (request: Request, user: z.infer<typeof userSchema>) => {
    const account = accountOf(user);
    return jsonResponse(view(account), 200, { "set-cookie": sessionCookie(account, now(), config.secret, isSecure(request)) });
  };

  async function call(request: Request, path: string): Promise<{ status: number; body: Record<string, unknown> }> {
    const { email, password } = parse(credentials, await readJson(request));
    if (!config.auth) throw new RequestError("login_belum_diatur");
    const quotas = [{ key: `login:${addressKeyOf(request)}`, limit: LOGINS_PER_ADDRESS }];
    const taken = await store.takeQuota({ day: jakartaDay(now()), now: now(), quotas, lease: null });
    if (!taken.ok) throw new RequestError("terlalu_sering");
    const response = await fetch(`${config.auth.url.replace(/\/$/, "")}/auth/v1/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: config.auth.publishableKey },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    const body = z.record(z.string(), z.unknown()).catch({}).parse(await response.json().catch(() => ({})));
    if (response.status === 429) throw new RequestError("terlalu_sering");
    if (body.error_code === "email_not_confirmed") throw new RequestError("email_belum_dikonfirmasi");
    if (body.error_code === "weak_password") throw new RequestError("kata_sandi_lemah");
    if (body.error_code === "user_already_exists" || body.error_code === "email_exists") throw new RequestError("email_terpakai");
    if (response.status >= 500 || response.status === 404) throw new Error(`Login service answered with status ${response.status}`);
    return { status: response.status, body };
  }

  return {
    logIn: (request: Request) =>
      guarded(async () => {
        const { status, body } = await call(request, "token?grant_type=password");
        if (status !== 200) throw new RequestError("login_salah");
        return loggedIn(request, userSchema.parse(body.user));
      }),

    /** Depending on the Supabase settings, the owner has to open a link in an email before the first login. */
    signUp: (request: Request) =>
      guarded(async () => {
        const { status, body } = await call(request, "signup");
        if (status !== 200) throw new RequestError("tidak_valid");
        return body.access_token ? loggedIn(request, userSchema.parse(body.user)) : jsonResponse({ ...view(null), status: "cek_email" });
      }),

    logOut: (request: Request) =>
      guarded(async () => {
        parse(nothing, await readJson(request));
        return jsonResponse(view(null), 200, { "set-cookie": endSessionCookie(isSecure(request)) });
      }),

    me: (request: Request) => guarded(async () => jsonResponse(view(sessionOf(request.headers, now(), config.secret)))),
  };
}
