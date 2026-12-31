"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { chronos } from "@/lib/client/chronos";
import type { RunResult } from "@/lib/agent/types";
import { business, fixed, label, money, period, time } from "../_ui/format";
import { Fact, Fold, Heading, Icon, Notice, Primary, Tabs, usePhone, type Tab } from "../_ui/parts";
import { GoalForm } from "../_ui/goal";
import { errorText, useDesk } from "../_ui/workspace";
import { ProposalCard, Review } from "../_ui/proposal";
import { liveCalls, savedCalls, toSteps } from "../_ui/trace";
import { Plan, Point, Trail } from "../_ui/trail";
import { isStrategy, sessionStatus } from "../ruang/session";
import { Comparison, Assumptions } from "./comparison";
import { Causes, comparesSuppliers, Ideas, marginCheck, Recovery, Suppliers } from "./evidence";

function Introduction() {
  const { id, twin, canWrite } = useDesk();
  const [ideas, setIdeas] = useState<Awaited<ReturnType<typeof chronos.ideas>>>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    chronos.ideas(id).then(data => { if (active) setIdeas(data); }).catch(e => { if (active) setError(errorText(e)); });
    return () => { active = false; };
  }, [id, attempt]);
  return <>
    <div className="split">
      <div className="stack spaced">
        <section className="panel stack">
          <h2>Mulai dari kondisi sekarang</h2>
          <strong className="amount">{money(twin.current.profit)}</strong>
          <small>Laba {twin.current.dataGaps.length > 0 && "paling banyak · "}{period(twin.current.period)}</small>
          <p>{canWrite ? "Tentukan target dan aturan usaha untuk membandingkan strategi. Kamu bisa meninjau risikonya sebelum menyetujui tindakan." : "Pilih riwayat tindakan di Pusat Kendali untuk meninjau keputusan pemilik."}</p>
          <div className="facts">
            <Fact title="Omzet">{money(twin.current.revenue)}</Fact>
            <Fact title="Biaya bahan">{money(twin.current.ingredientCost)}</Fact>
            <Fact title="Biaya tetap">{money(fixed(twin.current))}</Fact>
            <Fact title="Limbah">{money(twin.current.wasteCost)}</Fact>
          </div>
          <Link className="textlink start" href="/kontrol">Lihat riwayat tindakan <Icon name="next" size={15} /></Link>
        </section>
      </div>
      <GoalForm id="target" />
    </div>
    {ideas && ideas.personas.length + ideas.offerIdeas.length > 0 && <section className="panel stack"><h2>Pembeli dan ide penawaran</h2><Ideas {...ideas} /></section>}
    {error && <Notice error>{error} <button className="textlink" onClick={() => { setError(""); setAttempt(attempt + 1); }}>Muat ulang ide penawaran</button></Notice>}
  </>;
}

function resultText(result: RunResult) {
  switch (result.status) {
    case "jawaban": return result.answer;
    case "butuh_jawaban": return result.question;
    case "tanpa_usulan": return result.reason;
    case "di_luar_topik": return result.message;
    case "batas_habis": return "Analisis terhenti sebelum selesai. Coba lagi lewat Uji target lain.";
    case "model_gagal": return "Analisis belum berhasil. Coba lagi lewat Uji target lain.";
    case "usulan_siap": return null;
  }
}

/** Every saved strategy, so a newer one never hides the decision the owner came back for. */
function Choice() {
  const { sessions, latest, twin, now, busy, review } = useDesk();
  const saved = sessions.filter(isStrategy);
  const current = latest?.run;
  const listed = saved.some(s => s.id === current?.id);
  if (!current || (listed && saved.length < 2) || !saved.length) return null;
  return <label className="choice">Analisis yang dibuka
    <select disabled={busy} value={current.id} onChange={e => void review(e.target.value)}>
      {!listed && <option value={current.id}>{current.goal} · {time(current.createdAt)} · Dari riwayat</option>}
      {saved.map((s, i) => {
        const status = sessionStatus(s, twin.snapshotId, now);
        return <option key={s.id} value={s.id}>{saved.length - i}. {s.title} · {time(s.at)}{status && " · " + status}</option>;
      })}
    </select>
  </label>;
}

