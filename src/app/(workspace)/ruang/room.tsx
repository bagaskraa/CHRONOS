"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { chronos, type Goal, type RunView } from "@/lib/client/chronos";
import { WELCOME } from "@/lib/agent/welcome";
import { amountIn, business, human, ingredientPriceMissing, money, period, time } from "../_ui/format";
import { JudgeCode } from "../_ui/judge";
import { Loading } from "../_ui/loader";
import { Currency, Fact, Heading, Icon, Notice, Primary } from "../_ui/parts";
import { Preferences } from "../_ui/preferences";
import { errorText, useDesk } from "../_ui/workspace";
import { assumptionFields, availableSources, belongsTo, changesFrom, hasReport, ingredientToCompare, originalEvidence, rooms, type Room } from "./session";
import { Face, NewsCards, Rooms, suggestion, TakeSuggestion, Thread } from "../_chlono/chat";
import { useChlono } from "../_chlono/chlono";
import { newsFor } from "../_chlono/news";
import { REPORT_REPLY } from "../_chlono/talk";
import { answer, Report } from "./report";

export type RoomResult = RunView & { evidence?: RunView["run"]["steps"] };
type Props = { room:Room; runId:string; sourceId:string; worry:string };
const link = (room:Room, id:string) => "/ruang/"+room+"?run="+encodeURIComponent(id);

export function RoomView(props: Props) {
  const { twin, id, sessions } = useDesk();
  const { room, runId, sourceId } = props;
  const [loaded, setLoaded] = useState<RoomResult>();
  const [error, setError] = useState("");
  const [draft, resetDraft] = useState(0);
  const [attempt, retry] = useState(0);
  const lookup = runId || sourceId;
  const history = sessions.filter(s => s.module === room);
  useEffect(() => {
    if (!lookup) return;
    let active = true;
    chronos.read(lookup).then(async data => {
      if (!active) return;
      const r = data.run;
      if (runId ? !belongsTo(r,id,room,runId) : r.scenarioId !== id || !r.module ||
          (r.dataSnapshotId ?? r.snapshotId) !== twin.snapshotId || data.status === "superseded" ||
          !(room === "domino" ? r.module === "chronos" && r.result.tested.length :
            room === "chronos" ? ["blackbox","doppelganger"].includes(r.module) :
            room === "doppelganger" && r.module === "blackbox")) {
        setError("Sumber ini tidak sesuai dengan ruang atau versi data saat ini. Mulai percakapan baru.");
        return;
      }
      if (r.followUp && r.sessionId && r.sessionId !== r.id && (r.module === "blackbox" || r.module === "doppelganger")) {
        const first = await chronos.read(r.sessionId).catch(() => null);
        if (!active) return;
        if (first) {
          const evidence = originalEvidence(r,first.run);
          setLoaded({...data, evidence});
          return;
        }
      }
      setLoaded(data);
    }).catch(e => { if(active) setError(errorText(e)); });
    return () => { active = false; };
  },[attempt, lookup, runId, room, id, twin.snapshotId, sessions]);

  const past = history.length > 0 && <section className="panel stack room-past">
    <h2>Riwayat percakapan</h2>
    {history.map(s => <Link key={s.id} className="between fact" aria-current={runId === s.id ? "page" : undefined} href={link(room,s.id)}>
      <b>{s.title}</b><small className="row">{time(s.at)} <Icon name="next"/></small>
    </Link>)}
  </section>;

  return <>
    <Heading title={rooms[room].title} aside={<div className="row">
      <Preferences/>
      <Link className="secondary" href={"/ruang/"+room} onClick={() => resetDraft(draft+1)}><Icon name="choices"/>Percakapan baru</Link>
    </div>}>
      <Link className="textlink" href="/beranda"><Icon name="back"/>Beranda</Link>
      <span>{business(twin.scenario)}</span><span>{"seed" in twin.dataCard ? "Data contoh" : "Data unggahan"}</span>
    </Heading>
    <Rooms active={room} />
    {error ? <Notice error>{error} <button className="textlink" onClick={() => { setError(""); retry(attempt+1); }}>Coba lagi</button></Notice>
      : lookup && !loaded ? <Loading>Membuka hasil…</Loading>
      : <Workspace key={draft} {...props} active={runId ? loaded : undefined} source={runId ? undefined : loaded} past={past}/>}
    {(error || (lookup && !loaded)) && past}
  </>;
}

