"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useEffectEvent, useReducer, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { AuditView, Briefing } from "@/lib/agent/events";
import { chronos, type RunView } from "@/lib/client/chronos";
import { minus, shopName, time } from "../_ui/format";
import { Loader } from "../_ui/loader";
import { Icon } from "../_ui/parts";
import { Preferences } from "../_ui/preferences";
import { errorText, storageKey, useDesk, useReady } from "../_ui/workspace";
import { answer } from "../ruang/report";
import type { Room } from "../ruang/session";
import { Face, Rooms } from "./chat";
import { newsFor, newsOf, unreadOf, type Answer, type News } from "./news";
import { RoomTalk, type Extra } from "./room-talk";
import { nextPanel, openSession, requestFor, roomLink, turnIn, type Turn } from "./talk";
import "../ruang/room.css";
import "./chlono.css";

type Shared = {
  news: News[]; report?: Briefing; error: string; retry: () => void;
  /** Opens a room with a question that only has to be sent. */
  ask: (room: Room, question: string) => void;
  /** Runs whose report the owner has opened or does not want. */
  settled: string[]; settle: (runId: string) => void;
};
const Context = createContext<Shared | null>(null);
/** For the pages: what Chlono has to report, and a way to start talking. */
export function useChlono() {
  const shared = useContext(Context);
  if (!shared) throw new Error("Chlono is not mounted");
  return shared;
}

/** Lives in the layout. It stays while the owner moves between pages, so a talk and its run go on. */
export function Chlono({ children }: { children: ReactNode }) {
  return useReady() ? <Companion>{children}</Companion> : children;
}

/** Calculated without AI, so it costs nothing to ask again whenever the numbers change. */
function useNews(): Omit<Shared, "ask" | "settled" | "settle"> {
  const { id, twin, shop, monitor, canWrite, profile, waiting, reminders } = useDesk();
  const [loaded, setLoaded] = useState<{ report: Briefing; events: AuditView["events"] }>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.all([chronos.briefing(id, profile.worry), canWrite ? chronos.audit(id) : { events: [] }]).then(([report, { events }]) => {
      if (active) { setLoaded({ report, events }); setError(""); }
    }).catch(e => { if (active) setError(errorText(e)); });
    return () => { active = false; };
  }, [id, profile.worry, twin, canWrite, attempt]);
  // A report about the previous numbers says nothing about these.
  const report = loaded?.report.snapshotId === twin.snapshotId ? loaded.report : undefined;
  const news = loaded && report ? newsOf({
    report, events: loaded.events, tasks: shop.tasks, unmeasured: monitor.waiting.length, waiting: canWrite ? [...waiting, ...reminders] : [],
  }) : [];
  return { news, report, error, retry: () => setAttempt(attempt + 1) };
}

/** What the owner has seen lasts as long as this tab, like the approvals. */
function readSeen(key: string): string[] {
  try { return JSON.parse(sessionStorage.getItem(key) || "[]"); } catch { return []; }
}
function writeSeen(key: string, ids: string[]) {
  try { sessionStorage.setItem(key, JSON.stringify(ids)); } catch { /* Without storage a notice counts as new again after a reload. */ }
}

/** Phones have no room for a panel, and a touch screen would cover it with the keyboard. */
const onPhone = () => matchMedia("(max-width: 600px)").matches;
const hasPointer = () => matchMedia("(hover: hover)").matches;

/** Below the wide layout the face lies on top of the page. It makes way while the owner reads on and returns on the way up. */
function useAway() {
  const [away, setAway] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const follow = () => {
      const at = window.scrollY;
      if (Math.abs(at - last) < 12) return;
      setAway(at > last && at > 80);
      last = at;
    };
    window.addEventListener("scroll", follow, { passive: true });
    return () => window.removeEventListener("scroll", follow);
  }, []);
  return away;
}

type Talk = { draft?: string; /** null = a new talk */ session?: string | null };

