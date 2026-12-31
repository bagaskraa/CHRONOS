import Link from "next/link";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Briefing } from "@/lib/agent/events";
import type { RunView } from "@/lib/client/chronos";
import { human, time } from "../_ui/format";
import { JudgeCode } from "../_ui/judge";
import { Loader, Loading } from "../_ui/loader";
import { Icon, Notice } from "../_ui/parts";
import { currentWork, liveCalls, toSteps } from "../_ui/trace";
import { useDesk } from "../_ui/workspace";
import { availableSources, hasReport, ingredientToCompare, rooms, type Room } from "../ruang/session";
import { NewsCards, suggestion, TakeSuggestion, Thread } from "./chat";
import type { News } from "./news";
import { opening, REPORT_REPLY, roomLink } from "./talk";

export type Extra = { ingredient?: string; sourceId?: string };

/** One room in the panel: what was said, what Chlono has to report about it, and the field for the next message. */
export function RoomTalk({ room, run, loading, error, old, turn, elsewhere, news, report, refused, draft, field, on }: {
  room: Room; run?: RunView["run"]; loading: boolean; error: string;
  /** The numbers or the proposal behind this talk are no longer current, so the server would refuse a reply. */
  old: boolean;
  /** The message on its way, or the one that failed. `lost` = its answer came, but the server could not save it. */
  turn?: { question: string; lost?: string };
  /** The other room Chlono is still working in. */
  elsewhere?: Room;
  /** The owner already answered the offer of the report. */
  refused: boolean;
  news: News[]; report?: Briefing; draft: string; field: RefObject<HTMLTextAreaElement | null>;
  on: { type: (text: string) => void; send: (goal: string, extra: Extra) => void; openReport: () => void; refuse: () => void; restart: () => void; enter: (room: Room) => void; leave: () => void };
}) {
  const { twin, sessions, busy, chatting, chatError, events, stop, review, canWrite, quota, judging } = useDesk();
  const { ingredients } = twin.current;
  const sources = availableSources(sessions, twin.snapshotId);
  const [ingredient, compare] = useState(() => ingredientToCompare(ingredients, twin.previous?.ingredients));
  const [picked, pick] = useState("");
  const sourceId = picked || (sources[0] && (sources[0].proposalId ?? sources[0].id));
  const log = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [run, turn, events, loading, news.length]);

  const working = chatting && !!turn;
  const fresh = !run && !loading;
  const limited = (run?.mode ?? quota.mode) === "terbatas";
  const hint = elsewhere ? "Saya masih bekerja di " + rooms[elsewhere].title + "."
    : draft.length === 300 ? "Pesan paling banyak 300 karakter."
    : limited ? run ? "Mode terbatas hanya merangkum data. Pertanyaan bebas memerlukan mode AI." : "Mode terbatas · Perhitungan berbasis aturan"
    : run ? "Mode AI · Persetujuan tetap lewat tombol." : "Mode AI · " + (judging ? "Memakai jatah juri" : "Sisa " + quota.remaining + " percobaan hari ini");

  const reported = !!run && hasReport(run.result);
  const offered = reported && !old && canWrite && !turn && !refused;
  const suggested = offered && !draft;
  const take = () => { on.type(REPORT_REPLY); field.current?.focus(); };
  const hints = suggested ? suggestion(() => on.type(REPORT_REPLY), on.refuse) : undefined;

  function foot() {
    if (!canWrite) return <p className="foot">Akses baca. Pemilik dapat mengirim pesan.</p>;
    if (old) return <div className="foot"><small>Ini hasil terdahulu. Mulai percakapan baru untuk data terkini.</small>
      <button type="button" className="secondary" onClick={on.restart}>Percakapan baru</button></div>;
    if (fresh && room === "domino" && !sources.length) return <div className="foot"><small>Uji risiko memakai hasil simulasi. Buat simulasi dulu, ya.</small>
      <button type="button" className="secondary" onClick={() => on.enter("chronos")}>Buka Simulasi strategi</button></div>;
    if (fresh && room === "doppelganger" && !ingredient) return <div className="foot"><small>Belum ada bahan yang dapat dibandingkan.</small>
      <Link className="secondary" href="/data?module=doppelganger" onClick={on.leave}>Lengkapi data</Link></div>;
    const example = opening(room, report);
    return <form className="foot" onSubmit={event => {
      event.preventDefault();
      if (reported && draft.trim() === REPORT_REPLY) on.openReport();
      else if (!busy && !loading && draft.trim()) on.send(draft.trim(), { ingredient, sourceId });
    }}>
      {fresh && !draft && !turn && <button type="button" className="chip" onClick={() => { on.type(example); field.current?.focus(); }}>{example}</button>}
      {fresh && room === "doppelganger" && <label>Bahan<select value={ingredient} onChange={event => compare(event.target.value)}>
        {ingredients.map(item => <option key={item.ingredient} value={item.ingredient}>{human(item.ingredient)}</option>)}</select></label>}
      {fresh && room === "domino" && <label>Simulasi<select value={sourceId} onChange={event => pick(event.target.value)}>
        {sources.map(s => <option key={s.sessionId} value={s.proposalId ?? s.id}>{s.title} · {time(s.at)}</option>)}</select></label>}
      <div className="say-box">
        <textarea ref={field} rows={1} aria-label="Pesan untuk Chlono" placeholder={run ? "Tulis pesan lanjutan…" : "Tulis pesan…"} maxLength={300} enterKeyHint="send"
          value={draft} readOnly={working} onChange={event => on.type(event.target.value)} {...hints} onKeyDown={event => {
            hints?.onKeyDown(event);
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.currentTarget.form!.requestSubmit();
          }} />
        {suggested && <TakeSuggestion take={take} />}
        {working ? <button type="button" aria-label="Hentikan" onClick={stop}><Icon name="stop" /></button>
          : <button type="submit" aria-label="Kirim" disabled={busy || loading || !draft.trim()}><Icon name="arrow" /></button>}
      </div>
      <div className="between"><small>{hint}</small><JudgeCode /></div>
    </form>;
  }

  return <div className="talk-room room-chat">
    <div className="log" ref={log}>
      {fresh && <><p className="agent-message">Perlu apa kali ini?</p><p className="agent-message">{rooms[room].question}</p></>}
      {loading && (error ? <Notice error>{error}</Notice> : <Loading>Membuka percakapan…</Loading>)}
      {run && <Thread run={run} />}
      {offered && <p className="agent-message">Mau lihat laporan hasil analisisnya?</p>}
      {run && !turn && <div className="row">
        {run.result.status === "usulan_siap" && <button type="button" className="secondary" disabled={busy} onClick={() => { on.leave(); void review(run.id, "/keputusan"); }}>Tinjau usulan</button>}
        <Link className="textlink" href={roomLink(room, run.id)} onClick={on.leave}>Lihat bukti <Icon name="arrow" size={15} /></Link>
      </div>}
      <NewsCards items={news} leave={on.leave} />
      {turn && <p className="owner-message">{turn.question}</p>}
      {working && <div className="agent-message work" role="status">
        <b><Loader size={20} />{currentWork(events)}</b>
        {toSteps(liveCalls(events)).filter(step => step.state === "done").map((step, i) => <span key={i}><Icon name="check" size={14} />{step.title}</span>)}
      </div>}
      {turn?.lost && <><p className="agent-message">{turn.lost}</p><Notice>Jawaban ini tidak tersimpan, jadi belum bisa dilanjutkan. Kirim lagi pesanmu.</Notice></>}
      {!working && turn && chatError && <Notice error>{chatError}</Notice>}
    </div>
    {foot()}
  </div>;
}
