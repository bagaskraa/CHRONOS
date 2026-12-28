"use client";

import { useState } from "react";
import { chronos } from "@/lib/client/chronos";
import { amountIn, money } from "./format";
import { Currency, Icon, Primary } from "./parts";
import { isStrategy } from "../ruang/session";
import { useDesk } from "./workspace";

export function GoalForm({ id: formId = "decision-goal" }: { id?: string }) {
  const { twin, id, stream, busy, canWrite, quota, latest, profile } = useDesk();
  const rules = profile.rules ?? latest?.run.rules ?? twin.defaultRules;
  // Fixed for as long as the form is open. A newer analysis may not change the field behind the owner's back.
  const [start] = useState(latest?.run.targetProfit ?? twin.scenario.targetProfit);
  const [target, setTarget] = useState(start ?? 0);
  const gap = target - twin.current.profit;
  if (!canWrite) return <section className="panel inspector stack"><h2>Aturan pemilik</h2>
    <p>Kamu memiliki akses baca. Hanya pemilik usaha yang bisa memulai simulasi.</p></section>;
  return <form id={formId} className="panel inspector stack" onSubmit={event => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const suggestion = (event.nativeEvent as SubmitEvent).submitter?.dataset;
    const amount = suggestion?.goal ? Number(suggestion.target) : target;
    const judgeCode = String(values.get("code") || "").trim();
    void stream((emit, signal) => chronos.start({
      scenarioId: id, module: "chronos", goal: suggestion?.goal ?? String(values.get("goal")).trim(), targetProfit: amount || undefined,
      ...(judgeCode && { judgeCode }),
      rules: {
        keepStaff: values.has("keepStaff"), keepPrices: values.has("keepPrices"),
        sampleBeforeSwitch: values.has("sampleBeforeSwitch"),
        maxSpendPerAction: amountIn(values, "perAction"), maxSpendPerMonth: amountIn(values, "perMonth"),
      },
    }, emit, signal), "start");
  }}>
    <h2 className="row"><Icon name="target" size={22} />Target usaha</h2>
    <label>Tujuan<input required name="goal" maxLength={300} defaultValue={(latest && isStrategy(latest.run) ? latest.run.goal : undefined) ?? "Naikkan laba bulanan"} /></label>
    <div>
      <Currency title="Target laba per bulan" name="target" min={1} value={start ?? ""} onChange={setTarget} />
      {target > 0 && <small className="gap-note">{twin.current.dataGaps.length ? "Laba saat ini masih berupa batas atas." :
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
