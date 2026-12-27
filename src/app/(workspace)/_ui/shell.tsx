"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { chronos } from "@/lib/client/chronos";
import { useNight } from "../../_theme";
import { business, label, money } from "./format";
import { Icon, Modal } from "./parts";
import { useDesk, useReady } from "./workspace";
import "../home.css";

const navigation = [
  ["/beranda", "Beranda", "cup"],
  ["/twin", "Ringkasan", "summary"],
  ["/keputusan", "Keputusan", "choices"],
  ["/kontrol", "Kendali", "control"],
  ["/etalase", "Etalase", "shop"],
] as const;

function Picker({ close }: { close: () => void }) {
  const { id, open, scenarios, uploads, canWrite } = useDesk();
  const path = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const filtered = [...uploads, ...scenarios].filter(s =>
    [s.id, s.name, s.businessType, "owner" in s ? s.owner : ""].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <Modal title="Pilih usaha" close={close}>
    <input type="search" placeholder="Cari nama, kode, atau jenis usaha" aria-label="Cari usaha" value={query} onChange={e => setQuery(e.target.value)} />
    <div className="options">
      {filtered.map(s => <button key={s.id} aria-pressed={s.id === id} onClick={() => {
        close();
        if (s.id !== id) {
          open(s.id);
          if (path.startsWith("/ruang/")) router.replace(path);
        }
      }}>
        <span>{business(s)}<small>{"savedAt" in s ? "Unggahan" : s.id + " · Contoh"} · {s.businessType}</small></span>
        {s.id === id && <Icon name="check" />}
      </button>)}
      {!filtered.length && <p>Tidak ada usaha yang cocok. Coba kata lain.</p>}
    </div>
    {canWrite && <Link className="secondary" href={path.startsWith("/ruang/") ? "/data?module=" + encodeURIComponent(path.split("/")[2]) : "/data"} onClick={close}><Icon name="upload" />Kelola data CSV</Link>}
  </Modal>;
}

function Progress() {
  const { events, stop } = useDesk();
  const plan = events.findLast(e => e.type === "plan");
  const latest = events.at(-1);
  const mode = events.find(e => e.type === "run" || e.type === "mode");
  const recalc = events.findLast(e => e.type === "recalculated");
  return <div className="panel stack progress" aria-live="polite">
    <div className="between"><div className="row"><span className="spinner" /> <b>{latest && "tool" in latest ? label(latest.tool) : "Menyiapkan analisis"}</b></div>
      <button className="secondary" onClick={stop}>Hentikan</button></div>
    {mode && <small>{mode.mode === "terbatas" ? "Mode terbatas · Perhitungan berbasis aturan" : "Mode AI · Sisa " + mode.remaining + " percobaan"}</small>}
    {plan && <div>{plan.reason}<ol>{plan.steps.map((s, i) => <li key={i}>{s}</li>)}</ol></div>}
    {recalc?.tested.map(branch => <p key={branch.id}>{branch.name} · {money(branch.profit.base)}</p>)}
    {events.map((event, i) => event.type === "tool_failed" ? <p key={i}>{label(event.tool)} · {event.violations.join(", ") || "Mencoba lagi"}</p> :
      event.type === "tool_finished" ? <small key={i}>{label(event.tool)} · {event.ms} ms</small> : null)}
  </div>;
}

export function Shell({ children }: { children: ReactNode }) {
  const ready = useReady();
  return ready ? <Frame>{children}</Frame> : null;
}

function Frame({ children }: { children: ReactNode }) {
  const { twin, account, quota, canWrite, message, error, running, dismiss, busy, task } = useDesk();
  const path = usePathname();
  const router = useRouter();
  const [picker, setPicker] = useState(false);
  const [profile, setProfile] = useState(false);
  const [night, toggleNight] = useNight();
  const auth = path === "/masuk" || path === "/daftar";
  const shopName = ("seed" in twin.dataCard ? "Contoh · " : "") + business(twin.scenario);
  return <>
    <div className="mast">
      <div className="bar">
        <Link className="brand" href="/" aria-label="Kembali ke beranda Chronos"><Image alt="Chronos" src="/Chronos-Horizontal.svg" width={139} height={34} unoptimized /></Link>
        {!auth && <nav aria-label="Ruang usaha">
          {navigation.map(([href, title, icon]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
            <Icon name={icon} size={19} />{title}
          </Link>)}
        </nav>}
        <div className="tools">
          {!auth && <button className="selector" disabled={busy} onClick={() => setPicker(true)} aria-label={"Pilih usaha, " + shopName}>
            <Icon name="shop" size={21} /><span>{shopName}</span><Icon name="down" size={15} />
          </button>}
          <button className="icon" role="switch" aria-label="Mode malam" aria-checked={night} onClick={toggleNight}>
            <Icon name={night ? "sun" : "moon"} size={19} />
          </button>
          {!auth && (account.loggedIn ? <button className="icon" aria-label="Akun" onClick={() => setProfile(true)}><Icon name="user" /></button>
            : account.canLogIn && <Link href="/masuk" className="textlink">Masuk</Link>)}
        </div>
      </div>
    </div>
    {picker && <Picker close={() => setPicker(false)} />}
    {profile && <Modal title="Akun" close={() => setProfile(false)}>
      <p>{account.email} · {canWrite ? "Pemilik" : "Hanya lihat"}</p>
      <button className="secondary" disabled={busy} onClick={() => {
        setProfile(false);
        void task(async () => { await chronos.logOut(); router.replace("/"); router.refresh(); });
      }}>Keluar</button>
    </Modal>}
    <main className="canvas">
      {(error || message) && <div className={"flash between " + (error ? "error" : "")} role={error ? "alert" : "status"}>
        <span>{error || message}</span><button className="icon" aria-label="Tutup pesan" onClick={dismiss}><Icon name="close" /></button>
      </div>}
      {running && <Progress />}
      {children}
      {!auth && <footer className="between">
        <span>{canWrite ? ("seed" in twin.dataCard ? "Data contoh sintetis · " + twin.scenario.id : "Data unggahan pemilik") : "Akses hanya lihat"}</span>
        <span>{quota.mode === "terbatas" ? "Mode terbatas · Perhitungan tanpa AI" : "Mode AI · Sisa " + quota.remaining + " percobaan hari ini"}</span>
      </footer>}
    </main>
  </>;
}
