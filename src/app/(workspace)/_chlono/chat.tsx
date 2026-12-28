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

/** What stands next to the curl says what Chlono is doing. */
const poses = {
  idle: <path className="lift" d="M22 11l3-5m0 9 5-1" />,
  listen: <><path className="wave" d="M22 10q3 3 0 6" /><path className="wave" d="M26 7q6 6 0 12" /></>,
  think: [20, 25, 30].map(x => <circle key={x} className="hop" cx={x} cy="13" r="1.55" stroke="none" fill="currentColor" />),
  news: <path className="ring" d="M20 9l2-6m2 9 5-4m-4 8 5 1" />,
  done: <path className="tick" pathLength="1" d="M20 12l3 3 7-8" />,
};
export type Pose = keyof typeof poses;

/** Chlono's own logo. The key makes a pose that moves only once start again whenever it comes back. */
export function Face({ size = 28, pose = "idle" }: { size?: number; pose?: Pose }) {
  return <svg key={pose} className={"face " + pose} width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor"
    strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path className="curl" d="M15.8 4C8 3.4 2.5 9 2.5 16.6C2.5 23.7 8 29 15.3 29C20.7 29 24.6 26.2 26.6 22.5C22 26 12 25 11 19.4C10.2 15 16.2 14 14.1 9.8" />
    {poses[pose]}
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
