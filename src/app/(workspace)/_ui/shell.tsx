"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { startTransition, useEffect, useRef, useState, type ReactNode } from "react";
import { chronos } from "@/lib/client/chronos";
import { useNight } from "../../_theme";
import { business } from "./format";
import { Icon, Modal, Notice } from "./parts";
import { currentWork, liveCalls, toSteps } from "./trace";
import { Plan, Trail } from "./trail";
import { useDesk, useOpening, useReady } from "./workspace";
import "../home.css";

const navigation = [
  ["/beranda", "Beranda", "cup"],
  ["/twin", "Ringkasan", "summary"],
  ["/keputusan", "Keputusan", "choices"],
  ["/kontrol", "Kendali", "control"],
  ["/etalase", "Etalase", "shop"],
] as const;

function Picker({ close }: { close: () => void }) {
  const { id, open, scenarios, uploads, canWrite, newcomer } = useDesk();
  const path = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const filtered = [...uploads, ...scenarios].filter(s =>
    [s.id, s.name, s.businessType, "owner" in s ? s.owner : ""].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <Modal title="Pilih usaha" close={close}>
    <input type="search" placeholder="Cari nama, kode, atau jenis usaha" aria-label="Cari usaha" value={query} onChange={e => setQuery(e.target.value)} />
    <div className="options">
      {filtered.map(s => <button key={s.id} aria-pressed={s.id === id && !newcomer} onClick={() => {
        close();
        if (s.id !== id || newcomer) {
          open(s.id);
          if (path === "/beranda" || path.startsWith("/ruang/")) router.replace(path);
        }
      }}>
        <span>{business(s)}<small>{"savedAt" in s ? "Unggahan" : s.id + " · Contoh"} · {s.businessType}</small></span>
        {s.id === id && !newcomer && <Icon name="check" />}
      </button>)}
      {!filtered.length && <p>Tidak ada usaha yang cocok. Coba kata lain.</p>}
    </div>
    {canWrite && <Link className="secondary" href={path.startsWith("/ruang/") ? "/data?module=" + encodeURIComponent(path.split("/")[2]) : "/data"} onClick={close}><Icon name="upload" />Kelola data CSV</Link>}
  </Modal>;
}

function Progress() {
  const { events, stop } = useDesk();
  const [slow, setSlow] = useState(false);
  // Limited mode answers almost at once. A panel that only flashes would push the page around.
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 250);
    return () => clearTimeout(timer);
  }, []);
  // On a phone the list is taller than the panel. Follow the newest step.
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [events, slow]);
  if (!slow) return null;
  const plan = events.findLast(e => e.type === "plan");
  const mode = events.findLast(e => e.type === "run" || e.type === "mode");
  return <section className="panel stack progress" aria-label="Proses agen">
    <div className="between">
      <div className="row" role="status"><span className="spinner" /><b>{currentWork(events)}</b></div>
      <button className="secondary" onClick={stop}>Hentikan</button>
    </div>
    {mode && <small>{mode.type === "mode" ? "AI berhenti di tengah jalan. Dilanjutkan dalam mode terbatas berbasis aturan."
      : mode.mode === "terbatas" ? "Mode terbatas · Perhitungan berbasis aturan"
      : "Mode AI" + (mode.remaining === null ? "" : " · Sisa " + mode.remaining + " percobaan")}</small>}
    {plan && <Plan steps={plan.steps} />}
    <Trail ref={list} steps={toSteps(liveCalls(events))} />
  </section>;
}

const isDoor = (path: string) => path === "/masuk" || path === "/daftar";

/** The rooms and the data page are opened from Beranda, so that is where the menu says the owner is. */
function position(path: string, href: string) {
  if (path === href) return "page";
  return href === "/beranda" && (path.startsWith("/ruang/") || path === "/data") ? "true" : undefined;
}

function Mast({ path, shop, account }: { path: string; shop?: ReactNode; account?: ReactNode }) {
  const [night, toggleNight] = useNight();
  return <div className="mast">
    <div className="bar">
      <Link className="brand" href="/" aria-label="Kembali ke beranda Chronos"><Image alt="Chronos" src="/Chronos-Horizontal.svg" width={139} height={34} unoptimized loading="eager" /></Link>
      {!isDoor(path) && <nav aria-label="Ruang usaha">
        {navigation.map(([href, title, icon]) => <Link key={href} href={href} aria-current={position(path, href)}>
          <Icon name={icon} size={19} />{title}
        </Link>)}
      </nav>}
      <div className="tools">
        {shop}
        <button className="icon" role="switch" aria-label="Mode malam" aria-checked={night} onClick={toggleNight}>
          <Icon name={night ? "sun" : "moon"} size={19} />
        </button>
        {account}
      </div>
    </div>
  </div>;
}

