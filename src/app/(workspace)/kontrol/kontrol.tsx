"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { chronos } from "@/lib/client/chronos";
import type { AuditView } from "@/lib/agent/events";
import { business, label, money, time } from "../_ui/format";
import { Fact, Heading, Icon } from "../_ui/parts";
import { errorText, useDesk } from "../_ui/workspace";
import { ProposalCard } from "../_ui/proposal";
import { Actions } from "./actions";
import { Monitor } from "./monitor";

function Audit() {
  const { latest, entries, busy, review } = useDesk();
  const run = latest?.run;
  return <section className="panel stack">
    <div className="between"><h2>Catatan analisis</h2><small>Tab ini</small></div>
    {entries.length > 0 && <label>Pilih analisis
      <select disabled={busy} value={run?.id || ""} onChange={e => void review(e.target.value)}>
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
  </section>;
}

function OwnerAudit() {
  const { id, shop, latest, review, busy } = useDesk();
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
  return <section className="panel stack">
    <div className="between"><h2>Audit keputusan</h2><small>100 kejadian terakhir</small></div>
    {error ? <p role="alert">{error} <button className="textlink" onClick={() => retry(attempt + 1)}>Coba lagi</button></p> :
      !events ? <p>Memuat audit…</p> : !events.length ? <p>Belum ada keputusan tercatat.</p> :
      <div className="facts history">{events.map(event => {
        const runId = event.runId;
        return <div key={event.id} className="between">
          <div><b>{label(event.kind)}{event.outcome !== event.kind && " · " + label(event.outcome)}</b>
            <small>{label(event.actor)} · {time(event.occurredAt)} · Versi {event.version}</small>
            {event.snapshotId && <small>Data {event.snapshotId}</small>}
          </div>
          {runId && <button disabled={busy} className="textlink" onClick={() => void review(runId, "/keputusan")}>Tinjau<Icon name="next" size={15} /></button>}
        </div>;
      })}</div>}
  </section>;
}

function History() {
  const { shop, review, busy } = useDesk();
  return <section className="panel stack">
    <h2>Riwayat tindakan</h2>
    {!shop.history.length && <p>Keputusan dan perubahan usaha akan tercatat di sini.</p>}
    <div className="facts history">
      {[...shop.history].reverse().map((item, i) => {
        const runId = item.runId;
        return <div className="between" key={i}>
          <div><b>{label(item.type)}</b>{item.detail && <p>{item.detail}</p>}<small>{time(item.at)}</small></div>
          {runId && <button disabled={busy} className="textlink" onClick={() => void review(runId, "/keputusan")}>Detail<Icon name="next" size={15} /></button>}
        </div>;
      })}
    </div>
  </section>;
}

export function Control() {
  const { twin, canWrite, view, waiting, approval, busy, refresh, task, review, reset } = useDesk();
  const pending = waiting.filter(item => item.id !== view?.run.id);
  return <>
    <Heading title="Pusat kendali" aside={
      <button className="secondary" disabled={busy} onClick={() => void task(() => refresh())}><Icon name="undo" />Perbarui status</button>
    }>
      <span>{business(twin.scenario)}</span><span>{"seed" in twin.dataCard ? "Data contoh" : "Data unggahan"}</span>
    </Heading>
    <div className={"split" + (waiting.length > 0 ? " pending" : "")}>
      <div className="stack spaced">
        <Actions />
        <Monitor />
        <Audit />
        {canWrite && <OwnerAudit />}
        <History />
        {canWrite && <details className="panel source">
          <summary>Atur ulang usaha</summary>
          <div className="stack">
            <p>Semua pesanan, tugas, perubahan katalog, simulasi, persetujuan, periode demo, dan riwayat usaha ini akan dihapus. Data unggahan tetap disimpan. Kuota tidak kembali.</p>
            <button className="secondary danger" disabled={busy} onClick={() => {
              if (window.confirm("Hapus semua perubahan dan riwayat " + business(twin.scenario) + "? Tindakan ini tidak bisa dibatalkan.")) void reset();
            }}>Atur ulang usaha ini</button>
          </div>
        </details>}
      </div>
      <aside className="stack spaced">
        <section className="panel stack">
          <h2>Menunggu persetujuan</h2>
          {!pending.length && !approval && view?.status !== "pending_approval" && <>
            <p>Tidak ada usulan yang menunggu di tab ini.</p>
            {canWrite && <Link className="textlink" href="/twin#target">Uji strategi baru <Icon name="next" size={15} /></Link>}
          </>}
          {approval && <small>Usulan terpilih ada di bawah.</small>}
          {pending.map(entry => <button className="secondary" key={entry.id} disabled={busy} onClick={() => void review(entry.id)}>{entry.title} · {time(entry.at)}<Icon name="next" size={14} /></button>)}
        </section>
        <ProposalCard key={view?.run.id} control />
      </aside>
    </div>
  </>;
}