function OwnerStep() {
  const { view, approval, expired, outdated } = useDesk();
  const title = "Keputusan pemilik";
  switch (view?.status) {
    case "pending_approval":
      return outdated || expired ? <Point title={title} state="failed"><p>Usulan sudah tidak berlaku.</p></Point>
        : <Point title={title} state="waiting"><p>{approval ? "Menunggu persetujuanmu. Belum ada yang dijalankan." : "Menunggu persetujuan pemilik."}</p><Review /></Point>;
    case "approved": return <Point title={title} state="done"><p>Usulan disetujui.</p></Point>;
    case "reverted": return <Point title={title} state="done"><p>Disetujui, lalu dikembalikan.</p></Point>;
    case "rejected": return <Point title={title} state="failed"><p>Usulan ditolak. Tidak ada yang dijalankan.</p></Point>;
    case "superseded": return <Point title={title} state="failed"><p>Usulan ini sudah diganti.</p></Point>;
    default: return null;
  }
}

function ExecutionStep() {
  const { view, entry } = useDesk();
  const title = "Pelaksanaan";
  if (entry?.cancellation) return <Point title={title} state="failed"><p>Dibatalkan karena melanggar aturan.</p></Point>;
  const execution = view?.execution;
  if (!execution) return null;
  const { status, order, catalogVersion } = execution;
  const state = status === "executing" ? "running" : status === "failed" || status === "unknown" ? "failed" : "done";
  return <Point title={title} state={state}>
    <p>{label(status)}{order ? " · Pesanan " + order.number : catalogVersion !== null ? " · Katalog versi " + catalogVersion : ""}</p>
  </Point>;
}

/** What the agent did, where the owner decides, and what the system carried out afterwards. */
function Process({ result }: { result: RunResult }) {
  const { view, evidence, events } = useDesk();
  const phone = usePhone();
  const action = result.status === "usulan_siap" ? result.proposal.action : undefined;
  const steps = toSteps(view ? savedCalls(evidence ?? [], view.run) : liveCalls(events), action);
  if (!steps.length) return null;
  // On a phone the finished steps would push the decision off the first screens.
  if (phone) return <section className="panel stack process">
    <details><summary>Langkah agen · {steps.filter(s => s.state === "done").length} selesai</summary>
      <div className="stack"><Plan steps={result.plan} /><Trail steps={steps} /></div>
    </details>
    {view?.status && <ol className="trail"><OwnerStep /><ExecutionStep /></ol>}
  </section>;
  return <section className="panel stack process">
    <div className="between"><h2>Langkah agen</h2><Plan steps={result.plan} /></div>
    <Trail steps={steps}><OwnerStep /><ExecutionStep /></Trail>
  </section>;
}

/** What the figures rest on. The tab that explains the proposal best opens first. */
function Basis({ result }: { result: RunResult }) {
  const { view, evidence = [] } = useDesk();
  const tabs: Tab[] = [];
  if (result.recovery) tabs.push({ id: "rencana", title: "Rencana bertahap", content: <Recovery plan={result.recovery} /> });
  if (comparesSuppliers(evidence, result)) tabs.push({ id: "pemasok", title: "Pemasok", content: <Suppliers steps={evidence} result={result} /> });
  if (marginCheck(evidence)) tabs.push({ id: "laba", title: "Perubahan laba", content: <Causes steps={evidence} /> });
  if (view && result.tested.length) tabs.push({ id: "asumsi", title: "Asumsi", content: <Assumptions /> });
  if (result.personas.length || result.offerIdeas.length) tabs.push({ id: "ide", title: "Ide penawaran", content: <Ideas {...result} /> });
  if (!tabs.length) return null;
  return <Fold title="Dasar perhitungan">
    <Tabs label="Dasar perhitungan" tabs={tabs} />
    {view && <small>Data {view.run.snapshotId} · {view.run.goal}</small>}
  </Fold>;
}

