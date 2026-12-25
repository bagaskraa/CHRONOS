/** Jakarta has no daylight saving time, so the offset never changes. */
const JAKARTA_OFFSET_MS = 7 * 3_600_000;

/** The calendar day for the visitor, as YYYY-MM-DD. Quotas start again at midnight in Jakarta. */
export function jakartaDay(now: Date): string {
  return new Date(now.getTime() + JAKARTA_OFFSET_MS).toISOString().slice(0, 10);
}
