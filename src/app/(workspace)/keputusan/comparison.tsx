import { useState } from "react";
import type { AssumptionChange } from "@/lib/domain/assumptions";
import type { TestedBranch } from "@/lib/agent/types";
import { chronos } from "@/lib/client/chronos";
import { initialProfit, label, money, num, range, scale, signed } from "../_ui/format";
import { Currency, Fact, Icon, Notice, Primary } from "../_ui/parts";
import { useDesk } from "../_ui/workspace";

export function Assumptions() {
  const { view, latest, busy, stream, canWrite, outdated } = useDesk();
  const [changed, setChanged] = useState(false);
  const run = view?.run;
  if (!run || !run.result.tested.length || !latest) return null;
  const a = run.assumptions;
  const fields: [AssumptionChange["field"], string, number][] = [
    ["wasteSaving", "Hemat limbah", a.wasteSaving.base],
    ["discountSaving", "Hemat diskon", a.discountSaving.base],
    ["bundle.revenue", "Omzet tambahan paket", a.bundle.revenue.base],
    ["bundle.cost", "Biaya tambahan paket", a.bundle.cost.base],
    ["promo.revenue", "Omzet tambahan promo", a.promo.revenue.base],
    ["promo.cost", "Biaya tambahan promo", a.promo.cost.base],
    ["bundlePromoOverlap", "Dampak paket dan promo yang tumpang tindih", a.bundlePromoOverlap],
  ];
  const editable = !outdated && canWrite && (!view.status || view.status === "pending_approval" || view.status === "rejected");
  return <details className="panel source" id="asumsi">
    <summary><span className="row"><Icon name="control" />{editable ? "Ubah asumsi per bulan" : "Asumsi per bulan"}</span></summary>
    {editable ? <form className="stack" onChange={event => {
      const form = new FormData(event.currentTarget);
      setChanged(fields.some(([field,, old]) => Number(form.get(field)) !== old));
    }} onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const changes = fields.flatMap(([field,, old]) => Number(form.get(field)) === old ? [] : [{ field, value: Number(form.get(field)) }]);
      if (changes.length) void stream((emit, signal) => chronos.changeAssumptions(latest.run.id, changes, emit, signal), "revise");
    }}>
      <p>Ubah satu atau beberapa angka. Hitung ulang akan mengganti usulan lama dan persetujuannya.</p>
      <div className="pair">{fields.map(([field, title, value]) => <Currency key={field} name={field} title={title} value={value} />)}</div>
      <Primary disabled={busy || !changed}>Hitung ulang</Primary>
    </form> : fields.map(([field, title, value]) => <Fact key={field} title={title}>{money(value)}</Fact>)}
  </details>;
}

const risks = ["dasar", "harga_bahan_naik", "pemasok_mundur", "permintaan_melonjak", "terburuk"] as const;
type Condition = typeof risks[number];

function estimate(branch: TestedBranch, risk: Condition) {
  if (risk === "terburuk") return branch.worstCase;
  if (risk === "dasar") return branch.profit.base;
  return branch.stress.find(s => s.kind === risk)?.profit ?? null;
}

export function Comparison({ branches, target, suggested }: { branches: TestedBranch[]; target: number | null; suggested?: string | null }) {
  const [choice, setChoice] = useState(suggested || branches[0].id);
  const [risk, setRisk] = useState<Condition>("dasar");
  const selected = branches.find(b => b.id === choice) ?? branches[0];
  // Reconstruct the baseline of this run, even after the owner advances the demo by a month.
  const baseline = initialProfit(selected);
  const plot = scale([baseline, target ?? 0, ...branches.flatMap(b => [b.profit.base, b.worstCase, ...b.stress.map(s => s.profit)])]);
  const value = estimate(selected, risk);
  const stress = selected.stress.find(s => s.kind === risk);
  const meets = risk === "dasar" ? selected.meetsTarget : stress?.meetsTarget ?? (value !== null && target !== null && value >= target);
  return <section className="panel stack comparison">
    <div className="between">
      <h2>Simulasi laba</h2>
      <select aria-label="Kondisi simulasi" value={risk} onChange={e => setRisk(e.target.value as Condition)}>
        {risks.map(key => <option value={key} key={key}>{key === "dasar" ? "Kondisi normal" : key === "terburuk" ? "Kasus terburuk" : label(key)}</option>)}
      </select>
    </div>
    <div className="row"><strong className="amount">{money(value)}</strong>
      {target !== null && value !== null && <span className={meets ? "tag good" : "tag"}>{meets ? "Target tercapai" : "Di bawah target"}</span>}
    </div>
    <div className="between"><small>Laba awal {money(baseline)}</small>{target !== null && <small className="row"><Icon name="target" size={16} />Target {money(target)}</small>}</div>
    <div className="bars">
      {branches.map(b => {
        const amount = estimate(b,risk);
        return <button key={b.id} aria-pressed={selected === b} onClick={() => setChoice(b.id)}>
          <span className="between"><span>{b.name}</span><strong>{money(amount)}</strong></span>
          <span className="rail">
            {amount !== null && <span className="fill" style={plot.bar(0,amount)} />}
            <span className="tick" style={{ left: plot.position(baseline) + "%" }} />
            {target !== null && <span className="tick goal" style={{ left: plot.position(target) + "%" }} />}
          </span>
        </button>;
      })}
    </div>
    <div className="keys row"><small>│ Laba awal</small>{target !== null && <small>┊ Target</small>}<small>Pilih strategi untuk melihat hitungannya.</small></div>
    <div className="stack tight breakdown">
      <h3>{selected.name}</h3>
      <p>{selected.levers.map(l => label(l.type)).join(" · ")}</p>
      {risk !== "dasar" && <Notice>{label(risk)} · {money(value)}
        {stress && " · " + num(stress.servedShare * 100) + "% tambahan permintaan terlayani"}</Notice>}
      <details>
        <summary>Perhitungan kondisi normal</summary>
        <Fact title="Laba awal">{money(baseline)}</Fact>
        <Fact title="Perubahan omzet">{signed(selected.revenueDelta)}</Fact>
        <Fact title="Perubahan biaya">{signed(selected.costDelta)}</Fact>
        <Fact title="Laba awal + perubahan omzet − perubahan biaya">{money(selected.profit.base)}</Fact>
        <small>Asumsi yang dipakai · {selected.assumptionsUsed.map(label).join(", ") || "Harga pemasok"}</small>
      </details>
      <Fact title="Rentang laba normal">{range(selected.profit)}</Fact>
      <Fact title="Kasus terburuk">{money(selected.worstCase)}</Fact>
      {!selected.certain && <Notice>Data belum lengkap. Penilaian target memakai perkiraan rendah. {selected.dataGaps.map(label).join(", ")}</Notice>}
    </div>
  </section>;
}
