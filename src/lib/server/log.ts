import type { ServerConfig } from "@/lib/server/config";

export type Logger = (message: string, error?: unknown) => void;

const hostOf = (url: string | undefined) => (url && URL.canParse(url) ? new URL(url).host : null);

/** Errors from a provider can hold keys and server names, so those never reach the log. */
export function redactor({ llm, searchKeys, email, supabase, secret, judgeCode, adminCode }: ServerConfig) {
  const host = hostOf(llm?.baseURL);
  const databaseHost = hostOf(supabase?.url);
  const secrets = [
    llm?.apiKey, searchKeys?.tavily, searchKeys?.exa, email?.apiKey, ...(email?.inbox ?? []), supabase?.serviceKey, secret, judgeCode, adminCode,
    host, host?.replace(/:\d+$/, ""), databaseHost,
  ].filter((s): s is string => !!s && s.length > 3);
  return (error: unknown): string => {
    let text = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    for (const value of secrets) text = text.replaceAll(value, "[disembunyikan]");
    return text.replace(/https?:\/\/\S+/g, "[alamat]").replace(/\s+/g, " ").slice(0, 300);
  };
}

export function serverLogger(config: ServerConfig, write: (line: string) => void = console.error): Logger {
  const redact = redactor(config);
  return (message, error) => write(error === undefined ? `[agent] ${message}` : `[agent] ${message}: ${redact(error)}`);
}
