"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { startTransition, useLayoutEffect, useState, ViewTransition } from "react";
import { guideUpload, WELCOME } from "@/lib/agent/welcome";
import { chronos } from "@/lib/client/chronos";
import { Face } from "../_chlono/chat";
import { useChlono } from "../_chlono/chlono";
import type { News } from "../_chlono/news";
import { opening } from "../_chlono/talk";
import { business, money, period, time } from "../_ui/format";
import { Fact, Heading, Icon, Notice } from "../_ui/parts";
import { Preferences } from "../_ui/preferences";
import { useDesk } from "../_ui/workspace";
import { rooms, sessionStatus } from "../ruang/session";
import { resumeLink } from "./entry";
import { Greeting } from "./greeting";
import { firstRoom, firstTask, gaps, limits } from "./intro";
import { Sketch } from "./sketch";

const focus = (element: HTMLElement | null) => element?.focus({ preventScroll: true });

/** Home for an owner who met the agent but has no data yet. It shows no figures, because none of them would be theirs. */
function Start({ arrived, repeat }: { arrived: boolean; repeat: (only?: number) => void }) {
  const { account, twin, open, scenarios, profile, intro } = useDesk();
  const router = useRouter();
  const { worry = "tidak_tahu", rules = twin.defaultRules } = profile;
  const { name = "", notes = [], capacity } = intro ?? {};
  const guide = guideUpload(worry, notes);
  const next = firstTask(worry, notes);
  const room = firstRoom(worry);
  const example = scenarios.find(item => item.id === guide.exampleId);
  return <>
    <Heading title={name || "Kedaimu"} aside={<button className="secondary" onClick={() => repeat()}><Icon name="undo" />Ulangi perkenalan</button>}>
      <span>Belum ada data</span>
      {!account.loggedIn && <span>Mode demo</span>}
    </Heading>
    <ViewTransition name="first-card" share="card" default="none">
      <section className={"panel inspector first" + (arrived ? " arrived" : "")}>
        <div className="stack">
          {worry !== "tidak_tahu" && <span className="tag start">{WELCOME.worries.find(item => item.id === worry)!.label}</span>}
          <h2 tabIndex={-1} ref={arrived ? focus : undefined}>{next.title}</h2>
          <p>{next.text}</p>
          <div className="row home-actions">
            <Link className="primary" href={"/data?module=" + room + "&worry=" + worry}>
              Unggah data sendiri<span><Icon name="upload" /></span>
            </Link>
            <button className="secondary" onClick={() => {
              open(guide.exampleId, worry, profile.rules);
              router.push("/ruang/" + room + "?worry=" + worry);
            }}>Coba data contoh <Icon name="arrow" /></button>
          </div>
          {example && <small>Data contoh dari {business(example)}.</small>}
        </div>
        <Sketch open step={6} name={name} worry={worry} notes={notes} capacity={capacity} rules={rules}>
          <div className="spots">{gaps({ name, worry, notes, capacity }, profile.rules).map(({ step, text }) =>
            <button key={step} className={"spot spot-" + step} onClick={() => repeat(step)}><span>{text}<b>Isi sekarang</b></span></button>)}</div>
        </Sketch>
      </section>
    </ViewTransition>
    <div className="split">
      <section className="panel stack">
        <div className="between"><h2>Catatan yang dibutuhkan</h2><small>Kamu punya {guide.files.filter(file => file.required && file.done).length} dari 4 yang wajib</small></div>
        <div className="facts">{guide.files.map(file => <div key={file.name} className="between need">
          <div><h3>{file.label}{!file.required && " (opsional)"}</h3><small>{file.use}</small></div>
          {file.done ? <span className="tag good">Kamu punya</span>
            : <a className="textlink" href={chronos.templateUrl(file.name)} download aria-label={"Unduh templat " + file.label}>Unduh templat</a>}
        </div>)}</div>
      </section>
      <section className="panel stack">
        <div className="between"><h2>Batas yang saya jaga</h2><Preferences /></div>
        <div className="facts">
          {limits.map(([rule, title]) => <Fact key={rule} title={title}>{rules[rule] ? "Ya" : "Tidak"}</Fact>)}
          <Fact title="Maksimum per tindakan">{money(rules.maxSpendPerAction)}</Fact>
          <Fact title="Maksimum per bulan">{money(rules.maxSpendPerMonth)}</Fact>
          <Fact title="Kapasitas saat ramai">{capacity ? capacity + " porsi per jam" : "Belum diisi"}</Fact>
        </div>
      </section>
    </div>
  </>;
}

