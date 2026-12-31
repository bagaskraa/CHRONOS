"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { judgeCode } from "@/lib/client/chronos";
import { Modal } from "./parts";

export const useJudge = () => useSyncExternalStore(judgeCode.watch, judgeCode.read, () => "");

function Entry({ close }: { close: () => void }) {
  const [code, setCode] = useState("");
  const field = useRef<HTMLInputElement>(null);
  // A dialog opens with the focus on its first button, which closes it.
  useEffect(() => field.current?.focus(), []);
  function save() {
    if (!code.trim()) return;
    judgeCode.save(code.trim());
    close();
  }
  return <Modal title="Kode juri" close={close}>
    <p>Analisis AI akan memakai jatah juri selama tab ini terbuka. Kodenya diperiksa saat analisis berikutnya dimulai.</p>
    <label>Kode<input ref={field} type="password" maxLength={200} autoComplete="off" value={code} onChange={event => setCode(event.target.value)}
      onKeyDown={event => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        save();
      }} /></label>
    <button type="button" className="secondary" disabled={!code.trim()} onClick={save}>Pasang kode</button>
  </Modal>;
}

/** Sits inside the forms that start an analysis, so it has no form of its own. */
export function JudgeCode() {
  const saved = useJudge();
  const [open, setOpen] = useState(false);
  return <>
    {saved ? <button type="button" className="textlink start" onClick={() => judgeCode.save("")}>Kode juri terpasang · Hapus</button>
      : <button type="button" className="textlink start" onClick={() => setOpen(true)}>Punya kode juri?</button>}
    {open && <Entry close={() => setOpen(false)} />}
  </>;
}
