"use client";

import { Preferences } from "../_ui/preferences";
import { rooms } from "../ruang/session";
import Link from "next/link";
import { useState } from "react";
import type { PeriodView } from "@/lib/agent/events";
import { business, delta, fixed, human, ingredientPriceMissing, money, num, period, scale, time } from "../_ui/format";
import { Fact, Heading, Icon, Notice } from "../_ui/parts";
import { useDesk } from "../_ui/workspace";
import { BriefingPanel } from "./briefing";

function Waterfall({ data }: { data: PeriodView }) {
  const { revenue, ingredientCost, fixedCost, wasteCost, profit } = data;
  const afterIngredients = revenue - ingredientCost;
  const afterFixed = afterIngredients - fixedCost;
  const bars = [
    { text: "Omzet", from: 0, to: revenue, amount: revenue },
    { text: "Bahan", from: revenue, to: afterIngredients, amount: ingredientCost },
    { text: "Tetap", from: afterIngredients, to: afterFixed, amount: fixed(data) },
    { text: "Limbah", from: afterFixed, to: profit, amount: wasteCost },
    { text: "Laba", from: 0, to: profit, amount: profit },
  ];
  const { position } = scale(bars.map(b => b.to));
  const unit = Math.max(revenue, Math.abs(profit), fixedCost, ingredientCost) >= 1e6 ? 1e6 : 1e3;
  return <figure className="waterfall">
    <figcaption className="between"><b>Dari omzet ke laba</b><small>Dalam {unit === 1e6 ? "juta" : "ribu"} rupiah</small></figcaption>
    <div className="plot">
      <span className="axis" style={{ bottom: position(0) + "%" }} />
      {bars.map(({ text, from, to, amount }, index) => {
        const high = position(Math.max(from, to));
        const low = position(Math.min(from, to));
        const cost = index > 0 && index < 4;
        return <div className="column" key={text} title={text + " · " + money(amount)}>
          <span className="bar-value" style={{ bottom: high + "%" }}>
            {amount === null ? "—" : (cost && amount ? "−" : "") + num(amount / unit)}
          </span>
          {amount !== null && <span className={"pillar" + (cost ? " expense" : "")} style={{ bottom: low + "%", height: (high - low) + "%" }} />}
          {index < bars.length - 1 && <span className="connector" style={{ bottom: position(to) + "%" }} />}
          <span className="bar-name">{text}</span>
        </div>;
      })}
    </div>
  </figure>;
}

function Source() {
  const { twin: { dataCard: source, snapshotId }, uploads, id } = useDesk();
  const upload = uploads.find(item => item.id === id);
  return <details className="panel source">
    <summary><span className="row"><Icon name="file" /> Sumber dan asumsi data</span></summary>
    <div className="stack">
      <p>{human(source.label)} · {source.rentang_tanggal.mulai} – {source.rentang_tanggal.selesai}</p>
      <p>{source.batas_keberlakuan}</p>
      <div className="facts">
        {Object.entries(source.asal_parameter).map(([key, value]) => <Fact title={human(key)} key={key}>{value}</Fact>)}
        {"seed" in source && <Fact title="Generator contoh">v{source.versi_generator} · seed {source.seed}</Fact>}
        {upload && <Fact title="Diunggah">{time(upload.savedAt)}</Fact>}
        <Fact title="ID data">{snapshotId}</Fact>
      </div>
    </div>
  </details>;
}

function Profit({ data, current, select }: { data: PeriodView; current: boolean; select: (isCurrent: boolean) => void }) {
  const { twin: { previous } } = useDesk();
  const gaps = data.dataGaps.length > 0;
  return <section className="panel profit stack">
    <div className="between">
      <h2>Laba {gaps ? "paling banyak" : "bersih"}</h2>
      {previous && <div className="toggle">
        <button aria-pressed={current} onClick={() => select(true)}>Periode ini</button>
        <button aria-pressed={!current} onClick={() => select(false)}>Sebelumnya</button>
      </div>}
    </div>
    <div aria-live="polite">
      <div className="row"><strong className="amount">{money(data.profit)}</strong>
        {current && previous && !gaps && !previous.dataGaps.length && <span className={data.profit < previous.profit ? "tag down" : "tag good"}>
          {delta(data.profit, previous.profit)}
        </span>}
      </div>
      <small>{current && previous ? "Dibanding " + money(previous.profit) + (previous.dataGaps.length ? " (batas atas)" : "") + " pada periode sebelumnya" : period(data.period)}</small>
    </div>
    {gaps && <Notice>{data.dataGaps.map((gap,i) => <p key={i}>{gap.message}</p>)}</Notice>}
    <Waterfall data={data} key={data.period.start} />
    <div className="metrics">
      <div><small>Omzet bersih</small><b>{money(data.revenue)}</b></div>
      <div><small>Titik impas</small><b>{gaps ? "Data kurang" : data.breakEvenRevenue === null ? "Belum tercapai" : money(data.breakEvenRevenue)}</b></div>
      <div><small>Terjual</small><b>{num(data.units)} porsi</b></div>
    </div>
    <details><summary>Rincian perhitungan</summary><div className="facts">
      <Fact title="Omzet setelah diskon">{money(data.revenue)}</Fact>
      <Fact title="Diskon yang sudah dipotong">{money(data.discount)}</Fact>
      <Fact title="Biaya bahan">{money(data.ingredientCost)}</Fact>
      <Fact title="Biaya tetap">{money(fixed(data))}</Fact>
      <Fact title="Limbah">{money(data.wasteCost)}</Fact>
      <Fact title={gaps ? "Laba paling banyak" : "Laba bersih"}>{money(data.profit)}</Fact>
    </div></details>
  </section>;
}