function Conversation() {
  const { latest, stream, canWrite, busy } = useDesk();
  const [question, setQuestion] = useState("");
  if (!latest) return null;
  const { followUp, result, mode, id } = latest.run;
  const reply = resultText(result);
  return <Fold title="Pesan lanjutan" open={!!reply}>
    {followUp?.history.map((item, i) => <div key={i}><b>{item.question}</b><p>{item.answer}</p></div>)}
    {followUp && <b>{followUp.question}</b>}
    {reply && <p>{reply}</p>}
    {canWrite && <form className="stack tight" onSubmit={event => {
      event.preventDefault();
      void stream((emit, signal) => chronos.ask(id, question.trim(), emit, signal), "ask").then(ok => { if (ok) setQuestion(""); });
    }}>
      <label>Pesanmu<textarea required rows={2} maxLength={300} value={question} onChange={e => setQuestion(e.target.value)} placeholder="Kenapa memilih strategi ini?" /></label>
      <small>{mode === "terbatas" ? "Mode terbatas memakai jawaban berbasis aturan." : "Pesan dapat menghasilkan usulan baru."} Persetujuan hanya lewat tombol.</small>
      <Primary busy={busy} disabled={!question.trim()}>Kirim pesan</Primary>
    </form>}
    {latest.run.module && <Link className="textlink" href={"/ruang/" + latest.run.module + "?run=" + encodeURIComponent(id)}>Buka di Simulasi strategi <Icon name="next" size={15} /></Link>}
  </Fold>;
}

/** Outside the component, so it runs once when the form opens and not on every render. */
const show = (element: HTMLElement | null) => element?.scrollIntoView({ block: "nearest" });

export function Decisions() {
  const { twin, latest, view, unsaved, canWrite, outdated } = useDesk();
  const run = view?.run;
  const current = run?.id ?? unsaved?.runId;
  const result = run?.result ?? unsaved?.result;
  const hasProposal = result?.status === "usulan_siap";
  const retarget = useSearchParams().has("target") && canWrite;
  return <>
    <Heading title="Ruang keputusan" aside={result && canWrite && <div className="row">
      <Link className="secondary" href="/keputusan?target"><Icon name="target" />Uji target lain</Link>
      {hasProposal && run && <a className="secondary shortcut" href="#usulan">Lihat usulan<Icon name="down" size={15} /></a>}
    </div>}>
      <span>{business(twin.scenario)}</span>
      {run && <span>{time(run.createdAt)}</span>}
      {result && <span>{(run?.mode ?? unsaved?.mode) === "terbatas" ? "Mode terbatas" : "Mode AI"}</span>}
    </Heading>
    {result && retarget && <section className="stack tight retarget" aria-label="Uji target lain" ref={show}>
      <GoalForm id="target" />
      <Link className="textlink start" href="/keputusan"><Icon name="close" size={15} />Tutup tanpa menguji</Link>
    </section>}
    <Choice />
    {!result ? <Introduction /> : <>
      {unsaved && <Notice error>Hasil belum tersimpan. Persetujuan dan revisi tidak tersedia. Jalankan ulang lewat Uji target lain.</Notice>}
      {outdated && <Notice>Data usaha sudah berubah. Hasil ini memakai periode lama. Pilih Uji target lain untuk mendapatkan usulan terbaru.</Notice>}
      {latest && latest.run.id !== run?.id && <Notice>{resultText(latest.run.result)} Usulan sebelumnya tetap bisa ditinjau.</Notice>}
      {!hasProposal && <Notice>{resultText(result)}</Notice>}
      <Process key={"process-" + current} result={result} />
      <div className="decision">
        {result.tested.length > 0 && <Comparison key={"simulation-" + current} branches={result.tested} target={run?.targetProfit ?? null} suggested={hasProposal ? result.proposal.branchId : null} />}
        <aside id="usulan" className="stack spaced">
          {hasProposal && run && <ProposalCard key={run.id} />}
          {result.status === "butuh_jawaban" && <GoalForm />}
          {latest && !isStrategy(latest.run) ? <Link className="secondary" href={"/ruang/"+latest.run.module+"?run="+encodeURIComponent(latest.run.id)}><Icon name="back"/>Buka percakapan</Link> :
            !outdated && view?.status !== "superseded" && <Conversation key={"conversation-" + latest?.run.id} />}
        </aside>
        <Basis key={"basis-" + current} result={result} />
      </div>
    </>}
  </>;
}
