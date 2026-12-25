import type { ScenarioItem } from "@/lib/agent/events";
import { ALL_SCENARIOS } from "@/lib/data/all-scenarios";
import { DATA_SEED } from "@/lib/data/data-card";
import { generateDataset } from "@/lib/data/generate";
import { monthsLater } from "@/lib/data/next-month";
import type { Dataset } from "@/lib/domain/types";
import { RUNNING_LEVERS, type RealityReport, type RunningLever } from "@/lib/engine/reality";
import { RequestError } from "@/lib/server/http";
import type { Logger } from "@/lib/server/log";
import type { AgentStore, UploadInfo } from "@/lib/server/store";
import { scenarioItem } from "@/lib/server/twin";
import type { World } from "@/lib/server/world";

export type Business = {
  item: ScenarioItem;
  dataset: Dataset;
  /** Strategies whose effect is already in the numbers. */
  measured: RunningLever[];
  /** How the current month turned out, when somebody looked. */
  report: RealityReport | null;
};

export const isExample = (id: string) => Object.hasOwn(ALL_SCENARIOS, id);
export const uploadItem = (id: string, { name, businessType }: UploadInfo): ScenarioItem => ({ id, name, businessType, owner: null, location: null, targetProfit: null });

const examples = new Map<string, Dataset>();
export function exampleDataset(id: string): Dataset {
  const dataset = examples.get(id) ?? generateDataset(id, DATA_SEED);
  examples.set(id, dataset);
  return dataset;
}

export const measuredIn = (world: World): RunningLever[] => RUNNING_LEVERS.filter((l) => world.months.at(-1)?.[l]);

/** Finds a business of this owner, with the months that have passed in it. Other people's uploads do not exist for them. */
export async function loadBusiness({ store, log }: { store: AgentStore; log: Logger }, owner: string, id: string): Promise<Business> {
  if (isExample(id)) {
    // Without storage the example still works, only without the months that were skipped.
    const world = await store.readWorld(owner, id).then((w) => w?.world, (error) => (log("Earlier months are unknown", error), undefined));
    const dataset = monthsLater(exampleDataset(id), world?.months ?? []);
    return { item: scenarioItem(id), dataset, measured: world ? measuredIn(world) : [], report: reportFor(world, dataset) };
  }
  const upload = id.startsWith("unggahan-") ? await store.getUpload(owner, id) : null;
  if (!upload) throw new RequestError("skenario_tidak_ada");
  const world = (await store.readWorld(owner, id))?.world;
  return { item: uploadItem(id, upload.info), dataset: upload.dataset, measured: upload.info.measured, report: reportFor(world, upload.dataset) };
}

const reportFor = (world: World | undefined, { current }: Dataset) => world?.reports.findLast((r) => r.after.period.end === current.end) ?? null;