/** Only a summary. The target is set on the decision page, so there is one place to start a test. */
function Target() {
  const { twin, canWrite, profile, latest } = useDesk();
  const rules = profile.rules ?? latest?.run.rules ?? twin.defaultRules;
  const target = latest?.run.targetProfit ?? twin.scenario.targetProfit;
  const gap = (target ?? 0) - twin.current.profit;
  return <section className="panel inspector stack">
    <h2 className="row"><Icon name="target" size={22} />Target usaha</h2>
    {target ? <div><strong className="amount">{money(target)}</strong>
      <small className="gap-note">{twin.current.dataGaps.length ? "Laba saat ini masih berupa batas atas." :
        gap > 0 ? "Butuh tambahan " + money(gap) + " dari laba saat ini." : "Laba saat ini sudah mencapai target."}</small></div>
      : <p>Belum ada target laba.</p>}
    <div className="facts">
      <Fact title="Pertahankan harga jual">{rules.keepPrices ? "Ya" : "Tidak"}</Fact>
      <Fact title="Pertahankan jumlah karyawan">{rules.keepStaff ? "Ya" : "Tidak"}</Fact>
      <Fact title="Uji sampel sebelum ganti pemasok">{rules.sampleBeforeSwitch ? "Ya" : "Tidak"}</Fact>
      <Fact title="Maksimum per tindakan">{money(rules.maxSpendPerAction)}</Fact>
      <Fact title="Maksimum per bulan">{money(rules.maxSpendPerMonth)}</Fact>
    </div>
    {canWrite && <Link className="secondary" href="/keputusan?target">{target ? "Ubah target di Keputusan" : "Tentukan target"}<Icon name="next" size={15} /></Link>}
  </section>;
}

export function Twin() {
  const { twin, canWrite, sessions } = useDesk();
  const [current, select] = useState(true);
  const data = current || !twin.previous ? twin.current : twin.previous;
  const { scenario } = twin;
  return <>
    <Heading title={business(scenario)} aside={canWrite && <div className="row">
      <Preferences/><Link href="/data" className="secondary"><Icon name="upload" />Kelola data</Link>
    </div>}>
      <span className="row"><Icon name="calendar" size={16} />{period(data.period)}</span>
      <span>{"seed" in twin.dataCard ? "Data contoh · " + scenario.id + (scenario.owner ? " · " + scenario.owner : "") : "Data unggahan"}</span>
    </Heading>
    <BriefingPanel />
    <div className="split">
      <Profit data={data} current={current} select={select} />
      <Target />
    </div>
    <div className="pair">
      <section className="panel stack">
        <div className="between"><h2>Biaya bahan</h2><small>{period(data.period)}</small></div>
        {!data.ingredients.length && <p>Belum ada biaya bahan tercatat.</p>}
        <div className="facts">{data.ingredients.map(item => <div className="ingredient" key={item.ingredient}>
          <Fact title={<>{human(item.ingredient)} <small>{num(item.usage)} {item.unit}</small></>}>{money(ingredientPriceMissing(data, item.ingredient) ? null : item.cost)}</Fact>
          <div className="linebar"><span style={{ width: item.cost * 100 / (data.ingredients[0].cost || 1) + "%" }} /></div>
        </div>)}</div>
      </section>
      <section className="panel stack">
        <div className="between"><h2>Margin per porsi</h2><small>Periode ini</small></div>
        <div className="tablewrap"><table>
          <thead><tr><th>Produk</th><th>Harga</th><th>Bahan</th><th>Margin</th></tr></thead>
          <tbody>{twin.products.map(item => <tr key={item.product}>
            <td>{item.product}</td>
            <td data-title="Harga">{money(item.price)}</td>
            <td data-title="Bahan">{money(item.cost)}</td>
            <td data-title="Margin"><strong>{money(item.margin)}</strong></td>
          </tr>)}</tbody>
        </table></div>
        <small>Hanya produk dengan biaya bahan lengkap yang ditampilkan. Margin belum memperhitungkan biaya tetap dan limbah.</small>
      </section>
    </div>
    {!!sessions.length && <section id="laporan" className="panel stack">
      <h2>Laporan pekerjaan</h2>
      {sessions.map(s => <Link className="between fact" key={s.id} href={"/ruang/"+s.module+"?run="+encodeURIComponent(s.id)}>
        <span>{rooms[s.module].title} · {s.title}</span><Icon name="next"/>
      </Link>)}
    </section>}
    <Source />
  </>;
}
