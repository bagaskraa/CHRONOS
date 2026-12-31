import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { MemoryView, MonitorView, UploadAnswer } from "@/lib/agent/events";
import { BANS, type Ban } from "@/lib/agent/bans";
import { actionText, forget, NO_MEMORY, refusalsFor } from "@/lib/agent/memory";
import { WORRIES } from "@/lib/agent/welcome";
import type { CsvName } from "@/lib/data/csv";
import { drawEffects, monthsLater, type MonthEffects } from "@/lib/data/next-month";
import { CSV_NAMES, MAX_UPLOAD_BYTES, readUpload, templateOf, uploadInfoSchema } from "@/lib/data/upload";
import { offerIdeas } from "@/lib/engine/offer-ideas";
import { personas } from "@/lib/engine/personas";
import { compareWithPlan, RUNNING_LEVERS, withoutRunning, type RunningLever } from "@/lib/engine/reality";
import { briefingOf } from "@/lib/server/briefing";
import { exampleDataset, isExample, loadBusiness, measuredIn } from "@/lib/server/business";
import { jakartaDay } from "@/lib/server/clock";
import type { ServerConfig } from "@/lib/server/config";
import type { Executor } from "@/lib/server/execution";
import { jsonResponse, parse, readJson, RequestError } from "@/lib/server/http";
import type { Logger } from "@/lib/server/log";
import type { AgentStore, Lease, Quota } from "@/lib/server/store";
import { snapshotIdOf } from "@/lib/server/twin";
import type { Visitor } from "@/lib/server/visitor";
import { activeChanges, activeOffers, closeMonth, runningLevers, type CatalogChange, type World } from "@/lib/server/world";

const UPLOADS_PER_MINUTE = 3;
const UPLOADS_PER_DEVICE = 20;
const UPLOADS_PER_ADDRESS = 60;
/** The text grows a little when it travels as JSON. */
const MAX_BODY_BYTES = MAX_UPLOAD_BYTES * 1.5;
const LEASE_SECONDS = 30;
const MAX_MONTHS = 12;
/** A strategy that starts later than this misses too much of the month to be judged by it. */
const LATE_DAYS = 3;
const SCENARIO = z.string().max(60);

const uploadSchema = z.strictObject({
  info: uploadInfoSchema,
  files: z.partialRecord(z.enum(CSV_NAMES as [CsvName, ...CsvName[]]), z.string()),
  /** The id of an earlier upload. A later month there also shows how the approved actions turned out. */
  replaces: SCENARIO.optional(),
  dropDuplicates: z.boolean().optional(),
});
const nextMonthSchema = z.strictObject({ scenarioId: SCENARIO, outcome: z.enum(["sesuai", "di_bawah"]) });
const BAN_MESSAGES: Record<Ban, string> = {
  promo: "Kamu tidak mau promo atau paket.", pemasok: "Kamu tidak mau ganti pemasok.", diskon: "Kamu tidak mau diskonnya dikurangi.",
};
const forgetSchema = z.strictObject({ scenarioId: SCENARIO, id: z.string().max(60) });
const nothing = z.strictObject({});

const CHANGE_OF: Partial<Record<RunningLever, CatalogChange>> = { bundle: "bundle", promo: "promo", reduce_discount: "kurangi_diskon" };
const queryId = (request: Request) => new URL(request.url).searchParams.get("scenarioId") ?? "";

export type DataContext = {
  config: Pick<ServerConfig, "features">;
  store: AgentStore;
  log: Logger;
  now: () => Date;
  actions: Executor;
  guarded: (work: () => Promise<Response>) => Promise<Response>;
  visitorOf: (request: Request) => Visitor;
  writerOf: (request: Request) => Visitor;
  cookieHeaders: (visitor: Visitor) => Record<string, string>;
  countAction: (visitor: Visitor, lease?: Lease | null) => Promise<void>;
};

