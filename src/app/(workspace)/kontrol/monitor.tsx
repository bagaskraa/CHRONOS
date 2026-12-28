import { useState } from "react";
import Link from "next/link";
import { chronos } from "@/lib/client/chronos";
import { label, money, period, range, signed, time } from "../_ui/format";
import { Confirm, Fact, Notice } from "../_ui/parts";
import { useDesk } from "../_ui/workspace";

export function Monitor() {
  const { monitor, twin, id, canWrite, task, busy, refresh, notify } = useDesk();
  const [outcome, ask] = useState<"sesuai" | "di_bawah">();
  const sample = "seed" in twin.dataCard;
  return <section id="evaluasi" className="panel stack">
    <div className="between"><h2>Hasil bulanan</h2><small>{period(monitor.current)}</small></div>
    {monitor.waiting.length > 0 && <Notice>Menunggu data sebulan penuh untuk {monitor.waiting.map(label).join(", ")}.</Notice>}
    {!monitor.reports.length && <p>Bandingkan proyeksi dengan laba periode berikutnya. Permintaan sampel saja belum mengubah laba usaha.</p>}
    {monitor.reports.map((report,i) => <details key={report.at} open={i === 0} className="breakdown">
      <summary>{period(report.after.period)} · {report.source === "sintetis" ? "Data contoh" : "Unggahan"}</summary>
      <p>{report.message}</p>
      <div className="facts">
        <Fact title="Laba sebelumnya">{money(report.before.profit)}</Fact>
        {report.expected && <Fact title="Proyeksi">{money(report.expected.base)} · {range(report.expected)}</Fact>}
        <Fact title="Laba periode ini">{money(report.after.profit)}</Fact>
        <Fact title="Perubahan dari faktor lain">{signed(report.outside)}</Fact>
        <Fact title="Saran">{label(report.advice)}</Fact>
      </div>
      <div className="between"><small>{time(report.at)}</small>
        {report.advice === "pertimbangkan_kembalikan" && monitor.undoable.length > 0 && <a href="#tindakan" className="textlink">Lihat tindakan yang bisa dikembalikan</a>}
      </div>
    </details>)}
    {canWrite && sample && monitor.canSkipMonth && <form className="advance row" onSubmit={event => {
      event.preventDefault();
      ask(new FormData(event.currentTarget).get("outcome") === "di_bawah" ? "di_bawah" : "sesuai");
    }}>
      <select name="outcome" aria-label="Kondisi bulan berikutnya">
        <option value="sesuai">Sesuai proyeksi</option><option value="di_bawah">Di bawah proyeksi</option>
      </select>
      <button className="secondary" disabled={busy}>Majukan demo 1 bulan</button>
    </form>}
    {canWrite && !sample && <Link className="textlink start" href="/data">Unggah data bulan berikutnya</Link>}
    {outcome && <Confirm title="Majukan demo 1 bulan" action="Ya, majukan" close={() => ask(undefined)} run={() => void task(async () => {
      const { report } = await chronos.nextMonth(id, outcome);
      await refresh();
      notify(report.message);
    })}><p>Data contoh akan maju satu bulan dengan hasil {outcome === "sesuai" ? "sesuai proyeksi" : "di bawah proyeksi"}. Ringkasan diperbarui dan usulan lama tidak lagi berlaku.</p></Confirm>}
  </section>;
}
