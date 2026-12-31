import { useState } from "react";
import { assumptionFields, changesFrom, isStrategy } from "../ruang/session";
import type { TestedBranch } from "@/lib/agent/types";
import { chronos } from "@/lib/client/chronos";
import { initialProfit, label, money, num, range, scale, signed } from "../_ui/format";
import { Currency, Fact, Icon, Notice, Primary } from "../_ui/parts";
import { useDesk } from "../_ui/workspace";

export function Assumptions() {
  const { view, latest, busy, stream, canWrite, outdated } = useDesk();
  const [changed, setChanged] = useState(false);
  const run = view?.run;
  if (!run || !latest) return null;
  const fields = assumptionFields(run.assumptions);
  const editable = isStrategy(run) && !outdated && canWrite && (!view.status || view.status === "pending_approval" || view.status === "rejected");
  if (!editable) return <>
    <div className="facts">{fields.map(([field, title, value]) => <Fact key={field} title={title}>{money(value)}</Fact>)}</div>
    <small>Asumsi per bulan yang dipakai simulasi ini.</small>
  </>;
  return <form className="stack" onChange={event => {
    const form = new FormData(event.currentTarget);
    setChanged(changesFrom(fields, form).length > 0);
  }} onSubmit={event => {
    event.preventDefault();
    const changes = changesFrom(fields, new FormData(event.currentTarget));
    if (changes.length) void stream((emit, signal) => chronos.changeAssumptions(latest.run.id, changes, emit, signal), "revise");
  }}>
    <p>Angka per bulan ini asumsi, bukan catatan usahamu. Ubah lalu hitung ulang untuk melihat dampaknya. Usulan lama dan persetujuannya akan diganti.</p>
    <div className="pair">{fields.map(([field, title, value]) => <Currency key={field} name={field} title={title} value={value} />)}</div>
    <Primary busy={busy} disabled={!changed}>Hitung ulang</Primary>
  </form>;
}

const conditionName = (risk: Condition) => risk === "dasar" ? "Kondisi normal" : risk === "terburuk" ? "Kasus terburuk" : label(risk);
const change = (title: string, amount: number) => title + " " + (amount ? signed(amount) : "tetap");

const risks = ["dasar", "harga_bahan_naik", "pemasok_mundur", "permintaan_melonjak", "terburuk"] as const;
type Condition = typeof risks[number];

function meetsTarget(branch: TestedBranch, risk: Condition, target: number) {
  if (risk === "dasar") return branch.meetsTarget;
  const value = estimate(branch, risk);
  return branch.stress.find(s => s.kind === risk)?.meetsTarget ?? (value !== null && value >= target);
}

/** Reached by the middle estimate alone is no promise, so the owner reads that in the same place. */
function verdict(branch: TestedBranch, risk: Condition, target: number) {
  if (!meetsTarget(branch, risk, target)) return { sure: false, title: "Di bawah target", short: "Di bawah target" };
  // Only the worst case starts from the low estimates. The other conditions carry a middle estimate and no range.
  if (risk !== "terburuk" && branch.profit.low < target) return { sure: false, title: "Target tercapai di perkiraan tengah", short: "Capai target di perkiraan tengah" };
  return { sure: true, title: "Target tercapai", short: "Capai target" };
}

function estimate(branch: TestedBranch, risk: Condition) {
  if (risk === "terburuk") return branch.worstCase;
  if (risk === "dasar") return branch.profit.base;
  return branch.stress.find(s => s.kind === risk)?.profit ?? null;
}

