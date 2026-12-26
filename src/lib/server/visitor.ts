import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { jakartaDay } from "@/lib/server/clock";
import type { ServerConfig } from "@/lib/server/config";

export const DEVICE_COOKIE = "chronos_device";
const COOKIE_DAYS = 30;
export const SESSION_COOKIE = "chronos_session";
const SESSION_HOURS = 24;

/** `userId` = whose business this account opens. For a viewer that is somebody else. */
export type Account = { userId: string; email: string | null; role: "owner" | "viewer" };

export type Visitor = {
  /** Stands for the account, or for the device without one, in the database. The cookie itself is never stored. */
  owner: string;
  /** Changes every day, so visits cannot be linked over time. */
  addressKey: string;
  /** Set when the visitor has no valid cookie yet. */
  setCookie: string | null;
  canWrite: boolean;
};

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const sign = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("base64url");

/** Compares hashes, so neither the time nor the length gives anything away. */
export function isSameSecret(given: string, expected: string): boolean {
  return timingSafeEqual(Buffer.from(sha256(given)), Buffer.from(sha256(expected)));
}

/** One home or phone gets a whole /64 of IPv6 addresses, so the rest of the address says nothing. */
export function addressGroup(raw: string | null | undefined): string {
  const address = raw?.split(",")[0].trim().toLowerCase().replace(/%.*$/, "") ?? "";
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(address)?.[1];
  if (mapped && isIP(mapped)) return mapped;
  if (isIP(address) !== 6) return isIP(address) ? address : "unknown";
  const [head, tail] = address.split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const full = tail === undefined ? start : [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end];
  return full.slice(0, 4).map((part) => part.replace(/^0+(?=.)/, "")).join(":");
}

const readCookie = (cookies: string | null, name: string) =>
  cookies?.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

function readDevice(cookies: string | null, secret: string): string | null {
  const value = readCookie(cookies, DEVICE_COOKIE);
  const [id, signature, ...rest] = value?.split(".") ?? [];
  if (!id || !signature || rest.length > 0) return null;
  return isSameSecret(signature, sign(secret, `cookie:${id}`)) ? id : null;
}

const attributes = (isSecure: boolean) => `; HttpOnly; SameSite=Lax${isSecure ? "; Secure" : ""}`;

/** Holds who it is and until when. Nobody can change it without the secret. */
export function sessionCookie(account: Account, now: Date, secret: string, isSecure: boolean): string {
  const text = Buffer.from(JSON.stringify({ ...account, until: now.getTime() + SESSION_HOURS * 3_600_000 })).toString("base64url");
  return `${SESSION_COOKIE}=${text}.${sign(secret, `session:${text}`)}; Path=/; Max-Age=${SESSION_HOURS * 3600}${attributes(isSecure)}`;
}
export const endSessionCookie = (isSecure: boolean) => `${SESSION_COOKIE}=; Path=/; Max-Age=0${attributes(isSecure)}`;

export function sessionOf(headers: Headers, now: Date, secret: string): Account | null {
  const [text, signature, ...rest] = readCookie(headers.get("cookie"), SESSION_COOKIE)?.split(".") ?? [];
  if (!text || !signature || rest.length > 0 || !isSameSecret(signature, sign(secret, `session:${text}`))) return null;
  const { until, ...account } = JSON.parse(Buffer.from(text, "base64url").toString("utf8")) as Account & { until: number };
  return until > now.getTime() ? account : null;
}

export function identify(headers: Headers, now: Date, config: Pick<ServerConfig, "secret" | "trustsForwardedAddress">, isSecure: boolean): Visitor {
  const { secret } = config;
  const day = jakartaDay(now);
  const known = readDevice(headers.get("cookie"), secret);
  const id = known ?? randomUUID();
  const address = config.trustsForwardedAddress ? addressGroup(headers.get("x-forwarded-for")) : "local";
  const addressKey = sign(secret, `address:${day}:${address}`);
  const account = sessionOf(headers, now, secret);
  if (account) return { owner: sign(secret, `account:${account.userId}`), addressKey, setCookie: null, canWrite: account.role === "owner" };
  return {
    owner: sign(secret, `owner:${id}`),
    addressKey,
    canWrite: true,
    setCookie: known
      ? null
      : `${DEVICE_COOKIE}=${id}.${sign(secret, `cookie:${id}`)}; Path=/; Max-Age=${COOKIE_DAYS * 86_400}${attributes(isSecure)}`,
  };
}
