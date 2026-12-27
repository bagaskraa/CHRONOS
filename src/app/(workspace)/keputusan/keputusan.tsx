"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { chronos } from "@/lib/client/chronos";
import type { RunResult } from "@/lib/agent/types";
import { business, fixed, money, period, time } from "../_ui/format";
import { Fact, Heading, Icon, Notice, Primary } from "../_ui/parts";
import { GoalForm } from "../_ui/goal";
import { errorText, useDesk } from "../_ui/workspace";
import { ProposalCard } from "../_ui/proposal";
import { Comparison, Assumptions } from "./comparison";
import { Evidence, Ideas } from "./evidence";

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
          <Link className="textlink" href="/kontrol">Lihat riwayat tindakan <Icon name="next" size={15} /></Link>
        </section>
      </div>
      <GoalForm />
    </div>
    {ideas && <Ideas {...ideas} />}
    {error && <Notice error>{error} <button className="textlink" onClick={() => { setError(""); setAttempt(attempt + 1); }}>Muat ulang ide penawaran</button></Notice>}
  </>;
}

function resultText(result: RunResult) {
  switch (result.status) {
    case "jawaban": return result.answer;
    case "butuh_jawaban": return result.question;
    case "tanpa_usulan": return result.reason;
    case "di_luar_topik": return result.message;
    case "batas_habis": return "Analisis terhenti sebelum selesai. Jalankan kembali dari Ringkasan.";
    case "model_gagal": return "Analisis belum berhasil. Coba lagi dari Ringkasan.";
    case "usulan_siap": return null;
  }
}

function Conversation() {
  const { latest, stream, canWrite, busy } = useDesk();
  const [question, setQuestion] = useState("");
  if (!latest) return null;
  const { followUp, result, mode, id } = latest.run;
  const reply = resultText(result);
  return <section className="panel stack">
    <h2>Pesan lanjutan</h2>
    {followUp?.history.map((item, i) => <div key={i}><b>{item.question}</b><p>{item.answer}</p></div>)}
    {followUp && <b>{followUp.question}</b>}
    {reply && <p>{reply}</p>}
    {canWrite && <form className="stack tight" onSubmit={event => {
      event.preventDefault();
      void stream((emit, signal) => chronos.ask(id, question.trim(), emit, signal), "ask").then(ok => { if (ok) setQuestion(""); });
    }}>
      <label>Pesanmu<textarea required rows={2} maxLength={300} value={question} onChange={e => setQuestion(e.target.value)} placeholder="Kenapa memilih strategi ini?" /></label>
      <small>{mode === "terbatas" ? "Mode terbatas memakai jawaban berbasis aturan." : "Pesan dapat menghasilkan usulan baru."} Persetujuan hanya lewat tombol.</small>
      <Primary disabled={busy || !question.trim()}>Kirim pesan</Primary>
    </form>}
  </section>;
}

export function Decisions() {
  const { twin, latest, view, unsaved, canWrite, evidence, outdated } = useDesk();
  const run = view?.run;
  const result = run?.result ?? unsaved?.result;
  const hasProposal = result?.status === "usulan_siap";
  return <>
    <Heading title="Ruang keputusan" aside={result && canWrite && <div className="row">
      <Link className="secondary" href="/twin#target"><Icon name="target" />Uji target lain</Link>
      {hasProposal && run && <a className="secondary shortcut" href="#usulan">Lihat usulan<Icon name="down" size={15} /></a>}
    </div>}>
      <span>{business(twin.scenario)}</span>
      {run && <span>{time(run.createdAt)}</span>}
      {result && <span>{(run?.mode ?? unsaved?.mode) === "terbatas" ? "Mode terbatas" : "Mode AI"}</span>}
    </Heading>
    {!result ? <Introduction /> : <>
      {unsaved && <Notice error>Hasil belum tersimpan. Persetujuan dan revisi tidak tersedia. Jalankan ulang dari Ringkasan.</Notice>}
      {outdated && <Notice>Data usaha sudah berubah. Hasil ini memakai periode lama. Uji target lagi dari Ringkasan untuk mendapatkan usulan terbaru.</Notice>}
      {latest && latest.run.id !== run?.id && <Notice>{resultText(latest.run.result)} Usulan sebelumnya tetap bisa ditinjau.</Notice>}
      {!hasProposal && <Notice>{resultText(result)}</Notice>}
      <div className="split">
        <div className="stack spaced" key={run?.id ?? unsaved?.runId}>
          {result.tested.length > 0 && <Comparison branches={result.tested} target={run?.targetProfit ?? null} suggested={hasProposal ? result.proposal.branchId : null} />}
          <Assumptions />
          <Evidence result={result} steps={evidence ?? []} />
          {run && <small>Data {run.snapshotId} · {run.goal} · {time(run.createdAt)}</small>}
        </div>
        <aside id="usulan" className="stack spaced">
          {hasProposal && run && <ProposalCard key={run.id} />}
          {result.status === "butuh_jawaban" && <GoalForm />}
          {latest?.run.module ? <Link className="secondary" href={"/ruang/"+latest.run.module+"?run="+encodeURIComponent(latest.run.id)}><Icon name="back"/>Buka percakapan</Link> :
            !outdated && view?.status !== "superseded" && <Conversation key={"conversation-" + latest?.run.id} />}
        </aside>
      </div>
      <Ideas {...result} />
    </>}
  </>;
}
