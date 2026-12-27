"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { AuditView, Briefing } from "@/lib/agent/events";
import { guideUpload, WELCOME, type Worry } from "@/lib/agent/welcome";
import { chronos } from "@/lib/client/chronos";
import { business, label, period, time } from "../_ui/format";
import { Heading, Icon, Modal, Notice } from "../_ui/parts";
import { errorText, useDesk } from "../_ui/workspace";
import { rooms, type Room } from "../ruang/session";
import { pendingReviews, resumeLink, shouldWelcome } from "./entry";

const jobs = [
  ["blackbox", "summary", "Telusuri perubahan penjualan, biaya, dan laba."],
  ["doppelganger", "shop", "Bandingkan harga bahan, ongkir, dan minimum pembelian."],
  ["chronos", "choices", "Hitung dampak promo atau pergantian pemasok."],
  ["domino", "control", "Lihat hasil strategi jika harga atau permintaan berubah."],
] as const;

function Jobs({ choose }: { choose?: (room: Room) => void }) {
  return <section className="stack home-jobs">
    <h2>Pilih ruang kerja</h2>
    <div className="job-list">
      {jobs.map(([room, icon, detail]) => {
        const body = <>
          <span className="between"><Icon name={icon} size={28} /><Icon name="launch" /></span>
          <strong>{rooms[room].title}</strong>
          <span>{detail}</span>
        </>;
        return choose
          ? <button key={room} className="job" onClick={() => choose(room)}>{body}</button>
          : <Link key={room} className="job" href={"/ruang/" + room}>{body}</Link>;
      })}
    </div>
  </section>;
}

function Welcome() {
  const { account, open, scenarios, profile, busy } = useDesk();
  const [worry, setWorry] = useState<Worry | undefined>(profile.worry);
  const [choice, choose] = useState<Room>();
  const router = useRouter();
  const selected = worry ?? "tidak_tahu";
  const guide = guideUpload(selected, []);
  const example = scenarios.find(item => item.id === guide.exampleId);
  const room = choice ?? "blackbox";
  const actions = <div className="row home-actions">
    <Link className="primary" href={"/data?module=" + room + "&worry=" + selected}>
      Unggah data sendiri<span><Icon name="upload" /></span>
    </Link>
    <button className="secondary" disabled={busy} onClick={() => {
      open(guide.exampleId, selected);
      router.push("/ruang/" + room + "?worry=" + selected);
    }}>Coba data contoh <Icon name="arrow" /></button>
  </div>;
  return <>
    <section className="welcome stack">
      <Image src="/Chronos-Icon.svg" width={62} height={62} alt="Chronos" unoptimized />
      <strong className="welcome-name">Halo, saya CHRONOS.</strong>
      <h1>Apa yang ingin kamu periksa di kedaimu?</h1>
      <div className="row worries" role="group" aria-label={WELCOME.question}>
        {WELCOME.worries.map(item => <button key={item.id} className="secondary" aria-pressed={item.id === worry}
          onClick={() => setWorry(item.id)}>{item.label}</button>)}
      </div>
      <p aria-live="polite">{worry ? guide.message : "Pilih masalah yang kamu hadapi atau langsung buka salah satu ruang kerja."}</p>
      {actions}
      {!account.loggedIn && <small>Mode demo · {example && "Data contoh dari " + business(example)}</small>}
    </section>
    <Jobs choose={choose} />
    {choice && <Modal title={rooms[choice].title} close={() => choose(undefined)}>
      <p>Gunakan catatan kedaimu atau coba dengan data contoh{example && " dari " + business(example)}.</p>
      {actions}
    </Modal>}
  </>;
}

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
    {proposals.map(item => <div key={item.id} className="between">
      <div><small>Menunggu persetujuan</small><h3>{item.title}</h3></div>
      <button className="textlink" disabled={busy} onClick={() => void review(item.id, "/kontrol#usulan")}>Tinjau usulan <Icon name="arrow" /></button>
    </div>)}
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
  const { account, twin, canWrite, profile, sessions } = useDesk();
  const sample = "seed" in twin.dataCard;
  if (shouldWelcome({ sample, canWrite, started: profile.started, sessions: sessions.length })) return <Welcome />;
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
      <h2>Percakapan terakhir</h2>
      <div className="facts">
        {sessions.slice(0, 6).map(item => <Link href={resumeLink(item)} key={item.sessionId} className="between recent-run">
          <div>
            <small>{rooms[item.module].title} · {time(item.at)}{item.snapshot !== twin.snapshotId && " · Data lama"}</small>
            <h3>{item.title}</h3>
          </div>
          <Icon name="next" />
        </Link>)}
      </div>
    </section>}
  </>;
}
