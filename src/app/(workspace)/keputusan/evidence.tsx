import type { RecoveryPlan, RunResult } from "@/lib/agent/types";
import type { RunView } from "@/lib/client/chronos";
import { actionName, human, label, minus, money, num, range, time } from "../_ui/format";
import { Fact, Icon } from "../_ui/parts";

type Steps = RunView["run"]["steps"];
type Value = { value: string };
type Investigation = {
  perubahan?: Value; laba_sebelumnya?: Value; laba_sekarang?: Value;
  penyebab?: { jenis: string; bahan?: string; dampak: Value }[];
};
type Search = {
  bahan?: string; biaya_sekarang_per_bulan?: Value | null;
  kandidat?: { supplierId: string; biaya_per_bulan: Value; pembelian_minimum: Value;
    harus_beli_lebih_dari_kebutuhan: boolean; sisa_keburu_rusak: boolean; belum_terverifikasi: string[] }[];
};

export const marginCheck = (steps: Steps) => steps.findLast(s => s.tool === "investigate_margin" && s.ok);
const searchesIn = (steps: Steps) => steps.filter(s => s.tool === "search_suppliers" && s.ok).map(s => s.output as Search);
export const comparesSuppliers = (steps: Steps, result: RunResult) => result.offers.length > 0 || searchesIn(steps).length > 0;

export function Recovery({ plan }: { plan: RecoveryPlan }) {
  return <>
    <p>Target {money(plan.targetProfit)} belum terjangkau. {plan.interimTarget !== null && "Target sementara " + money(plan.interimTarget) + "."} Hanya langkah yang diusulkan sekarang yang bisa disetujui.</p>
    <div className="facts">{plan.steps.map(({ action, profit }, i) =>
      <Fact key={i} title={i + 1 + ". " + actionName(action)}>{profit ? range(profit) : "Tanpa proyeksi laba"}</Fact>)}</div>
    <small>Hasil simulasi. Angka di kanan ialah perkiraan laba per bulan setelah langkah itu dan langkah sebelumnya berjalan.</small>
  </>;
}

export function Causes({ steps }: { steps: Steps }) {
  const check = marginCheck(steps);
  if (!check) return null;
  const { perubahan, laba_sebelumnya, laba_sekarang, penyebab = [] } = check.output as Investigation;
  if (!perubahan) return <p>Belum ada dua periode lengkap untuk dibandingkan.</p>;
  return <>
    <p>Dari {laba_sebelumnya?.value} ke {laba_sekarang?.value} · <b>{minus(perubahan.value)}</b></p>
    <div className="facts">{penyebab.map((cause, i) =>
      <Fact key={i} title={label(cause.jenis) + (cause.bahan ? " · " + cause.bahan : "")}>{minus(cause.dampak.value)}</Fact>)}</div>
    <small>Observasi dari catatan usaha · {time(check.at)}. Perubahan lain juga dapat memengaruhi selisih akhir.</small>
  </>;
}

