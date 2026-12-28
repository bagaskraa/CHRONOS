"use client";

import { useState } from "react";
import { amountIn } from "./format";
import { Currency, Icon, Modal, Primary } from "./parts";
import { useDesk } from "./workspace";

export function Preferences() {
  const { profile, twin, saveProfile, task, notify, busy, canWrite } = useDesk();
  const [show, toggle] = useState(false);
  const rules = profile.rules ?? twin.defaultRules;
  return canWrite && <>
    <button className="secondary" onClick={() => toggle(true)}><Icon name="control"/>Aturan usaha</button>
    {show && <Modal title="Aturan usaha" close={() => toggle(false)}>
      <p>Aturan ini berlaku untuk percakapan baru di usaha ini. Usulan sebelumnya tetap memakai aturan saat dibuat.</p>
      <form className="stack" onSubmit={event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        void task(async () => {
          await saveProfile({rules: {
            keepPrices: fields.has("keepPrices"), keepStaff: fields.has("keepStaff"),
            sampleBeforeSwitch: fields.has("sampleBeforeSwitch"),
            maxSpendPerAction: amountIn(fields, "perAction"), maxSpendPerMonth: amountIn(fields, "perMonth"),
          }});
          toggle(false);
          notify("Aturan usaha sudah disimpan.");
        }).then(ok => { if (!ok) toggle(false); });
      }}>
        <fieldset className="checks">
          <label><input type="checkbox" name="keepPrices" defaultChecked={rules.keepPrices}/>Pertahankan harga jual</label>
          <label><input type="checkbox" name="keepStaff" defaultChecked={rules.keepStaff}/>Pertahankan jumlah karyawan</label>
          <label><input type="checkbox" name="sampleBeforeSwitch" defaultChecked={rules.sampleBeforeSwitch}/>Uji sampel sebelum ganti pemasok</label>
        </fieldset>
        <Currency title="Maksimum per tindakan" name="perAction" value={rules.maxSpendPerAction} max={1e9}/>
        <Currency title="Maksimum per bulan" name="perMonth" value={rules.maxSpendPerMonth} max={1e9}/>
        <Primary disabled={busy}>Simpan aturan</Primary>
      </form>
    </Modal>}
  </>;
}
