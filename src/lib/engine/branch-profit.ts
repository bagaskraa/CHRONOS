import { z } from "zod";

// Money is always integer rupiah (PRD 9.1). A negative costDelta is a saving.
export const branchInputSchema = z.strictObject({
  baselineProfit: z.int(),
  revenueDelta: z.int(),
  costDelta: z.int(),
});

export type BranchInput = z.infer<typeof branchInputSchema>;

/** Branch profit = baseline profit + revenue change - cost change. */
export function calculateBranchProfit(input: BranchInput): number {
  const { baselineProfit, revenueDelta, costDelta } =
    branchInputSchema.parse(input);
  return baselineProfit + revenueDelta - costDelta;
}