/** Side by side, because the lowest price is not always the lowest cost. */
export function Suppliers({ steps, result }: { steps: Steps; result: RunResult }) {
  const { offers, tested } = result;
  if (!offers.length) return <p>Belum ada penawaran yang bisa diverifikasi.</p>;
  const searches = searchesIn(steps);
  const action = result.status === "usulan_siap" ? result.proposal.action : null;
  const simulated = new Set(tested.flatMap(b => b.levers).flatMap(l => l.type === "switch_supplier" ? [l.supplierId] : []));
  return [...new Set(offers.map(o => o.ingredient))].map(ingredient => {
    const search = searches.findLast(s => s.bahan === ingredient);
    const today = search?.biaya_sekarang_per_bulan?.value;
    return <div className="stack tight" key={ingredient}>
      <div className="between"><h3>{human(ingredient)}</h3>{today && <small>Biaya saat ini {today} per bulan</small>}</div>
      <div className="tablewrap suppliers"><table>
        <thead><tr><th>Pemasok</th><th>Harga</th>{search && <><th>Per bulan</th><th>Sekali beli</th></>}<th>Minimum</th><th>Ongkir</th><th>Masa simpan</th></tr></thead>
        {offers.filter(o => o.ingredient === ingredient).map(offer => {
          const cost = search?.kandidat?.find(c => c.supplierId === offer.id);
          const proposed = action?.type === "pesan_sampel" && action.supplierId === offer.id;
          const notes = [
            !offer.meetsSpec && "Spesifikasi tidak sesuai kebutuhan.",
            cost?.harus_beli_lebih_dari_kebutuhan && "Jumlah minimum melebihi kebutuhan." + (cost.sisa_keburu_rusak ? " Sisa berisiko rusak." : ""),
            !!cost?.belum_terverifikasi.length && "Belum terverifikasi · " + cost.belum_terverifikasi.map(label).join(", "),
          ].filter(Boolean).join(" ");
          return <tbody key={offer.id} data-proposed={proposed || undefined}>
            <tr>
              <td><strong>{offer.name}</strong>
                {(proposed || simulated.has(offer.id)) && <span className="tag">{proposed ? "Diusulkan" : "Dipakai di simulasi"}</span>}
                {offer.source && /^https?:\/\//.test(offer.source.url)
                  ? <a className="textlink" href={offer.source.url} target="_blank" rel="noopener noreferrer">Sumber · {time(offer.source.checkedAt)}<Icon name="launch" size={14} /></a>
                  : <small>Data contoh</small>}
              </td>
              <td data-title="Harga">{money(offer.unitPrice)}/{offer.unit}</td>
              {search && <>
                <td data-title="Per bulan"><strong>{cost ? (offer.shipping === null ? "Mulai " : "") + cost.biaya_per_bulan.value : "Belum dihitung"}</strong></td>
                <td data-title="Sekali beli">{cost?.pembelian_minimum.value ?? "Belum dihitung"}</td>
              </>}
              <td data-title="Minimum">{offer.minOrder === null ? "Belum diketahui" : num(offer.minOrder) + " " + offer.unit}</td>
              <td data-title="Ongkir">{offer.shipping === null ? "Belum diketahui" : money(offer.shipping)}</td>
              <td data-title="Masa simpan">{offer.shelfLifeDays === null ? "Belum diketahui" : offer.shelfLifeDays + " hari"}</td>
            </tr>
            {notes && <tr className="note"><td colSpan={7}><Icon name="info" size={15} />{notes}</td></tr>}
          </tbody>;
        })}
      </table></div>
    </div>;
  });
}

/** In a room every kind of evidence gets a panel of its own. The decision page shows the same parts in tabs. */
export function Evidence({ steps, result }: { steps: Steps; result: RunResult }) {
  return <>
    {result.recovery && <section className="panel stack"><h2>Rencana bertahap</h2><Recovery plan={result.recovery} /></section>}
    {marginCheck(steps) && <section className="panel stack"><h2>Perubahan laba</h2><Causes steps={steps} /></section>}
    {comparesSuppliers(steps, result) && <section className="panel stack"><h2>Perbandingan pemasok</h2><Suppliers steps={steps} result={result} /></section>}
  </>;
}

export function Ideas({ personas, offerIdeas }: Pick<RunResult, "personas" | "offerIdeas">) {
  return <div className="groups">
    {offerIdeas.length > 0 && <div className="stack">
      <h3>Penawaran yang bisa dicoba</h3>
      {offerIdeas.map(item => <div key={item.id} className="stack tight breakdown">
        <b>{human(item.name)}</b>
        <p>Harga {money(item.price)} · Bahan {money(item.cost)} · Margin {money(item.margin)}</p>
        {item.hours && <small>Berlaku pukul {item.hours.start}.00 – {item.hours.end}.00</small>}
        {item.neededPerDay !== null && <small>Perlu terjual {num(item.neededPerDay)} per hari agar proyeksi tercapai.</small>}
      </div>)}
    </div>}
    {personas.length > 0 && <div className="stack">
      <h3>Siapa yang membeli</h3>
      {personas.map(item => <div key={item.id} className="stack tight breakdown">
        <b>{item.name}</b>
        <p>{num(item.basis.shareOfUnits * 100)}% porsi · Favorit {item.basis.favorite} · Rata-rata {money(item.basis.averagePrice)}</p>
        <p><b>Dugaan</b> · {item.hypothesis} {item.test}</p>
      </div>)}
    </div>}
  </div>;
}
