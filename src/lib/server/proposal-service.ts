import { RequestError } from "@/lib/server/http";
import type { AgentStore, RunRecord } from "@/lib/server/store";

export async function replaceProposal(
  store: AgentStore, oldId: string, next: RunRecord, approval: { tokenHash: string; expiresAt: Date },
): Promise<void> {
  if (!(await store.replaceRun(oldId, next, approval))) throw new RequestError("sudah_diputuskan");
}
