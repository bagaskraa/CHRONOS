/** MIRROR = customer groups, MORPH = packages and promos, PHOENIX = the plan when no strategy reaches the target. */
export type Features = { mirror: boolean; morph: boolean; phoenix: boolean };
export const ALL_FEATURES: Features = { mirror: true, morph: true, phoenix: true };