/** After a few tries the list would push everything else off the page. */
const SHOWN = 2;

function Reminders() {
  const { busy, review, canWrite } = useDesk();
  const { news, report, error, retry, ask } = useChlono();
  if (error) return <Notice error>{error} <button className="textlink" onClick={retry}>Coba lagi</button></Notice>;
  if (!report) return null;
  const proposals = news.filter(item => item.kind === "usulan");
  // A calm month is good news as well, so the page never opens empty.
  const calm = { id: "aman", kind: "laporan", room: "blackbox", label: "Kabar terbaru", title: report.headline, action: "Lihat ringkasan", href: "/twin" } as const;
  const listed: News[] = [...proposals.slice(0, SHOWN), ...news.filter(item => item.kind !== "usulan"), ...(report.status === "aman" ? [calm] : [])];
  return <section className="panel inspector stack tight reminders" aria-live="polite">
    {listed.map(item => <div key={item.id} className="between">
      <div><small>{item.label}</small><h3>{item.title}</h3>{item.text && <p>{item.text}</p>}</div>
      <div className="row">
        {canWrite && item.kind === "laporan" && <button className="secondary" onClick={() => ask(item.room, opening(item.room, report))}><Face size={20} />Tanya Chlono</button>}
        {item.review ? <button className="textlink" disabled={busy} onClick={() => void review(item.review!, item.href)}>{item.action} <Icon name="arrow" /></button>
          : <Link className="textlink" href={item.href}>{item.action} <Icon name="arrow" /></Link>}
      </div>
    </div>)}
    {proposals.length > SHOWN && <Link className="textlink start" href="/kontrol#persetujuan">{proposals.length - SHOWN} usulan lain menunggu <Icon name="arrow" /></Link>}
  </section>;
}

export function Home() {
  const { account, twin, canWrite, newcomer, intro, profile, sessions, now } = useDesk();
  const sample = "seed" in twin.dataCard;
  // Shows the greeting to an owner who is past it, so the team can look at it as well.
  const replay = useSearchParams().has("sambutan") && canWrite;
  const [only, ask] = useState<number>();
  const [stage, show] = useState<"greeting" | "arrived" | "start">();
  useLayoutEffect(() => {
    if (stage !== "arrived") return;
    window.scrollTo({ top: 0, behavior: "instant" });
    // Next hides a page instead of closing it, and would play the arrival again on every return.
    const timer = setTimeout(() => show("start"), 3000);
    return () => clearTimeout(timer);
  }, [stage]);
  if (newcomer || replay) {
    const met = stage ? stage !== "greeting" : !replay && !!(intro || profile.worry);
    return met ? <Start arrived={stage === "arrived"} repeat={step => startTransition(() => { ask(step); show("greeting"); })} />
      : <Greeting only={only} done={() => show("arrived")} />;
  }
  return <>
    <Heading title={business(twin.scenario)} aside={canWrite &&
      <Link className="secondary" href="/data"><Icon name="upload" />{sample ? "Unggah data sendiri" : "Kelola data"}</Link>}>
      <span>Selamat datang kembali</span>
      <span>{sample ? "Data contoh" : "Data unggahan"}</span>
      <span>{period(twin.current.period)}</span>
      {!account.loggedIn && <span>Mode demo</span>}
    </Heading>
    <Reminders />
    <section className="panel stack">
      <h2>Pekerjaan terakhir</h2>
      {!sessions.length ? <p>Belum ada pekerjaan.{canWrite && " Tanya Chlono untuk memulai, lalu hasilnya tersimpan di sini."}</p> : <div className="facts">
        {sessions.slice(0, 6).map(item => {
          const status = sessionStatus(item, twin.snapshotId, now);
          return <Link href={resumeLink(item)} key={item.sessionId} className="between recent-run">
            <div>
              <small>{rooms[item.module].title} · {time(item.at)}{item.snapshot !== twin.snapshotId && " · Data lama"}</small>
              <h3>{item.title}</h3>
            </div>
            <span className="row">{status && <span className="tag">{status}</span>}<Icon name="next" /></span>
          </Link>;
        })}
      </div>}
    </section>
  </>;
}
