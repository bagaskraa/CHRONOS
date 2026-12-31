"use client";

import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { CoffeeShop } from "../../_landing/graphics";
import { groupAmount, money } from "./format";
import { Loader } from "./loader";

const paths = {
  summary: "M3 4h7v7H3zM14 4h7v4h-7zM3 15h7v5H3zM14 12h7v8h-7z",
  choices: "M5 20V10a4 4 0 0 1 4-4h10m-4-4 4 4-4 4M5 11a5 5 0 0 0 5 5h9m-4-4 4 4-4 4",
  control: "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  close: "M6 6l12 12M18 6 6 18", down: "m6 9 6 6 6-6", next: "m9 6 6 6-6 6",
  arrow: "M4 12h16m-7-7 7 7-7 7", back: "M20 12H4m7-7-7 7 7 7",
  launch: "M5 19 19 5M6 5h13v13", check: "m5 12 4 4L19 6",
  calendar: "M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3M3 10h18M8 3v4m8-4v4",
  upload: "M4 15v3q0 2 2 2h12q2 0 2-2v-3M12 15V3M7 8l5-5 5 5",
  file: "M14 3H6q-1 0-1 1v16q0 1 1 1h12q1 0 1-1V8l-5-5v5h5M9 12h6m-6 4h4",
  target: "M20 12a8 8 0 1 1-8-8m4 8a4 4 0 1 1-4-4m0 4 5-5m0 0V4l3-2v2h2l-2 3Z",
  moon: "M21 14a9 9 0 0 1-11-11A9 9 0 1 0 21 14Z",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 1 1 16 0",
  undo: "M3 11a9 9 0 1 1 2 7M3 4v7h7",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2",
  menu: "M4 5h16M4 12h16M4 19h16",
  stop: "M7 7h10v10H7z",
  eye: "M2 12q4-7 10-7t10 7q-4 7-10 7T2 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  eyeoff: "M2 12q4-7 10-7t10 7q-4 7-10 7T2 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0M4 20 20 4",
  mail: "M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M4 7l8 6 8-6",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5m0-9v.15",
  cup: "M3 9h14v4a7 6 0 0 1-14 0ZM17 10h2a3 3 0 0 1-3 5M3 22h16M7 3v2m4-3v3m4-2v2",
};

export function Icon({ name, size = 18 }: { name: keyof typeof paths | "shop"; size?: number }) {
  if (name === "shop") return <CoffeeShop size={size} />;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

/** `busy` covers every task in the workspace, so only the button that started one shows the moving logo. */
export function Primary({ children, disabled, busy = false }: { children: ReactNode; disabled?: boolean; busy?: boolean }) {
  const [sent, setSent] = useState(false);
  const [before, setBefore] = useState(busy);
  if (before !== busy) {
    setBefore(busy);
    if (!busy) setSent(false);
  }
  return <button className="primary" type="submit" disabled={disabled || busy} onClick={e => setSent(e.currentTarget.form?.checkValidity() ?? false)}>
    {children}<span>{busy && sent ? <Loader /> : <Icon name="arrow" />}</span>
  </button>;
}

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  // A layout effect closes the dialog while it is still on the page, so the focus returns to the button that opened it.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="stack">
      <div className="between"><h2>{title}</h2><button type="button" className="icon" aria-label="Tutup" onClick={close}><Icon name="close" /></button></div>
      {children}
    </div>
  </dialog>;
}

/** For steps that cannot be taken back. The browser's own dialog looks like it belongs to another program. */
export function Confirm({ title, action, danger = false, children, close, run }: {
  title: string; action: string; danger?: boolean; children: ReactNode; close: () => void; run: () => void;
}) {
  return <Modal title={title} close={close}>
    {children}
    <button className={"secondary" + (danger ? " danger" : "")} onClick={() => { close(); run(); }}>{action}</button>
    <button className="secondary" onClick={close}>Batal</button>
  </Modal>;
}

const phones = "(max-width: 600px)";
function watchPhone(changed: () => void) {
  const query = matchMedia(phones);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}
export const usePhone = () => useSyncExternalStore(watchPhone, () => matchMedia(phones).matches, () => false);

/** A panel that starts folded on a phone, unless it holds something the owner has to read. */
export function Fold({ title, open = false, children }: { title: string; open?: boolean; children: ReactNode }) {
  return usePhone() ? <details className="panel source" open={open}><summary>{title}</summary><div className="stack">{children}</div></details>
    : <section className="panel stack"><h2>{title}</h2>{children}</section>;
}

export type Tab = { id: string; title: string; content: ReactNode };

/** One group of details at a time. Hidden tabs stay mounted, so a half-filled form survives a look at another tab. */
export function Tabs({ label, tabs, initial }: { label: string; tabs: Tab[]; initial?: string | null }) {
  const [chosen, choose] = useState(initial);
  const prefix = useId();
  const list = useRef<HTMLDivElement>(null);
  const active = tabs.find(tab => tab.id === chosen) ?? tabs[0];
  function move(event: KeyboardEvent) {
    const at = tabs.indexOf(active);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: -1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const index = (next + tabs.length) % tabs.length;
    choose(tabs[index].id);
    list.current?.querySelectorAll<HTMLElement>("[role=tab]")[index].focus();
  }
  return <>
    <div ref={list} role="tablist" aria-label={label} className="tabs" onKeyDown={move}>
      {tabs.map(tab => <button key={tab.id} type="button" role="tab" id={prefix + tab.id} aria-controls={prefix + tab.id + "-isi"}
        aria-selected={tab === active} tabIndex={tab === active ? 0 : -1} onClick={() => choose(tab.id)}>{tab.title}</button>)}
    </div>
    {tabs.map(tab => <div key={tab.id} role="tabpanel" id={prefix + tab.id + "-isi"} aria-labelledby={prefix + tab.id}
      hidden={tab !== active} className="stack">{tab.content}</div>)}
  </>;
}

export function Heading({ title, children, aside }: { title: string; children?: ReactNode; aside?: ReactNode }) {
  return <header className="heading between">
    <div><h1>{title}</h1>{children && <div className="subline row">{children}</div>}</div>
    {aside}
  </header>;
}

export function Fact({ title, children }: { title: ReactNode; children: ReactNode }) {
  return <div className="between fact"><span>{title}</span><strong>{children}</strong></div>;
}

/** `value` is where the field starts. Read it back with `amountIn`, or follow it with `onChange`. */
export function Currency({ title, name, value, onChange, min = 0, max = 100_000_000_000 }: {
  title: string; name: string; value: number | string; onChange?: (amount: number) => void; min?: number; max?: number;
}) {
  // The browser only checks limits on number fields, and those cannot show dots.
  function check(input: HTMLInputElement | null) {
    const amount = Number(input?.value.replaceAll(".", ""));
    input?.setCustomValidity(!input.value ? "" : amount < min ? "Paling sedikit " + money(min) + "." : amount > max ? "Paling banyak " + money(max) + "." : "");
  }
  return <label>{title}<span className="currency"><span>Rp</span>
    <input ref={check} required name={name} type="text" inputMode="numeric" autoComplete="off" defaultValue={groupAmount(String(value)).value} onChange={event => {
      const input = event.currentTarget;
      const next = groupAmount(input.value, input.selectionStart ?? undefined);
      input.value = next.value;
      input.setSelectionRange(next.caret, next.caret);
      check(input);
      onChange?.(Number(next.value.replaceAll(".", "")));
    }} />
  </span></label>;
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div className={"notice" + (error ? " error" : "")} role={error ? "alert" : "status"}><Icon name="info" /><div>{children}</div></div>;
}