/** Where the numbers come from: uploads, the next month, and what the approved actions did to them. */
export function dataHandlers({ config, store, log, now, actions, guarded, visitorOf, writerOf, cookieHeaders, countAction }: DataContext) {
  /** Nothing else may run meanwhile, because a run that is still going would mix old and new numbers. */
  async function alone<T>(visitor: Visitor, take: (lease: Lease) => Promise<void>, work: () => Promise<T>): Promise<T> {
    const lease: Lease = { key: `run:${visitor.owner}`, id: randomUUID(), seconds: LEASE_SECONDS };
    await take(lease);
    try {
      return await work();
    } finally {
      await store.releaseLease(lease).catch((error) => log("Lease was not released", error));
    }
  }

  async function countUpload(visitor: Visitor, lease: Lease): Promise<void> {
    const quotas: Quota[] = [
      { key: `upload-minute:${now().toISOString().slice(0, 16)}:${visitor.owner}`, limit: UPLOADS_PER_MINUTE },
      { key: `upload:${visitor.owner}`, limit: UPLOADS_PER_DEVICE },
      { key: `upload-address:${visitor.addressKey}`, limit: UPLOADS_PER_ADDRESS },
    ];
    const taken = await store.takeQuota({ day: jakartaDay(now()), now: now(), quotas, lease });
    if (!taken.ok) throw new RequestError(taken.reason === "busy" ? "masih_berjalan" : taken.key.startsWith("upload-minute") ? "tunggu_sebentar" : "terlalu_sering");
  }

  const newLevers = (world: World, measured: RunningLever[]) => runningLevers(world).filter((l) => !measured.includes(l));
  const stopped = (world: World, measured: RunningLever[]) =>
    measured.some((l) => !runningLevers(world).includes(l)) ? "Ada tindakan yang dihentikan, jadi dampaknya bercampur." : null;

  return {
    /** Reads the owner's files. A file with too many mistakes is refused, and the report says which lines are wrong. */
    upload: (request: Request) =>
      guarded(async () => {
        const body = parse(uploadSchema, await readJson(request, MAX_BODY_BYTES));
        const size = Object.values(body.files).reduce((sum, text) => sum + Buffer.byteLength(text ?? ""), 0);
        if (size > MAX_UPLOAD_BYTES) throw new RequestError("terlalu_besar");
        const visitor = writerOf(request);
        return alone(visitor, (lease) => countUpload(visitor, lease), async () => {
          const known = body.replaces === undefined ? null : await store.getUpload(visitor.owner, body.replaces);
          if (body.replaces !== undefined && !known) throw new RequestError("skenario_tidak_ada");
          const { dataset, report } = readUpload(body.files, body.info, { today: jakartaDay(now()), dropDuplicates: body.dropDuplicates });
          if (!dataset) return jsonResponse({ saved: false, scenarioId: null, snapshotId: null, report, reality: null } satisfies UploadAnswer, 422, cookieHeaders(visitor));

          const id = body.replaces ?? `unggahan-${randomUUID()}`;
          dataset.scenarioId = id;
          let measured = known?.info.measured ?? [];
          let reality: UploadAnswer["reality"] = null;
          if (known && dataset.current.end > known.dataset.current.end) {
            const before = known.dataset;
            const latest = new Date(Date.parse(dataset.current.start) + LATE_DAYS * 86_400_000).toISOString().slice(0, 10);
            const outcome = await actions.change(visitor.owner, id, (world) => {
              const isLate = (lever: RunningLever) => {
                const change = CHANGE_OF[lever];
                const start = change ? startOf(world, change)?.at : world.tasks.findLast((t) => t.task === "kurangi_limbah" && !t.cancelledAt)?.createdAt;
                return start !== undefined && jakartaDay(new Date(start)) > latest;
              };
              const levers = newLevers(world, measured);
              const late = levers.filter(isLate);
              const problem = late.length > 0 ? "Ada tindakan yang baru jalan di tengah bulan." : stopped(world, measured);
              const compared = compareWithPlan({ before, after: dataset, levers, problem, at: now().toISOString() });
              const counted = runningLevers(world).filter((l) => !late.includes(l));
              return { world: closeMonth(world, compared, now()), result: { compared, counted } };
            });
            reality = outcome.compared;
            measured = outcome.counted;
          }
          dataset.assumptions = withoutRunning(dataset.assumptions, measured);
          const { name, businessType } = body.info;
          const info = { name, businessType, current: dataset.current, measured, savedAt: now().toISOString() };
          if (!(await store.putUpload(visitor.owner, id, { info, dataset }))) throw new RequestError("terlalu_banyak_unggahan");
          return jsonResponse({ saved: true, scenarioId: id, snapshotId: snapshotIdOf(dataset), report, reality } satisfies UploadAnswer, 200, cookieHeaders(visitor));
        });
      }),

    uploads: (request: Request) =>
      guarded(async () => jsonResponse({ uploads: (await store.listUploads(visitorOf(request).owner)).map(({ id, info }) => ({ id, name: info.name, businessType: info.businessType, current: info.current, savedAt: info.savedAt })) })),

    /** Removes the data together with everything that was done with it. */
    deleteUpload: (request: Request, id: string) =>
      guarded(async () => {
        parse(nothing, await readJson(request));
        const visitor = writerOf(request);
        if (isExample(id) || !(await store.getUpload(visitor.owner, id))) throw new RequestError("skenario_tidak_ada");
        return alone(visitor, (lease) => countAction(visitor, lease), async () => {
          await actions.reset(visitor.owner, id);
          await store.deleteUpload(visitor.owner, id);
          return jsonResponse({ ok: true });
        });
      }),

    template: (name: string) =>
      guarded(async () => {
        const file = CSV_NAMES.find((n) => n === name);
        if (!file) throw new RequestError("tidak_ditemukan");
        return new Response(templateOf(file), {
          headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${file}.csv"`, "x-content-type-options": "nosniff" },
        });
      }),

    /** Skips an example business one month ahead, because nobody can wait that long in a demo. */
    nextMonth: (request: Request) =>
      guarded(async () => {
        const { scenarioId, outcome } = parse(nextMonthSchema, await readJson(request));
        const visitor = writerOf(request);
        if (!isExample(scenarioId)) {
          await loadBusiness({ store, log }, visitor.owner, scenarioId);
          throw new RequestError("khusus_contoh");
        }
        const base = exampleDataset(scenarioId);
        return alone(visitor, (lease) => countAction(visitor, lease), async () => {
          const report = await actions.change(visitor.owner, scenarioId, (world) => {
            if (world.months.length >= MAX_MONTHS) throw new RequestError("bulan_habis");
            const measured = measuredIn(world);
            const before = monthsLater(base, world.months);
            const levers = newLevers(world, measured);
            const drawn = drawEffects(before, levers, outcome, world.months.length + 1);
            const effects: MonthEffects = {};
            for (const lever of RUNNING_LEVERS.filter((l) => runningLevers(world).includes(l))) {
              const change = CHANGE_OF[lever];
              effects[lever] = world.months.at(-1)?.[lever] ?? { amount: drawn[lever] ?? 0, offer: (change && activeOffers(world)[change]) ?? null };
            }
            const months = [...world.months, effects];
            const report = compareWithPlan({ before, after: monthsLater(base, months), levers, problem: levers.length > 0 ? stopped(world, measured) : null, at: now().toISOString() });
            return { world: closeMonth({ ...world, months }, report, now()), result: report };
          });
          return jsonResponse({ report }, 200, cookieHeaders(visitor));
        });
      }),

    monitor: (request: Request) =>
      guarded(async () => {
        const id = queryId(request);
        const { owner } = visitorOf(request);
        const { dataset, measured } = await loadBusiness({ store, log }, owner, id);
        const world = await actions.world(owner, id);
        return jsonResponse({
          current: dataset.current,
          reports: world.reports.toReversed(),
          waiting: newLevers(world, measured),
          // Everything that can still be taken back, so the screen can put the button next to a bad result.
          undoable: activeChanges(world).map((change) => ({ change, runId: startOf(world, change)!.runId })),
          canSkipMonth: isExample(id) && world.months.length < MAX_MONTHS,
        } satisfies MonitorView);
      }),

    /** What the agent has to say before anybody asks. */
    briefing: (request: Request) =>
      guarded(async () => {
        const id = queryId(request);
        const worry = parse(z.enum(WORRIES).nullable(), new URL(request.url).searchParams.get("worry"));
        const { owner } = visitorOf(request);
        const business = await loadBusiness({ store, log }, owner, id);
        const world = await actions.world(owner, id);
        return jsonResponse(briefingOf(business, newLevers(world, business.measured), worry));
      }),

    /** Everything the agent remembers and still uses. */
    memory: (request: Request) =>
      guarded(async () => {
        const id = queryId(request);
        const { owner } = visitorOf(request);
        const { dataset } = await loadBusiness({ store, log }, owner, id);
        const memory = (await actions.world(owner, id)).memory ?? NO_MEMORY;
        return jsonResponse({
          items: [
            ...refusalsFor(memory, dataset.current.end).map((r) => ({ id: r.runId, kind: "penolakan" as const, message: `Kamu menolak ${actionText(r.action)}. Tidak diajukan lagi sampai data bulan berikutnya masuk${r.action.type === "pesan_sampel" ? ", atau harganya turun" : ""}.`, since: r.at })),
            ...BANS.flatMap((ban) => (memory.bans[ban] ? [{ id: ban, kind: "larangan" as const, message: BAN_MESSAGES[ban], since: memory.bans[ban] }] : [])),
          ],
        } satisfies MemoryView);
      }),

    forget: (request: Request) =>
      guarded(async () => {
        const body = parse(forgetSchema, await readJson(request));
        const visitor = writerOf(request);
        await loadBusiness({ store, log }, visitor.owner, body.scenarioId);
        await countAction(visitor);
        await actions.changeMemory(visitor.owner, body.scenarioId, (memory) => forget(memory, body.id));
        return jsonResponse({ ok: true });
      }),

    /** MIRROR and MORPH without a run, for the cards in the Decision Room. */
    ideas: (request: Request) =>
      guarded(async () => {
        const { dataset } = await loadBusiness({ store, log }, visitorOf(request).owner, queryId(request));
        const { mirror, morph } = config.features;
        return jsonResponse({ personas: mirror ? personas(dataset) : [], offerIdeas: morph ? offerIdeas(dataset) : [] });
      }),
  };
}

/** The version that switched this change on for the last time. */
const startOf = ({ catalog }: World, change: CatalogChange) =>
  catalog.findLast((v, i) => v.active.includes(change) && !catalog[i - 1]?.active.includes(change));
