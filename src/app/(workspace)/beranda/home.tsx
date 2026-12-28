"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { startTransition, useEffect, useLayoutEffect, useState, ViewTransition } from "react";
import type { AuditView, Briefing } from "@/lib/agent/events";
import { guideUpload, WELCOME } from "@/lib/agent/welcome";
import { chronos } from "@/lib/client/chronos";
import { business, label, money, period, time } from "../_ui/format";
import { Fact, Heading, Icon, Modal, Notice } from "../_ui/parts";
import { Preferences } from "../_ui/preferences";
import { errorText, useDesk } from "../_ui/workspace";
import { rooms, sessionStatus, type Room } from "../ruang/session";
import { pendingReviews, resumeLink } from "./entry";
import { Greeting } from "./greeting";
import { firstRoom, firstTask, gaps, limits } from "./intro";
import { Sketch } from "./sketch";

const jobs = [
  ["blackbox", "summary", "Telusuri perubahan penjualan, biaya, dan laba."],
  ["doppelganger", "shop", "Bandingkan harga bahan, ongkir, dan minimum pembelian."],
  ["chronos", "choices", "Hitung dampak promo atau pergantian pemasok."],
  ["domino", "control", "Lihat hasil strategi jika harga atau permintaan berubah."],
] as const;

function Jobs({ choose, first }: { choose?: (room: Room) => void; first?: Room }) {
  return <section className="stack home-jobs">
    <h2>Pilih ruang kerja</h2>
    <div className="job-list">
      {jobs.toSorted(([a], [b]) => Number(b === first) - Number(a === first)).map(([room, icon, detail]) => {
        const body = <>
          <span className="between"><Icon name={icon} size={28} /><Icon name="launch" /></span>
          <strong>{rooms[room].title}{room === first && <span className="tag">Disarankan</span>}</strong>
          <span>{detail}</span>
        </>;
        return choose
          ? <button key={room} className="job" onClick={() => choose(room)}>{body}</button>
          : <Link key={room} className="job" href={"/ruang/" + room}>{body}</Link>;
      })}
    </div>
  </section>;
}

const focus = (element: HTMLElement | null) => element?.focus({ preventScroll: true });

/** Home for an owner who met the agent but has no data yet. It shows no figures, because none of them would be theirs. */
function Start({ arrived, repeat }: { arrived: boolean; repeat: (only?: number) => void }) {
  const { account, twin, open, scenarios, profile, intro } = useDesk();
  const [choice, choose] = useState<Room>();
  const router = useRouter();
  const { worry = "tidak_tahu", rules = twin.defaultRules } = profile;
  const { name = "", notes = [], capacity } = intro ?? {};
  const guide = guideUpload(worry, notes);
  const next = firstTask(worry, notes);
  const suggested = firstRoom(worry);
  const room = choice ?? suggested;
  const example = scenarios.find(item => item.id === guide.exampleId);
  const actions = <div className="row home-actions">
    <Link className="primary" href={"/data?module=" + room + "&worry=" + worry}>
      Unggah data sendiri<span><Icon name="upload" /></span>
    </Link>
    <button className="secondary" onClick={() => {
      open(guide.exampleId, worry, profile.rules);
      router.push("/ruang/" + room + "?worry=" + worry);
    }}>Coba data contoh <Icon name="arrow" /></button>
  </div>;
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
          {actions}
          {example && <small>Data contoh dari {business(example)}.</small>}
        </div>
        <Sketch open step={6} name={name} worry={worry} notes={notes} capacity={capacity} rules={rules}>
          <div className="spots">{gaps({ name, worry, notes, capacity }, profile.rules).map(({ step, text }) =>
            <button key={step} className={"spot spot-" + step} onClick={() => repeat(step)}><span>{text}<b>Isi sekarang</b></span></button>)}</div>
        </Sketch>
      </section>
    </ViewTransition>
    <Jobs choose={choose} first={suggested} />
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
    {choice && <Modal title={rooms[choice].title} close={() => choose(undefined)}>
      <p>Gunakan catatan kedaimu atau coba dengan data contoh{example && " dari " + business(example)}.</p>
      {actions}
    </Modal>}
  </>;
}

/** After a few tries the list would push everything else off the page. */
const SHOWN = 2;

function Reminders() {
  const { id, twin, monitor, shop, canWrite, busy, waiting, reminders, profile, review } = useDesk();
  const [report, setReport] = useState<Briefing>();
  const [audit, setAudit] = useState<AuditView>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.all([chronos.briefing(id, profile.worry), canWrite ? chronos.audit(id) : undefined])
      .then(([data, log]) => {
        if (active) { setReport(data); setAudit(log); setError(""); }
      }).catch(e => { if (active) setError(errorText(e)); });
    return () => { active = false; };
  }, [id, profile.worry, twin, canWrite, attempt]);
  if (error) return <Notice error>{error} <button className="textlink" onClick={() => retry(attempt + 1)}>Coba lagi</button></Notice>;
  if (!report || report.snapshotId !== twin.snapshotId) return null;
  const proposals = canWrite && audit ? pendingReviews([...waiting, ...reminders], audit.events) : [];
  const due = shop.tasks.filter(item => item.status === "jatuh_tempo");
  const evaluation = monitor.waiting.length > 0 || report.status === "hasil_di_bawah";
  if (!proposals.length && !due.length && !evaluation && report.status === "aman") return null;
  return <section className="panel inspector stack tight reminders" aria-live="polite">
    {proposals.slice(0, SHOWN).map(item => <div key={item.id} className="between">
      <div><small>Menunggu persetujuan</small><h3>{item.title}</h3></div>
      <button className="textlink" disabled={busy} onClick={() => void review(item.id, "/kontrol#persetujuan")}>Tinjau usulan <Icon name="arrow" /></button>
    </div>)}
    {proposals.length > SHOWN && <Link className="textlink start" href="/kontrol#persetujuan">{proposals.length - SHOWN} usulan lain menunggu <Icon name="arrow" /></Link>}
    {due.map(item => <div key={item.runId} className="between">
      <div><small>Jatuh tempo · {time(item.dueAt)}</small><h3>{label(item.task)} {item.ingredient}</h3></div>
      <Link href="/kontrol#tindakan" className="textlink">Tinjau tugas <Icon name="arrow" /></Link>
    </div>)}
    {report.status !== "aman" && <div className="between">
      <div>
        <small>{evaluation ? "Evaluasi bulanan" : "Temuan terbaru"}</small>
        <h3>{report.headline}</h3>
        <p>{report.status === "data_kurang" ? report.dataGaps[0]?.message : report.hunch || report.causes[0]?.message}</p>
      </div>
      <Link href={evaluation ? "/kontrol#evaluasi" : "/twin"} className="textlink">
        {evaluation ? "Lihat evaluasi" : "Lihat ringkasan"} <Icon name="arrow" />
      </Link>
    </div>}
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
    <Jobs />
    {sessions.length > 0 && <section className="panel stack">
      <h2>Pekerjaan terakhir</h2>
      <div className="facts">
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
      </div>
    </section>}
  </>;
}
