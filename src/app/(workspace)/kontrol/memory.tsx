"use client";

import { useEffect, useState } from "react";
import type { MemoryView } from "@/lib/agent/events";
import { chronos } from "@/lib/client/chronos";
import { day } from "../_ui/format";
import { errorText, useDesk } from "../_ui/workspace";

export function Memory() {
  const { id, account, shop, twin, latest, canWrite, busy, task, notify } = useDesk();
  const [items, setItems] = useState<MemoryView["items"]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    chronos.memory(id).then(data => {
      if (active) { setItems(data.items); setError(""); }
    }).catch(e => { if (active) setError(errorText(e)); });
    return () => { active = false; };
  }, [id, shop, twin, latest, attempt]);

  const forget = (item: string) => task(async () => {
    await chronos.forget(id, item);
    retry(attempt + 1);
    notify("Sudah dilupakan. Analisis berikutnya tidak memakainya lagi.");
  });

  return <section className="panel stack">
    <h2>Ingatan agen</h2>
    {error ? <p role="alert">{error} <button className="textlink" onClick={() => retry(attempt + 1)}>Coba lagi</button></p> :
      !items ? <p>Memuat ingatan…</p> :
      !items.length ? <p>Belum ada yang diingat. Usulan yang kamu tolak dan hal yang kamu larang akan tercatat di sini.</p> :
      <div className="facts history">{items.map(item => <div key={item.id} className="between">
        <div><p>{item.message}</p>{item.since && <small>Sejak {day(item.since)}</small>}</div>
        {canWrite && <button disabled={busy} className="textlink" aria-label={"Lupakan: " + item.message} onClick={() => void forget(item.id)}>Lupakan</button>}
      </div>)}</div>}
    {!account.loggedIn && <small>Ingatan ini hanya ada di browser ini.{account.canLogIn && " Kalau kamu memakai akun, ingatannya bisa dibuka dari perangkat lain."}</small>}
  </section>;
}
