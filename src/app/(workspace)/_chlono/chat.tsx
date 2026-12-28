import Link from "next/link";
import type { ReactNode } from "react";
import type { RunView } from "@/lib/client/chronos";
import { FeatureIcon } from "../../_landing/graphics";
import { minus } from "../_ui/format";
import { Icon } from "../_ui/parts";
import { useDesk } from "../_ui/workspace";
import { answer } from "../ruang/report";
import { rooms, type Room } from "../ruang/session";
import type { News } from "./news";

/** Chlono is the cup from the icons with a face: one line, one colour. The steam rises while he works. */
export function Face({ size = 28, working = false }: { size?: number; working?: boolean }) {
  return <svg className={"face" + (working ? " working" : "")} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 9h14v4a7 6 0 0 1-14 0ZM18 10h1.5a2.7 2.7 0 0 1-2.6 4.6M6 22h10" />
    <path d="M8.6 12v.7m4.8-.7v.7M9.3 15.3q1.7 1.4 3.4 0" />
    <path className="steam" d="M8 3.5v2M11 2.5v3M14 3.5v2" />
  </svg>;
}

/** The four rooms. With `go` they switch the panel, and without it they lead to the page of the room. */
export function Rooms({ active, go, mark }: { active: Room; go?: (room: Room) => void; mark?: (room: Room) => ReactNode }) {
  return <div className="rooms" role="group" aria-label="Ruang kerja">
    {(Object.keys(rooms) as Room[]).map((room, i) => {
      const body = <><FeatureIcon index={i} /><span>{rooms[room].title}</span>{mark?.(room)}</>;
      const current = room === active || undefined;
      return go ? <button key={room} type="button" aria-current={current} onClick={() => go(room)}>{body}</button>
        : <Link key={room} href={"/ruang/" + room} aria-current={current && "page"}>{body}</Link>;
    })}
  </div>;
}

/** What was said so far. A run carries the last four exchanges, which is what the agent itself still knows. */
export function Thread({ run }: { run: RunView["run"] }) {
  const { followUp, goal } = run;
  return <>
    {followUp?.history.map((item, i) => <div className="stack tight" key={i}>
      <p className="owner-message">{item.question}</p><p className="agent-message">{minus(item.answer)}</p>
    </div>)}
    <p className="owner-message">{followUp?.question ?? goal}</p>
    <p className="agent-message" aria-live="polite">{minus(answer(run))}</p>
  </>;
}

/** What Chlono reports by himself, each with the way to settle it. `leave` closes the panel on the way out. */
export function NewsCards({ items, leave = () => {} }: { items: News[]; leave?: () => void }) {
  const { review, busy } = useDesk();
  return items.map(n => <div className="agent-message news" key={n.id}>
    <small>{n.label}</small><b>{n.title}</b>{n.text && <span>{n.text}</span>}
    {n.review ? <button type="button" className="textlink" disabled={busy} onClick={() => { leave(); void review(n.review!, n.href); }}>{n.action} <Icon name="arrow" size={15} /></button>
      : <Link className="textlink" href={n.href} onClick={leave}>{n.action} <Icon name="arrow" size={15} /></Link>}
  </div>);
}
