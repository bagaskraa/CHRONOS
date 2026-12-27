import Link from "next/link";
import { chronos, type RunView } from "@/lib/client/chronos";
import { actionName, label, money, time } from "../_ui/format";
import { Icon, Fact, Notice } from "../_ui/parts";
import { useDesk } from "../_ui/workspace";
import type { RoomResult } from "./room";
import { Comparison } from "../keputusan/comparison";
import { Evidence } from "../keputusan/evidence";
import { assumptionFields, rooms, safestBranch, type Room } from "./session";

export function answer({ result }: RunView["run"]) {
  switch(result.status) {
    case "jawaban": return result.answer;
    case "butuh_jawaban": return result.question;
    case "tanpa_usulan": return result.reason;
    case "di_luar_topik": return result.message;
    case "batas_habis": return "Batas analisis tercapai. Coba lagi dengan satu pertanyaan yang lebih spesifik.";
    case "model_gagal": return "Analisis terhenti. Coba kirim ulang permintaanmu.";
    case "usulan_siap": return actionName(result.proposal.action) + ". " + result.proposal.reason;
  }
}

export function Report({ data, room, current }: { data: RoomResult; room:Room; current:boolean }) {
  const { busy, review, stream, canWrite, sessions } = useDesk();
  const { run, status, execution } = data;
  const { result, sourceId, changes } = run;
  const proposal = result.status === "usulan_siap" ? result.proposal : null;
  const source = sourceId ? sessions.find(s => s.id === sourceId || s.proposalId === sourceId) : undefined;
  const reference = !proposal && run.followUp?.proposalId || run.id;
  const canTransfer = !["model_gagal","batas_habis","butuh_jawaban","di_luar_topik"].includes(result.status);
  const next: Room[] = !canTransfer ? [] : room === "blackbox" ? ["doppelganger","chronos"] :
    room === "doppelganger" && result.offers.length ? ["chronos"] : room === "chronos" && result.tested.length ? ["domino"] : [];
  return <>
    {result.tested.length > 0 && <Comparison branches={result.tested} target={run.targetProfit} riskFirst={room === "domino"} suggested={room === "domino" ? safestBranch(result.tested) : proposal?.branchId}/>}
    {room !== "domino" && <Evidence result={result} steps={[...data.evidence ?? [], ...run.steps]}/>}
    <section className="panel stack">
      <div className="between"><h2>Laporan analisis</h2><small>{time(run.createdAt)}</small></div>
      <p>{run.followUp?.question ?? run.goal}</p>
      {run.followUp && <Link className="textlink" href={"/ruang/"+room+"?run="+encodeURIComponent(run.followUp.id)}>Buka laporan sebelumnya</Link>}
      {run.ingredient && <Fact title="Bahan">{run.ingredient}</Fact>}
      {run.targetProfit !== null && <Fact title="Target laba">{money(run.targetProfit)}</Fact>}
      {proposal && <Fact title="Usulan">{actionName(proposal.action)}</Fact>}
      {status && <Fact title="Keputusan">{label(status)}</Fact>}
      {execution && <Fact title="Pelaksanaan">{label(execution.status)}</Fact>}
      {result.tested.length > 0 && <details>
        <summary>Asumsi per bulan</summary>
        {assumptionFields(run.assumptions).map(([key,title,value]) => <Fact key={key} title={title}>{money(value)}</Fact>)}
      </details>}
      <details>
        <summary>Langkah dan sumber data</summary>
        <small>Versi {run.snapshotId}</small>
        {run.steps.map((step,i) => <Fact key={i} title={label(step.tool)}>{step.ok ? "Selesai" : "Gagal"} · {step.ms} ms</Fact>)}
        <button className="textlink" disabled={busy} onClick={() => void review(run.id,"/kontrol")}>Buka catatan lengkap <Icon name="next"/></button>
      </details>
      {(proposal || result.tested.length > 0 || run.followUp?.proposalId) &&
        <button className="secondary" disabled={busy} onClick={() => void review(run.id,"/keputusan")}>
          {proposal || run.followUp?.proposalId ? "Tinjau keputusan" : "Lihat perbandingan lengkap"} <Icon name="next"/>
        </button>}
      {current && canWrite && next.length > 0 && <div className="row">
        {next.map(target => <Link className="textlink" key={target} href={"/ruang/"+target+"?source="+encodeURIComponent(reference)}>
          {rooms[target].title} <Icon name="arrow"/>
        </Link>)}
      </div>}
      {room === "domino" && sourceId && <>
        <Notice>Uji ini tidak mengubah usulan awal. <Link className="textlink" href={"/ruang/chronos?run="+encodeURIComponent(sourceId)}>Buka simulasi asal</Link></Notice>
        {current && canWrite && !!changes?.length && source && (!source.status || source.status === "pending_approval") &&
          <button disabled={busy} className="secondary" onClick={() => {
            if (window.confirm("Usulan lama tidak bisa disetujui lagi setelah dihitung ulang. Hasil baru memerlukan persetujuan baru. Lanjutkan?")) {
              void stream((emit,signal) => chronos.changeAssumptions(sourceId,changes,emit,signal), "revise",
                id => "/ruang/chronos?run="+encodeURIComponent(id));
            }
          }}>Terapkan asumsi dan hitung ulang</button>}
      </>}
    </section>
  </>;
}
