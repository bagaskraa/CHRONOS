import { randomBytes } from "node:crypto";
import type { Proposal } from "@/lib/agent/types";
import type { OwnerRules } from "@/lib/policy/echo";
import { sha256 } from "@/lib/server/visitor";

const APPROVAL_MINUTES = 30;

/** A database may hand an object back with its fields in another order. */
export function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, v]) => [key, canonical(v)]));
}

/** Stands for exactly this proposal, on this data, under these rules. */
export const proposalHashOf = (snapshotId: string, rules: OwnerRules, proposal: Proposal) =>
  sha256(JSON.stringify(canonical([snapshotId, rules, proposal])));

/** Only the hash is stored, so nobody can approve with what is in the database. */
export const approvalHash = (token: string, proposalHash: string) => sha256(`${token}.${proposalHash}`);

export function newToken(now: Date): { token: string; expiresAt: Date } {
  return { token: randomBytes(32).toString("base64url"), expiresAt: new Date(now.getTime() + APPROVAL_MINUTES * 60_000) };
}
