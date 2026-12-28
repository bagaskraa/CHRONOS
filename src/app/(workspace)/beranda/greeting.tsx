"use client";

import { startTransition, useId, useLayoutEffect, useRef, useState, ViewTransition, type ReactNode } from "react";
import { guideUpload, WELCOME } from "@/lib/agent/welcome";
import type { OwnerRules } from "@/lib/policy/echo";
import { Face } from "../_chlono/chat";
import { Icon, Primary } from "../_ui/parts";
import { useDesk } from "../_ui/workspace";
import { introOf, limits, moods, script, type Answers, type Mood } from "./intro";
import { Sketch } from "./sketch";
import "../auth.css";
import "./greeting.css";

const LAST = 5;

/** The control that gave an answer turns into the owner's message. */
function Answer({ from, children }: { from: string; children: ReactNode }) {
  return <ViewTransition name={"answer-" + from} share="answer" default="none">{children}</ViewTransition>;
}

/** The first conversation. The agent asks one thing at a time, and the owner's shop is drawn from the answers. `only` asks a single question again. */
export function Greeting({ done, only }: { done: () => void; only?: number }) {
  const { intro, profile, twin, meet } = useDesk();
  const [step, setStep] = useState(only ?? 0);
  const [answers, setAnswers] = useState<Answers>({ name: "", notes: [], ...intro, worry: profile.worry });
  const [rules, setRules] = useState<OwnerRules>(profile.rules ?? twin.defaultRules);
  const { from, said, reply, ask } = script(answers)[step];
  const title = useId();
  const context = title + "-balasan";
  const labelled = { "aria-labelledby": title, "aria-describedby": context };
  const change = (part: Partial<Answers>) => setAnswers(old => ({ ...old, ...part }));
  const target = useRef<HTMLElement>(null);
  const asked = useRef(0);
  const aim = (element: HTMLElement | null) => { target.current = element; };
  // On a phone the button is below the drawing. Go back up to see what the answer changed, then on to the question if it is out of sight.
  useLayoutEffect(() => {
    asked.current = performance.now();
    window.scrollTo({ top: 0, behavior: "instant" });
    if (step) target.current?.focus();
  }, [step]);

  function go(to: number, part: Partial<Answers> = {}) {
    startTransition(() => { change(part); setStep(to); });
  }
  function finish(confirmed?: OwnerRules, part: Partial<Answers> = {}) {
    const all = { ...answers, ...part };
    startTransition(() => {
      meet(introOf(all), { worry: all.worry ?? "tidak_tahu", ...(confirmed && { rules: confirmed }) });
      done();
    });
  }

  function one<K extends string>(options: { id: K; label: string }[], chosen: K | undefined, part: (id: K) => Partial<Answers>) {
    return <div className="chips" role="group" {...labelled}>
      {options.map(({ id, label }) => <Answer key={id} from={id}>
        <button type="button" className="secondary" aria-pressed={id === chosen} onClick={() => only ? finish(undefined, part(id)) : go(step + 1, part(id))}>{label}</button>
      </Answer>)}
    </div>;
  }
  function many<K extends string>(name: string, options: (readonly [K, string])[], isOn: (id: K) => boolean, toggle: (id: K) => void) {
    return <Answer from={name}><div className="chips" role="group" {...labelled}>
      {options.map(([id, label]) => <label key={id} className="secondary">
        <input type="checkbox" checked={isOn(id)} onChange={() => toggle(id)} />{label}
      </label>)}
    </div></Answer>;
  }

  const { name, notes, capacity } = answers;
  // One button per question. Without an answer it says so, instead of a second button to skip.
  const submit = only ? step !== 2 && "Simpan" : [null, name.trim() ? "Lanjut" : "Nanti saja", null, notes.length ? "Lanjut" : "Belum ada catatan", capacity ? "Lanjut" : "Belum tahu", "Buka beranda"][step];
  const typing = step === 1 || step === 4;

  return <ViewTransition name="first-card" share="card" default="none">
    <section className="entry panel greeting" aria-label="Perkenalan" onClickCapture={event => {
      // The second half of a double click would answer the next question, because that one is already under the pointer.
      if (event.detail > 1 && event.timeStamp - asked.current < 500) { event.preventDefault(); event.stopPropagation(); }
    }}>
      <div className="talk">
        <div className="between">
          <div className="row" key={step}><Face size={46} /><strong>Chlono</strong></div>
          {!only && <button className="textlink" onClick={() => finish()}>Lewati perkenalan</button>}
        </div>
        <form key={"tanya-" + step} className="say" onSubmit={event => {
          event.preventDefault();
          if (step === LAST) finish(rules);
          else if (only) finish();
          else go(step + 1);
        }}>
          {!only && said && <Answer from={from ?? "said"}><p className="said">{said}</p></Answer>}
          <p id={context}>{only ? "Isi bagian ini saja, lalu kamu kembali ke beranda." : reply}</p>
          <h1 id={title} tabIndex={-1} ref={typing ? undefined : aim}>{ask}</h1>
          {step === 0 && one(Object.entries(moods).map(([id, { label }]) => ({ id: id as Mood, label })), answers.mood, mood => ({ mood }))}
          {step === 1 && <Answer from="name"><input ref={aim} {...labelled} value={name} onChange={event => change({ name: event.target.value })}
            maxLength={60} placeholder="Misalnya Kedai Rina" autoComplete="organization" enterKeyHint="next" /></Answer>}
          {step === 2 && one(WELCOME.worries, answers.worry, worry => ({ worry }))}
          {step === 3 && many("notes", guideUpload(answers.worry ?? "tidak_tahu", []).files.map(file => [file.name, file.label] as const),
            id => notes.includes(id), id => change({ notes: notes.includes(id) ? notes.filter(note => note !== id) : [...notes, id] }))}
          {step === 4 && <Answer from="capacity"><label className="portions">
            <input ref={aim} {...labelled} type="number" inputMode="numeric" min={1} max={10_000} placeholder="40" enterKeyHint="next"
              value={capacity ?? ""} onChange={event => change({ capacity: event.target.valueAsNumber || undefined })} />porsi per jam
          </label></Answer>}
          {step === LAST && many("rules", [...limits], id => rules[id], id => setRules({ ...rules, [id]: !rules[id] }))}
          {submit && <Primary>{submit}</Primary>}
        </form>
        <div className="between">
          {only ? <button className="textlink" onClick={() => startTransition(done)}><Icon name="back" />Batal</button>
            : step > 0 ? <button className="textlink" onClick={() => go(step - 1)}><Icon name="back" />Kembali</button> : <small>Perkenalan singkat, {LAST} pertanyaan.</small>}
          {!only && step > 0 && <small>{step} dari {LAST}</small>}
        </div>
      </div>
      <Sketch step={only ? LAST : step} active={step} {...answers} rules={rules} />
    </section>
  </ViewTransition>;
}
