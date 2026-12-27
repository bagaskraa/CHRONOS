"use client";

import { useState } from "react";
import { chronos } from "@/lib/client/chronos";
import { money } from "./format";
import { Currency, Icon, Primary } from "./parts";
import { useDesk } from "./workspace";

export function GoalForm({ id: formId = "decision-goal" }: { id?: string }) {
  const { twin, id, stream, busy, canWrite, quota, latest, profile } = useDesk();
  const rules = profile.rules ?? latest?.run.rules ?? twin.defaultRules;
  const [target, setTarget] = useState(String(latest?.run.targetProfit ?? twin.scenario.targetProfit ?? ""));
  const gap = Number(target) - twin.current.profit;
  if (!canWrite) return <section className="panel inspector stack"><h2>Aturan pemilik</h2>
    <p>Kamu memiliki akses baca. Hanya pemilik usaha yang bisa memulai simulasi.</p></section>;
  return <form id={formId} className="panel inspector stack" onSubmit={event => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const suggestion = (event.nativeEvent as SubmitEvent).submitter?.dataset;
    const amount = suggestion?.goal ? suggestion.target : target;
    const judgeCode = String(values.get("code") || "").trim();
    void stream((emit, signal) => chronos.start({
      scenarioId: id, goal: suggestion?.goal ?? String(values.get("goal")).trim(), targetProfit: amount ? Number(amount) : undefined,
      ...(judgeCode && { judgeCode }),
      rules: {
        keepStaff: values.has("keepStaff"), keepPrices: values.has("keepPrices"),
        sampleBeforeSwitch: values.has("sampleBeforeSwitch"),
        maxSpendPerAction: Number(values.get("perAction")), maxSpendPerMonth: Number(values.get("perMonth")),
      },
    }, emit, signal), "start");
  }}>
    <h2 className="row"><Icon name="target" size={22} />Target usaha</h2>
    <label>Tujuan<input required name="goal" maxLength={300} defaultValue={(latest?.run.module ? undefined : latest?.run.goal) ?? "Naikkan laba bulanan"} /></label>
    <div>
      <Currency title="Target laba per bulan" name="target" min={1} value={target} onChange={setTarget} />
      {Number(target) > 0 && <small className="gap-note">{twin.current.dataGaps.length ? "Laba saat ini masih berupa batas atas." :
        gap > 0 ? "Butuh tambahan " + money(gap) + " dari laba saat ini." : "Laba saat ini sudah mencapai target."}</small>}
    </div>
    <fieldset className="checks">
      <legend>Aturan pemilik</legend>
      <label><input type="checkbox" name="keepPrices" defaultChecked={rules.keepPrices} />Pertahankan harga jual</label>
      <label><input type="checkbox" name="keepStaff" defaultChecked={rules.keepStaff} />Pertahankan jumlah karyawan</label>
      <label><input type="checkbox" name="sampleBeforeSwitch" defaultChecked={rules.sampleBeforeSwitch} />Uji sampel sebelum ganti pemasok</label>
    </fieldset>
    <details>
      <summary>Batas biaya dan kode juri</summary>
      <div className="stack">
        <Currency title="Maksimum per tindakan" name="perAction" value={rules.maxSpendPerAction} max={1_000_000_000} />
        <Currency title="Maksimum per bulan" name="perMonth" value={rules.maxSpendPerMonth} max={1_000_000_000} />
        <label>Kode juri (opsional)<input name="code" type="password" maxLength={200} autoComplete="off" /></label>
      </div>
    </details>
    <div className="bottom">
      <Primary disabled={busy || !target}>Uji strategi</Primary>
      <small>{quota.mode === "terbatas" ? "Mode terbatas · Simulasi berbasis aturan" : "Sisa " + quota.remaining + " analisis AI hari ini"}</small>
    </div>
  </form>;
}
