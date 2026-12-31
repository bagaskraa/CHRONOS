"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { chronos } from "@/lib/client/chronos";
import type { AuditView } from "@/lib/agent/events";
import { business, label, money, time } from "../_ui/format";
import { Loading } from "../_ui/loader";
import { Confirm, Fact, Heading, Icon, Tabs } from "../_ui/parts";
import { errorText, useDesk } from "../_ui/workspace";
import { ProposalCard } from "../_ui/proposal";
import { Actions } from "./actions";
import { Memory } from "./memory";
import { Monitor } from "./monitor";

const RECENT = 6;

/** The newest entries. The rest appears on request, so a long history does not bury the page. */
function Log<T>({ items, empty, children }: { items: T[]; empty: string; children: (item: T, index: number) => ReactNode }) {
  const [all, showAll] = useState(false);
  if (!items.length) return <p>{empty}</p>;
  return <>
    <div className="facts log">{(all ? items : items.slice(0, RECENT)).map(children)}</div>
    {items.length > RECENT && <button className="secondary start" onClick={() => showAll(!all)}>{all ? "Tampilkan yang terbaru saja" : "Tampilkan semua (" + items.length + ")"}</button>}
  </>;
}

function Entry({ title, detail, meta, runId }: { title: string; detail?: string | null; meta: string; runId: string | null }) {
  const { busy, review } = useDesk();
  return <div className="between">
    <div><b>{title}</b>{detail && <p>{detail}</p>}<small>{meta}</small></div>
    {runId && <button disabled={busy} className="textlink" onClick={() => void review(runId, "/keputusan")}>Tinjau<Icon name="next" size={15} /></button>}
  </div>;
}

function History() {
  const { shop } = useDesk();
  return <Log items={shop.history.toReversed()} empty="Keputusan dan perubahan usaha akan tercatat di sini.">
    {(item, i) => <Entry key={i} title={label(item.type)} detail={item.detail && label(item.detail)} meta={time(item.at)} runId={item.runId} />}
  </Log>;
}

function Decisions() {
  const { id, shop, latest } = useDesk();
  const [events, setEvents] = useState<AuditView["events"]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    chronos.audit(id).then(data => {
      if (active) { setEvents(data.events); setError(""); }
    }).catch(e => { if (active) setError(errorText(e)); });
    return () => { active = false; };
  }, [id, shop, latest, attempt]);
  if (error) return <p role="alert">{error} <button className="textlink" onClick={() => retry(attempt + 1)}>Coba lagi</button></p>;
  if (!events) return <Loading>Memuat audit…</Loading>;
  return <>
    <Log items={events} empty="Belum ada keputusan tercatat.">
      {event => <Entry key={event.id} title={label(event.kind) + (event.outcome !== event.kind ? " · " + label(event.outcome) : "")}
        meta={[label(event.actor), time(event.occurredAt), "Versi " + event.version, event.snapshotId && "Data " + event.snapshotId].filter(Boolean).join(" · ")} runId={event.runId} />}
    </Log>
    {events.length > 0 && <small>Audit menyimpan 100 kejadian terakhir.</small>}
  </>;
}

function Notes() {
  const { record, entries, busy, openRecord } = useDesk();
  const run = record?.run;
  return <>
    {entries.length > 0 && <label>Pilih analisis dari tab ini
      <select disabled={busy} value={run?.id || ""} onChange={e => void openRecord(e.target.value)}>
        {!entries.some(entry => entry.id === run?.id) && <option value={run?.id || ""}>Dari riwayat tindakan</option>}
        {entries.map(entry => <option key={entry.id} value={entry.id}>{entry.title} · {time(entry.at)}</option>)}
      </select>
    </label>}
    {!run ? <p>Setelah kamu menguji strategi, rencana dan langkah perhitungannya muncul di sini.</p> : <>
      <div className="between"><h3>{run.goal}</h3><Link href={run.module ? "/ruang/"+run.module+"?run="+encodeURIComponent(run.id) : "/keputusan"} className="textlink">Lihat analisis <Icon name="next" size={15} /></Link></div>
      <small>{time(run.createdAt)} · {run.mode === "terbatas" ? "Mode terbatas" : "Mode AI"} · Data {run.snapshotId}</small>
      {run.result.plan.length > 0 && <ol>{run.result.plan.map((step, i) => <li key={i}>{step}</li>)}</ol>}
      <details><summary>Target dan batas saat analisis</summary>
        {run.targetProfit !== null && <Fact title="Target laba">{money(run.targetProfit)}</Fact>}
        <Fact title="Harga tetap">{run.rules.keepPrices ? "Ya" : "Tidak"}</Fact>
        <Fact title="Jumlah karyawan tetap">{run.rules.keepStaff ? "Ya" : "Tidak"}</Fact>
        <Fact title="Wajib sampel">{run.rules.sampleBeforeSwitch ? "Ya" : "Tidak"}</Fact>
        <Fact title="Batas per tindakan">{money(run.rules.maxSpendPerAction)}</Fact>
        <Fact title="Batas bulanan">{money(run.rules.maxSpendPerMonth)}</Fact>
      </details>
      <div className="facts">
        {run.steps.map((step, i) => <details className="audit" key={run.id + i}>
          <summary><span className="row"><Icon name={step.ok ? "check" : "info"} size={16} />{label(step.tool)}<small>{step.ok ? "Selesai" : "Gagal"} · {step.ms} ms</small></span></summary>
          <small>{time(step.at)} · Data {step.snapshotId}</small>
          <pre>{JSON.stringify({ masukan: step.input, hasil: step.output }, null, 2)}</pre>
        </details>)}
      </div>
    </>}
  </>;
}