function Companion({ children }: { children: ReactNode }) {
  const { id, account, twin, sessions, record, newcomer, chatting, stream, profile } = useDesk();
  const shared = useNews();
  const { news, report } = shared;
  const path = usePathname();
  const replay = useSearchParams().has("sambutan");
  const router = useRouter();
  const scrolled = useAway();
  const [panel, move] = useReducer(nextPanel, "closed");
  const [room, enter] = useState<Room>("blackbox");
  const [talks, setTalks] = useState<Partial<Record<Room, Talk>>>({});
  const [turn, setTurn] = useState<Turn>();
  /** The newest first. */
  const [answers, setAnswers] = useState<Answer[]>([]);
  const key = storageKey("kabar-" + id, account);
  const [seen, setSeen] = useState(() => readSeen(key));
  const [views, setViews] = useState<Record<string, RunView>>({});
  const [settled, setSettled] = useState<string[]>([]);
  const [readError, setReadError] = useState("");
  const face = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The first conversation already has him on the page, and a room page is this panel in full size.
  const away = path === "/masuk" || path === "/daftar" || path.startsWith("/ruang/") || (path === "/beranda" && (newcomer || replay));
  const shown = panel === "closed" || away ? null : room;
  const change = (at: Room, part: Talk) => setTalks(old => ({ ...old, [at]: { ...old[at], ...part } }));
  const talk = talks[room] ?? {};
  const session = openSession(sessions, room, twin.snapshotId, talk.session);
  const runId = session?.id;
  // A saved run never changes, so each one is read once.
  const view = runId ? record?.run.id === runId ? record : views[runId] : undefined;
  const unread = unreadOf(news, answers, seen).filter(item => item.room !== shown);
  const working = chatting ? turn?.room : undefined;
  const pending = turnIn(turn, room, talk.session, twin.snapshotId);

  function read(at: Room) {
    setAnswers(old => old.filter(item => item.room !== at));
    const next = [...new Set([...seen, ...news.filter(n => n.room === at).map(n => n.id)])];
    setSeen(next);
    writeSeen(key, next);
  }
  const leave = useEffectEvent(read);
  useEffect(() => { if (shown) return () => leave(shown); }, [shown]);

  useEffect(() => {
    if (!shown || !runId || view) return;
    let active = true;
    chronos.read(runId).then(data => { if (active) { setViews(old => ({ ...old, [runId]: data })); setReadError(""); } })
      .catch(e => { if (active) setReadError(errorText(e)); });
    return () => { active = false; };
  }, [shown, runId, view]);

  function close() {
    // On a small screen the open panel hides the face, so the focus has to wait until it is back.
    if (box.current?.contains(document.activeElement)) requestAnimationFrame(() => face.current?.focus());
    move("close");
  }
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape" && !event.defaultPrevented && !(event.target as Element).closest("dialog")) close();
  });
  useEffect(() => {
    if (!shown) return;
    const listen = (event: KeyboardEvent) => escape(event);
    document.addEventListener("keydown", listen);
    return () => document.removeEventListener("keydown", listen);
  }, [shown]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function open(at: Room, by: "enter" | "press" | "use") {
    enter(at);
    move(by);
    if (by !== "enter" && hasPointer()) requestAnimationFrame(() => field.current?.focus());
  }
  /** Waits a moment, so a pointer that only passes by opens nothing and one that slips off closes nothing. */
  function hover({ pointerType }: PointerEvent, inside: boolean) {
    if (pointerType !== "mouse") return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => inside && panel === "closed" ? open(unread[0]?.room ?? room, "enter") : move(inside ? "enter" : "leave"), inside ? 150 : 350);
  }
  function press() {
    clearTimeout(timer.current);
    const at = panel === "closed" ? unread[0]?.room ?? room : room;
    if (!onPhone()) { open(at, "press"); return; }
    read(at);
    router.push(roomLink(at, openSession(sessions, at, twin.snapshotId, talks[at]?.session)?.id));
  }
  function ask(at: Room, question: string) {
    if (onPhone()) { router.push(roomLink(at)); return; }
    change(at, { draft: question });
    open(at, "use");
  }

  const settle = (run: string) => setSettled(old => [...old, run]);
  function openReport() {
    if (!runId) return;
    settle(runId);
    change(room, { draft: "" });
    close();
    router.push(roomLink(room, runId) + "#hasil");
  }

  function restart() {
    if (!chatting) setTurn(undefined);
    change(room, { session: null, draft: "" });
  }

  async function send(goal: string, extra: Extra) {
    const at = room;
    const run = view?.run;
    const sent: Turn = { room: at, question: goal, talk: talk.session, snapshot: twin.snapshotId };
    setTurn(sent);
    change(at, { draft: "" });
    const done = await stream((emit, signal) => run ? chronos.ask(run.id, goal, emit, signal)
      : chronos.start(requestFor(at, { scenarioId: id, goal, rules: profile.rules ?? twin.defaultRules, ...extra }), emit, signal), run ? "ask" : "start", "chat");
    if (!done) { change(at, { draft: goal }); return; }
    const text = minus(answer(done));
    setTurn(done.saved ? undefined : { ...sent, lost: text });
    // The new talk is the newest one now, and it makes way by itself once the data changes.
    if (!run && done.saved) change(at, { session: undefined });
    setAnswers(old => [{ room: at, runId: done.runId, text }, ...old.filter(item => item.room !== at)]);
  }

  const own = sessions.filter(s => s.module === room).slice(0, 5);
  const tip = panel === "closed" ? answers[0] : undefined;
  const pose = working ? "think" : shown && talk.draft ? "listen" : answers.length ? "done" : unread.length ? "news" : "idle";
  return <Context value={{ ...shared, ask, settled, settle }}>
    {!away && <div className={"chlono" + (scrolled && !shown && !tip ? " aside" : "")}>
      <div onPointerEnter={event => hover(event, true)} onPointerLeave={event => hover(event, false)}>
        <button ref={face} type="button" className="chlono-face" aria-expanded={!!shown} aria-controls="chlono" onClick={press}
          aria-label={"Chlono" + (working ? ", sedang bekerja" : unread.length ? ", " + unread.length + " kabar baru" : "")}>
          <span><Face pose={pose} /></span><b>Chlono</b>
          {!working && unread.length > 0 && <span className="count">{unread.length}</span>}
        </button>
        {shown && <section ref={box} id="chlono" className="chlono-panel" aria-label="Chlono" onPointerDown={() => move("use")} onFocus={() => move("use")}>
          <header className="between">
            <Face size={30} pose={pose} />
            <div><b>Halo, saya Chlono</b><small>{shopName(twin)}</small></div>
            <div className="row">
              {working !== room && <Link className="icon" href={roomLink(room, runId)} aria-label="Buka layar penuh" title="Buka layar penuh" onClick={close}><Icon name="launch" /></Link>}
              <button type="button" className="icon" aria-label="Tutup" onClick={close}><Icon name="close" /></button>
            </div>
          </header>
          <aside>
            <small>Ruang kerja</small>
            <Rooms active={room} go={enter} mark={at => working === at ? <Loader /> : unread.some(item => item.room === at) && <i className="dot" role="img" aria-label="Ada kabar baru" />} />
            {own.length > 0 && <div className="past">
              <button type="button" className="textlink" onClick={restart}>Percakapan baru</button>
              <small>Riwayat</small>
              {own.map(s => <button type="button" key={s.sessionId} title={s.title + " · " + time(s.at)} aria-current={s.sessionId === session?.sessionId || undefined}
                onClick={() => change(room, { session: s.sessionId })}>{s.title}</button>)}
            </div>}
            <Preferences />
          </aside>
          <RoomTalk key={room} room={room} run={view?.run} loading={!!runId && !view} error={readError}
            old={!!session && (session.snapshot !== twin.snapshotId || session.status === "superseded")}
            turn={pending} elsewhere={pending ? undefined : working}
            news={newsFor(news, room, runId)} report={report} refused={!!runId && settled.includes(runId)}
            draft={talk.draft ?? ""} field={field}
            on={{ type: draft => change(room, { draft }), send, openReport, refuse: () => { if (runId) settle(runId); }, restart, enter, leave: close }} />
        </section>}
      </div>
      <div role="status">{tip && <div className="chlono-tip" key={tip.text}>
        <p><b>Sudah selesai.</b> {tip.text}</p>
        <div className="between">
          <button type="button" className="textlink" onClick={() => open(tip.room, "use")}>Buka percakapan</button>
          <button type="button" className="icon" aria-label="Tutup kabar" onClick={() => setAnswers(answers.slice(1))}><Icon name="close" /></button>
        </div>
      </div>}</div>
    </div>}
    {children}
  </Context>;
}
