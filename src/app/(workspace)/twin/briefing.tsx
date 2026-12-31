"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Briefing } from "@/lib/agent/events";
import { chronos } from "@/lib/client/chronos";
import { errorText, useDesk } from "../_ui/workspace";
import { Icon, Notice } from "../_ui/parts";

export function BriefingPanel() {
  const { id, twin, worry, monitor, canWrite, busy, stream, profile, latest } = useDesk();
  const [report, setReport] = useState<Briefing>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    chronos.briefing(id, worry).then(data => {
      if (active) { setReport(data); setError(""); }
    }).catch(e => { if (active) setError(errorText(e)); });
    return () => { active = false; };
  }, [id, twin, worry, attempt]);
  if (error) return <Notice error>{error} <button className="textlink" onClick={() => retry(attempt + 1)}>Muat laporan lagi</button></Notice>;
  if (!report || report.snapshotId !== twin.snapshotId) return null;
  const { goal, status } = report;
  return <section className="panel stack tight source" aria-label="Laporan awal">
    <h3 className="row"><Icon name="info" />{report.headline}</h3>
    {report.hunch && <p>{report.hunch}</p>}
    {!!report.causes.length && <p><b>Dugaan penyebab</b> · {report.causes.map(c => c.message).join(" ")}</p>}
    {status === "data_kurang" && report.dataGaps.map(gap => <p key={gap.code}>{gap.message}</p>)}
    {goal && canWrite && <div className="between">
      <span>{goal.text}</span>
      <button type="button" disabled={busy} className="primary" onClick={() => void stream((emit, signal) => chronos.start({
        scenarioId: id, module: "chronos", goal: goal.text, targetProfit: goal.targetProfit ?? undefined,
        rules: profile.rules ?? latest?.run.rules ?? twin.defaultRules,
      }, emit, signal), "start")}>
        {status === "hasil_di_bawah" ? "Cari cara lain" : "Carikan jalan keluar"}<span><Icon name="arrow" /></span>
      </button>
    </div>}
    {canWrite && status === "hasil_di_bawah" && monitor.undoable.length > 0 &&
      <Link className="textlink" href="/kontrol#tindakan">Tinjau tindakan yang bisa dikembalikan</Link>}
  </section>;
}