/** Three views on the past. A report links straight to the notes with ?riwayat=catatan. */
function Records() {
  const { canWrite } = useDesk();
  const wanted = useSearchParams().get("riwayat");
  return <section id="riwayat" className="panel stack">
    <h2>Riwayat</h2>
    <Tabs key={wanted} label="Riwayat" initial={wanted} tabs={[
      { id: "tindakan", title: "Tindakan", content: <History /> },
      ...(canWrite ? [{ id: "keputusan", title: "Audit keputusan", content: <Decisions /> }] : []),
      { id: "catatan", title: "Catatan analisis", content: <Notes /> },
    ]} />
  </section>;
}

export function Control() {
  const { twin, shop, canWrite, view, waiting, reminders, expired, outdated, busy, refresh, task, review, reset } = useDesk();
  const [resetting, askReset] = useState(false);
  const open = view?.status === "pending_approval" && !expired && !outdated;
  // A proposal from another tab waits as well, although only that tab can approve it.
  const others = [...new Map([...reminders, ...waiting].map(item => [item.id, item.title])).entries()].filter(([id]) => id !== view?.run.id);
  const count = others.length + (open ? 1 : 0);
  const running = shop.active.length + shop.orders.filter(o => o.status === "diproses").length +
    shop.tasks.filter(t => t.status === "berjalan" || t.status === "jatuh_tempo").length;
  return <>
    <Heading title="Pusat kendali" aside={
      <button className="secondary" disabled={busy} onClick={() => void task(() => refresh())}><Icon name="undo" />Perbarui status</button>
    }>
      <span>{business(twin.scenario)}</span>
      <span>{count ? count + " usulan menunggu" : "Tidak ada usulan menunggu"}</span>
      <span>{running ? running + " tindakan berjalan" : "Belum ada tindakan berjalan"}</span>
    </Heading>
    <div className={"split" + (count ? " pending" : "")}>
      <div className="stack spaced">
        <Actions />
        <Monitor />
        <Memory />
        <Suspense fallback={null}><Records /></Suspense>
        {canWrite && <details className="panel source">
          <summary>Atur ulang usaha</summary>
          <div className="stack">
            <p>Semua pesanan, tugas, perubahan katalog, simulasi, persetujuan, ingatan agen, periode demo, dan riwayat usaha ini akan dihapus. Data unggahan tetap disimpan. Kuota tidak kembali.</p>
            <button className="secondary danger start" disabled={busy} onClick={() => askReset(true)}>Atur ulang usaha ini</button>
          </div>
        </details>}
      </div>
      <aside id="persetujuan" className="stack spaced">
        {!count && <section className="panel stack tight">
          <h2>Menunggu persetujuan</h2>
          <p>Tidak ada usulan yang menunggu keputusan pemilik.</p>
          {canWrite && <Link className="textlink start" href="/keputusan?target">Uji strategi baru <Icon name="next" size={15} /></Link>}
        </section>}
        <ProposalCard key={view?.run.id} control />
        {others.length > 0 && <section className="panel stack">
          <h2>{open ? "Usulan lain yang menunggu" : "Menunggu persetujuan"}</h2>
          {others.map(([id, title]) => <button className="secondary goto" key={id} disabled={busy} onClick={() => void review(id)}>{title}<Icon name="next" size={14} /></button>)}
        </section>}
      </aside>
    </div>
    {resetting && <Confirm title="Atur ulang usaha" action="Hapus semua perubahan" danger close={() => askReset(false)} run={() => void reset()}>
      <p>Semua perubahan dan riwayat {business(twin.scenario)} akan dihapus. Tindakan ini tidak bisa dibatalkan.</p>
    </Confirm>}
  </>;
}