function Workspace({ room, active, source, worry, past }: Props & { active?:RoomResult; source?:RoomResult; past:ReactNode }) {
  const { profile, id, twin, busy, canWrite, sessions, stream, quota } = useDesk();
  const { news, settled, settle } = useChlono();
  const { current } = twin;
  const run = active?.run;
  const parent = source?.run;
  const config = rooms[room];
  const isCurrent = !run || ((run.dataSnapshotId ?? run.snapshotId) === twin.snapshotId && active?.status !== "superseded");
  const problem = WELCOME.worries.find(w => w.id === worry)?.label;
  const [message, setMessage] = useState(!run && room === "blackbox" && problem ? worry === "tidak_tahu" ? config.example : problem : "");
  const finding = (source?.evidence?.length ? source.evidence : parent?.steps)?.find(step => step.tool === "investigate_margin" && step.ok)?.output as
    { penyebab?: {bahan?:string}[] } | undefined;
  const suggested = finding?.penyebab?.find(c => current.ingredients.some(item => item.ingredient === c.bahan))?.bahan;
  const [ingredient, select] = useState(suggested ?? ingredientToCompare(current.ingredients, twin.previous?.ingredients));
  const fields = parent && room === "domino" ? assumptionFields(parent.assumptions) : [];
  const sources = availableSources(sessions,twin.snapshotId);
  const needsSource = !run && room === "domino" && !parent;
  const needsIngredient = !run && room === "doppelganger" && !ingredient;
  const mode = run?.mode ?? quota.mode;

  const reported = !!run && hasReport(run.result);
  const offered = reported && isCurrent && canWrite && !settled.includes(run.id);
  const hints = offered && !message ? suggestion(() => setMessage(REPORT_REPLY), () => settle(run.id)) : undefined;
  const field = useRef<HTMLTextAreaElement>(null);
  const results = useRef<HTMLElement>(null);
  const take = () => { setMessage(REPORT_REPLY); field.current?.focus(); };
  const items = newsFor(news, room, run?.id);
  const log = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (run) log.current?.scrollTo({ top:log.current.scrollHeight }); }, [run, items.length]);
  /** Moves the focus along, because beside the talk the report is already in sight. */
  function showReport() {
    results.current?.scrollIntoView();
    results.current?.focus({ preventScroll:true });
  }
  // The panel links here, but the report was not on the page yet when the browser looked for it.
  useEffect(() => { if (location.hash === "#hasil") showReport(); }, []);

  function send(form:FormData) {
    const destination = (next:string) => link(room,next);
    const goal = message.trim();
    if (!goal) return;
    if (reported && goal === REPORT_REPLY) {
      settle(run.id);
      setMessage("");
      showReport();
      return;
    }
    if (run) {
      void stream((emit,signal) => chronos.ask(run.id,goal,emit,signal),"ask",destination);
      return;
    }
    const changes = changesFrom(fields, form);
    const target = amountIn(form, "target");
    const request:Goal = {
      scenarioId:id, module:room, goal, rules:profile.rules ?? twin.defaultRules,
      ...(room === "doppelganger" && {ingredient}),
      ...(parent && { sourceId:parent.id }),
      ...(target > 0 && {targetProfit:target}),
      ...(changes.length && {changes}),
    };
    void stream((emit,signal) => chronos.start(request,emit,signal),"start",destination);
  }

  return <div className="room-grid">
    <div className="stack spaced">
      <section id="pesan" className={"panel stack room-chat" + (run ? " talking" : "")}>
        <div className="between"><h2 className="row"><Face size={26}/>Chlono</h2>
          <small>{mode === "ai" ? "Mode AI" : "Mode terbatas · Berbasis aturan"}</small></div>
        <div className="stack log" ref={log}>
        {run ? <>
          <Thread run={run} />
          {offered && <p className="agent-message">Mau lihat laporan hasil analisisnya?</p>}
          <a className="textlink shortcut" href="#hasil">Ke laporan <Icon name="down"/></a>
        </> : <h3 className="room-question">{config.question}</h3>}
        <NewsCards items={items} />
        {parent && <div className="breakdown stack tight">
          <small>Dari {rooms[parent.module!].title} · {time(parent.createdAt)}</small>
          <b>{parent.goal}</b>
          {parent.ingredient && <p>{human(parent.ingredient)} · {parent.result.offers.map(o => o.name).join(", ")}</p>}
          {parent.module === "blackbox" && <p>{answer(parent)}</p>}
          {parent.result.tested.map(b => <Fact key={b.id} title={b.name}>{money(b.profit.base)}</Fact>)}
          <small>Hanya hasil terkait yang digunakan. Percakapan sebelumnya tetap terpisah.</small>
        </div>}
        </div>
        {!isCurrent ? <Notice>Ini hasil terdahulu. Mulai percakapan baru untuk data terkini.</Notice> :
          !canWrite ? <Notice>Akses baca. Pemilik dapat mengirim permintaan.</Notice> :
          needsSource ? <>
            <p>Pilih simulasi untuk menguji kenaikan biaya, perubahan permintaan, atau pemasok yang mundur.</p>
            {sources.map(s => <Link key={s.id} className="secondary goto" href={"/ruang/domino?source="+encodeURIComponent(s.proposalId ?? s.id)}>{s.title} · {time(s.at)} <Icon name="next"/></Link>)}
            <Link className="textlink" href="/ruang/chronos">Buat simulasi dulu <Icon name="arrow"/></Link>
          </> : needsIngredient ? <Notice>Belum ada bahan yang dapat dibandingkan. <Link className="textlink" href="/data?module=doppelganger">Lengkapi data</Link></Notice> :
          <form className="stack" onSubmit={event => {event.preventDefault(); send(new FormData(event.currentTarget));}}>
            {!run && room === "doppelganger" && <label>Bahan
              <select value={ingredient} onChange={event => select(event.target.value)}>
                {current.ingredients.map(b => <option value={b.ingredient} key={b.ingredient}>{human(b.ingredient)}</option>)}
              </select>
            </label>}
            {!run && room === "chronos" && <Currency name="target" min={1} title="Target laba per bulan" value={twin.scenario.targetProfit ?? ""}/>}
            {fields.length > 0 && <details>
              <summary>Sesuaikan asumsi bulanan</summary>
              <div className="stack tight">{fields.map(([key,title,value]) => <Currency key={key} name={key} title={title} value={value}/>)}</div>
            </details>}
            <div className="with-suggestion"><label>{run ? "Pesan lanjutan" : "Permintaanmu"}
              <textarea ref={field} rows={run ? 2 : 3} required maxLength={300} placeholder={run ? "Tanyakan hasil atau minta penjelasan…" : config.example}
                value={message} onChange={event => setMessage(event.target.value)}
                onKeyDown={event => {
                  // Enter starts a new line here, but the suggestion is already a whole message.
                  if (event.key !== "Enter" || event.shiftKey || !reported || message !== REPORT_REPLY) return;
                  event.preventDefault();
                  event.currentTarget.form!.requestSubmit();
                }} {...hints}/>
            </label>{hints && <TakeSuggestion take={take}/>}</div>
            {!run && <button type="button" className="textlink start" onClick={() => setMessage(config.example)}>Gunakan contoh</button>}
            <Primary busy={busy} disabled={!message.trim()}>{run ? "Kirim pesan" : config.submit}</Primary>
            {run && mode === "terbatas" && <small>Mode terbatas hanya merangkum data. Pertanyaan bebas memerlukan mode AI.</small>}
            {room === "chronos" && <small>Pesan tidak memberi persetujuan. Tinjau tindakan di Ruang Keputusan.</small>}
            <JudgeCode />
          </form>}
      </section>
      {past}
    </div>
    <aside className="stack spaced" id="hasil" ref={results} tabIndex={-1} aria-label="Hasil dan laporan">
      {active ? <Report data={active} room={room} current={isCurrent}/> : <section className="panel stack">
        <div className="between"><h2>Data yang digunakan</h2><small>{period(current.period)}</small></div>
        <div className="facts">
          {room === "doppelganger" ? current.ingredients.filter(b => b.ingredient === ingredient).map(b =>
            <Fact key={ingredient} title={"Biaya "+human(ingredient)}>{money(ingredientPriceMissing(current,ingredient) ? null : b.cost)}</Fact>) :
            <><Fact title="Omzet">{money(current.revenue)}</Fact>
            <Fact title={current.dataGaps.length ? "Batas atas laba" : "Laba"}>{money(current.profit)}</Fact>
            <Fact title="Biaya bahan">{money(current.ingredientCost)}</Fact></>}
        </div>
        {current.dataGaps.map(gap => <Notice key={gap.code}>{gap.message}</Notice>)}
        {room === "doppelganger" && <small>Bandingkan biaya bulanan dan minimum pembelian. Mutu bahan tetap perlu diuji.</small>}
        {room === "domino" && <small>Perubahan di sini hanya untuk pengujian. Usulan sebelumnya tetap berlaku.</small>}
        {mode === "terbatas" && <small>Analisis menggunakan aturan dan katalog lokal. Pencarian web tidak tersedia.</small>}
        <div className="row"><Link className="textlink" href="/twin">Buka ringkasan</Link>
          {canWrite && <Link className="secondary" href={"/data?module="+room}>Kelola data</Link>}</div>
      </section>}
      {run && <a className="textlink shortcut" href="#pesan">Kembali ke percakapan</a>}
    </aside>
  </div>;
}