/** The outline of a page. It has the same header and proportions, so little moves once the figures arrive. */
export function Outline({ door = false }: { door?: boolean }) {
  return <div className="stack spaced" role="status">
    <span className="sr-only">Membuka data usaha…</span>
    {door ? <span className="bone door" /> : <>
      <div><span className="bone title" /><span className="bone line" /></div>
      <span className="bone strip" />
      <div className="split"><span className="bone wide" /><span className="bone wide" /></div>
    </>}
  </div>;
}

function Opening({ path }: { path: string }) {
  const { error, retry } = useOpening();
  const door = isDoor(path);
  return <>
    <Mast path={path} shop={!door && <span className="bone shop" />} />
    <main className="canvas">
      {error ? <section className="panel stack">
        <Notice error>{error}</Notice>
        <button className="secondary start" onClick={retry}>Coba lagi</button>
      </section> : <Outline door={door} />}
    </main>
  </>;
}
const OpeningHere = () => <Opening path={usePathname()} />;

/** `path` is for a page that Next prepares before it knows the address, such as the fallback of a room. */
export function Shell({ path, children }: { path?: string; children: ReactNode }) {
  if (useReady()) return <Frame>{children}</Frame>;
  return path ? <Opening path={path} /> : <OpeningHere />;
}

function Frame({ children }: { children: ReactNode }) {
  const { twin, account, quota, canWrite, newcomer, message, error, running, chatting, dismiss, busy, task, open } = useDesk();
  const path = usePathname();
  const replay = useSearchParams().has("sambutan");
  const router = useRouter();
  const [picker, setPicker] = useState(false);
  const [profile, setProfile] = useState(false);
  const auth = isDoor(path);
  const shopName = ("seed" in twin.dataCard ? "Contoh · " : "") + business(twin.scenario);
  // The home page of a new owner is about their own shop, so it does not name the sample behind the other pages.
  const empty = path === "/beranda" && (newcomer || replay);
  return <>
    <Mast path={path}
      shop={!auth && <button className="selector" disabled={busy} onClick={() => setPicker(true)} aria-label={empty ? undefined : "Pilih usaha, " + shopName}>
        <Icon name="shop" size={21} /><span>{empty ? "Pilih usaha" : shopName}</span><Icon name="down" size={15} />
      </button>}
      account={!auth && (account.loggedIn ? <button className="icon" aria-label="Akun" onClick={() => setProfile(true)}><Icon name="user" /></button>
        : account.canLogIn && <Link href="/masuk" className="textlink">Masuk</Link>)} />
    {picker && <Picker close={() => setPicker(false)} />}
    {profile && <Modal title="Akun" close={() => setProfile(false)}>
      <p>{account.email} · {canWrite ? "Pemilik" : "Hanya lihat"}</p>
      <button className="secondary" disabled={busy} onClick={() => {
        setProfile(false);
        void task(async () => {
          await chronos.logOut();
          // Pages stay mounted in the background. Without open() they would keep showing this account to the next person.
          startTransition(() => { router.replace("/"); open(); });
        });
      }}>Keluar</button>
    </Modal>}
    <main className="canvas">
      {!auth && (error || message) && <div className={"flash between " + (error ? "error" : "")} role={error ? "alert" : "status"}>
        <span>{error || message}</span><button className="icon" aria-label="Tutup pesan" onClick={dismiss}><Icon name="close" /></button>
      </div>}
      {/* A room page hides Chlono, so it shows his work itself. */}
      {(running || (chatting && path.startsWith("/ruang/"))) && <Progress />}
      {children}
      {!auth && <footer className="between">
        <span>{empty ? "Belum ada data usaha" : canWrite ? ("seed" in twin.dataCard ? "Data contoh sintetis · " + twin.scenario.id : "Data unggahan pemilik") : "Akses hanya lihat"}</span>
        <span>{quota.mode === "terbatas" ? "Mode terbatas · Perhitungan tanpa AI" : "Mode AI · Sisa " + quota.remaining + " percobaan hari ini"}</span>
      </footer>}
    </main>
  </>;
}
