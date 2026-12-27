import type { RunResult } from "@/lib/agent/types";
import type { RunView } from "@/lib/client/chronos";
import { actionName, human, label, money, num, range, time } from "../_ui/format";
import { Fact, Icon, Notice } from "../_ui/parts";

type Value = { value: string };
type Investigation = {
  perubahan?: Value; laba_sebelumnya?: Value; laba_sekarang?: Value;
  penyebab?: { jenis: string; bahan?: string; dampak: Value }[];
};
type Search = {
  biaya_sekarang_per_bulan?: Value;
  kandidat?: { supplierId: string; biaya_per_bulan: Value; pembelian_minimum: Value;
    harus_beli_lebih_dari_kebutuhan: boolean; sisa_keburu_rusak: boolean; belum_terverifikasi: string[] }[];
};

export function Evidence({ steps, result }: { steps: RunView["run"]["steps"]; result: RunResult }) {
  const check = steps.findLast(s => s.tool === "investigate_margin" && s.ok);
  const investigation = check?.output as Investigation | undefined;
  const searches = steps.filter(s => s.tool === "search_suppliers").map(s => s.output as Search);
  const recovery = result.recovery;
  return <>
    {recovery && <section className="panel stack">
      <h2>Rencana bertahap</h2>
      <p>Target {money(recovery.targetProfit)} belum terjangkau. {recovery.interimTarget !== null && "Target sementara " + money(recovery.interimTarget) + "."} Hanya langkah yang diusulkan sekarang yang bisa disetujui.</p>
      <ol>{recovery.steps.map(({ action, profit }, i) => <li key={i}>{actionName(action)} {profit && " · " + range(profit)}</li>)}</ol>
    </section>}
    {check && <section className="panel stack">
      <div className="between"><h2>Perubahan laba</h2><small>Observasi · {time(check.at)}</small></div>
      {investigation?.perubahan ? <>
        <p>Dari {investigation.laba_sebelumnya?.value} ke {investigation.laba_sekarang?.value} · <b>{investigation.perubahan.value}</b></p>
        <div className="facts">{investigation.penyebab?.map((cause, i) =>
          <Fact key={i} title={label(cause.jenis) + (cause.bahan ? " · " + cause.bahan : "")}>{cause.dampak.value}</Fact>)}</div>
        <small>Faktor utama dari catatan usaha. Perubahan lain juga dapat memengaruhi selisih akhir.</small>
      </> : <p>Belum ada dua periode lengkap untuk dibandingkan.</p>}
    </section>}
    {(searches.length > 0 || result.offers.length > 0) && <section className="panel stack">
      <h2>Perbandingan pemasok</h2>
      {!result.offers.length && <p>Belum ada penawaran yang bisa diverifikasi.</p>}
      {result.offers.map(offer => {
        const search = searches.find(s => s?.kandidat?.some(c => c.supplierId === offer.id));
        const cost = search?.kandidat?.find(c => c.supplierId === offer.id);
        return <div className="breakdown stack tight" key={offer.id}>
          <div className="between"><h3>{offer.name} · {offer.ingredient}</h3><b>{money(offer.unitPrice)}/{offer.unit}</b></div>
          {offer.source && /^https?:\/\//.test(offer.source.url) ?
            <a className="textlink" href={offer.source.url} target="_blank" rel="noopener noreferrer">Sumber · {time(offer.source.checkedAt)}<Icon name="launch" size={14} /></a> : <small>Data contoh</small>}
          {!offer.meetsSpec && <Notice>Spesifikasi tidak sesuai kebutuhan.</Notice>}
          {cost && <div className="facts">
            <Fact title="Biaya bulanan saat ini">{search?.biaya_sekarang_per_bulan?.value ?? "Belum diketahui"}</Fact>
            <Fact title="Perkiraan biaya bulanan">{offer.shipping === null && "Mulai "}{cost.biaya_per_bulan.value}</Fact>
            <Fact title="Biaya sekali beli">{cost.pembelian_minimum.value}</Fact>
          </div>}
          <small>Minimum {offer.minOrder === null ? "belum diketahui" : num(offer.minOrder) + " " + offer.unit} · Ongkir {money(offer.shipping)} · Masa simpan {offer.shelfLifeDays === null ? "belum diketahui" : offer.shelfLifeDays + " hari"}</small>
          {cost?.belum_terverifikasi?.length ? <small>Belum terverifikasi · {cost.belum_terverifikasi.map(label).join(", ")}</small> : null}
          {cost?.harus_beli_lebih_dari_kebutuhan && <Notice>Jumlah minimum melebihi kebutuhan. {cost.sisa_keburu_rusak && "Sisa berisiko rusak."}</Notice>}
        </div>;
      })}
    </section>}
  </>;
}

export function Ideas({ personas, offerIdeas }: Pick<RunResult, "personas" | "offerIdeas">) {
  if (!personas.length && !offerIdeas.length) return null;
  return <section className="panel stack">
    <h2>Pembeli dan ide penawaran</h2>
    <div className="pair">
      {personas.map(item => <div key={item.id} className="stack tight">
        <h3>{item.name}</h3>
        <p>{num(item.basis.shareOfUnits * 100)}% porsi · Favorit {item.basis.favorite} · Rata-rata {money(item.basis.averagePrice)}</p>
        <p><b>Dugaan</b> · {item.hypothesis}</p><p>{item.test}</p>
      </div>)}
      {offerIdeas.map(item => <div key={item.id} className="stack tight">
        <h3>{human(item.name)}</h3>
        <p>Harga {money(item.price)} · Bahan {money(item.cost)} · Margin {money(item.margin)}</p>
        {item.hours && <small>Berlaku pukul {item.hours.start}.00 – {item.hours.end}.00</small>}
        {item.neededPerDay !== null && <small>Perlu terjual {num(item.neededPerDay)} per hari agar proyeksi tercapai.</small>}
      </div>)}
    </div>
  </section>;
}
