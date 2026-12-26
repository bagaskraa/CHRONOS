import { BUSINESS_SCENARIOS } from "@/lib/data/businesses";
import type { Scenario } from "@/lib/data/scenario";
import { SCENARIOS } from "@/lib/data/scenarios";

/** Every fictional business by id: coffee shops S1-S12, then others such as "laundry-sepi". */
export const ALL_SCENARIOS: Record<string, Scenario> = { ...SCENARIOS, ...BUSINESS_SCENARIOS };
