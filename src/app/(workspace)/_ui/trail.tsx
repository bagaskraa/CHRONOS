import type { ReactNode, Ref } from "react";
import { num } from "./format";
import { Loader } from "./loader";
import { Icon } from "./parts";
import type { Step } from "./trace";

const icons = { done: "check", failed: "info", waiting: "clock" } as const;

export function Point({ title, state, children }: { title: string; state: Step["state"] | "waiting"; children?: ReactNode }) {
  return <li className={"point " + state}>
    <span className="mark">{state === "running" ? <Loader size={19} /> : <Icon name={icons[state]} size={15} />}</span>
    <div><b>{title}</b>{children}</div>
  </li>;
}

/** The agent's work from left to right. `children` adds what the owner and the system did after it. */
export function Trail({ steps, children, ref }: { steps: Step[]; children?: ReactNode; ref?: Ref<HTMLOListElement> }) {
  return <ol className="trail" ref={ref}>
    {steps.map((step, i) => <Point key={i} title={step.title} state={step.state}>
      {step.note && <p>{step.note}</p>}
      {step.ms >= 1000 && <small>{num(Math.round(step.ms / 100) / 10)} detik</small>}
    </Point>)}
    {children}
  </ol>;
}

export function Plan({ steps }: { steps: string[] }) {
  return steps.length > 0 && <p className="plan"><b>Rencana</b> · {steps.join(" → ")}</p>;
}