export function Comparison({ branches, target, suggested, riskFirst = false }: { branches: TestedBranch[]; target: number | null; suggested?: string | null; riskFirst?: boolean }) {
  const [choice, setChoice] = useState(suggested || branches[0].id);
  const [risk, setRisk] = useState<Condition>(riskFirst ? "terburuk" : "dasar");
  const selected = branches.find(b => b.id === choice) ?? branches[0];
  // Reconstruct the baseline of this run, even after the owner advances the demo by a month.
  const baseline = initialProfit(selected);
  const plot = scale([baseline, target ?? 0, ...branches.flatMap(b => [b.profit.base, b.worstCase, ...b.stress.map(s => s.profit)])]);
  const value = estimate(selected, risk);
  const stress = selected.stress.find(s => s.kind === risk);
  const outcome = target !== null && value !== null ? verdict(selected, risk, target) : null;
  return <section className="panel stack comparison">
    <div className="stack tight">
      <h2>Kembaran kedaimu</h2>
      <p>Tiap cabang adalah salinan kedaimu dengan strategi berbeda. Kedai aslinya tidak ikut berubah.</p>
    </div>
    <div className="row" aria-live="polite"><strong className="amount">{money(value)}</strong>
      {outcome && <span className={outcome.sure ? "tag good" : "tag"}>{outcome.title}</span>}
    </div>
    {risk === "dasar" && selected.profit.low !== selected.profit.high && <p>Bisa antara <b>{range(selected.profit)}</b></p>}
    <div className="between"><small>{selected.name} · {conditionName(risk)}</small>{target !== null && <small className="row"><Icon name="target" size={16} />Target {money(target)}</small>}</div>
    <div className="root"><span className="node"><Icon name="shop" size={22} /></span><div><b>Kedaimu sekarang</b><small>Laba awal {money(baseline)}</small></div></div>
    <div className="bars branches" role="group" aria-label="Cabang strategi">
      {branches.map(b => {
        const amount = estimate(b,risk);
        return <button key={b.id} aria-pressed={selected === b} onClick={() => setChoice(b.id)}>
          <span className="between"><span className="row">{b.name}{b.id === suggested && <span className="tag">{riskFirst ? "Paling tahan" : "Diusulkan"}</span>}</span><strong>{money(amount)}</strong></span>
          {risk === "dasar" ? <small>{change("Omzet", b.revenueDelta)} · {change("Biaya", b.costDelta)}</small>
            : b.levers.length > 1 && <small>{b.levers.map(l => label(l.type)).join(" · ")}</small>}
          <span className="rail">
            {amount !== null && <span className="fill" style={plot.bar(0,amount)} />}
            <span className="tick" style={{ left: plot.position(baseline) + "%" }} />
            {target !== null && <span className="tick goal" style={{ left: plot.position(target) + "%" }} />}
          </span>
        </button>;
      })}
    </div>
    <div className="keys row"><small>│ Laba awal</small>{target !== null && <small>┊ Target</small>}<small>Pilih cabang untuk melihat hitungannya.</small></div>
    <div className="stack tight conditions">
      <h3>Kalau keadaannya berubah</h3>
      <div role="group" aria-label="Kondisi simulasi">{risks.map(key => {
        const amount = estimate(selected, key);
        const outcome = target !== null && amount !== null ? verdict(selected, key, target) : null;
        return <button key={key} type="button" aria-pressed={risk === key} onClick={() => setRisk(key)}>
          <span>{conditionName(key)}</span><strong>{money(amount)}</strong>
          {outcome && <small className={outcome.sure ? "reached" : ""}>{outcome.short}</small>}
        </button>;
      })}</div>
      <small>Laba cabang {selected.name}. Pilih kondisi untuk mengubah semua cabang di atas.</small>
    </div>
    <div className="stack tight breakdown">
      <h3>{selected.name}</h3>
      <p>{selected.levers.map(l => label(l.type)).join(" · ")}</p>
      {stress && <Fact title={conditionName(risk) + " · tambahan permintaan terlayani"}>{num(stress.servedShare * 100)}%</Fact>}
      <details>
        <summary>Perhitungan kondisi normal</summary>
        <Fact title="Laba awal">{money(baseline)}</Fact>
        <Fact title="Perubahan omzet">{signed(selected.revenueDelta)}</Fact>
        <Fact title="Perubahan biaya">{signed(selected.costDelta)}</Fact>
        <Fact title="Laba awal + perubahan omzet − perubahan biaya">{money(selected.profit.base)}</Fact>
        <small>Asumsi yang dipakai · {selected.assumptionsUsed.map(label).join(", ") || "Harga pemasok"}</small>
      </details>
      {!selected.certain && <Notice>Data belum lengkap. Penilaian target memakai perkiraan rendah. {selected.dataGaps.map(label).join(", ")}</Notice>}
    </div>
  </section>;
}
