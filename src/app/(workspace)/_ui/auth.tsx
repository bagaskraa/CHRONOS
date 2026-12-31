"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type SubmitEvent } from "react";
import { chronos, ChronosError } from "@/lib/client/chronos";
import { CoffeeShop } from "../../_landing/graphics";
import { entryMode } from "../beranda/entry";
import { Loading } from "./loader";
import { Icon, Notice, Primary } from "./parts";
import { useDesk } from "./workspace";
import "../auth.css";

const copy = {
  login: { title: "Masuk ke kedaimu", text: "Lanjutkan laporan dan keputusan yang tersimpan di akunmu.", action: "Masuk" },
  signup: { title: "Buat akun kedai", text: "Simpan data dan keputusan kedaimu, lalu buka lagi dari perangkat lain.", action: "Buat akun" },
};

/** Next keeps a page you left in the document. A password may not stay behind in it. */
function forget(input: HTMLInputElement | null) {
  return () => { if (input) input.value = ""; };
}
const focus = (element: HTMLElement | null) => element?.focus();

function Password({ fresh }: { fresh: boolean }) {
  const [shown, show] = useState(false);
  const id = useId();
  return <div>
    <label htmlFor={id}>Kata sandi</label>
    <span className="password">
      <input ref={forget} id={id} name="password" type={shown ? "text" : "password"} autoComplete={fresh ? "new-password" : "current-password"}
        required minLength={8} maxLength={72} aria-describedby={fresh ? id + "-aturan" : undefined} />
      <button type="button" className="icon" aria-label={shown ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"} onClick={() => show(!shown)}>
        <Icon name={shown ? "eyeoff" : "eye"} size={20} />
      </button>
    </span>
    {fresh && <small id={id + "-aturan"}>Gunakan 8 sampai 72 karakter.</small>}
  </div>;
}

function Scene() {
  return <aside className="scene">
    <Image src="/dawn.webp" alt="" fill unoptimized loading="eager" />
    <div className="stack">
      <h2>Uji hari esok sebelum mengubah hari ini.</h2>
      <ul>
        <li><Icon name="check" />Data kedai dan laporan tersimpan di akunmu</li>
        <li><Icon name="check" />Bisa dibuka lagi dari perangkat lain</li>
        <li><Icon name="check" />Tidak ada tindakan tanpa persetujuanmu</li>
      </ul>
    </div>
    <svg className="birds" viewBox="0 0 120 60" fill="currentColor" aria-hidden="true">
      {["translate(26 38) rotate(12) scale(.62)", "translate(64 18) rotate(-7) scale(.42)", "translate(92 34) rotate(9) scale(.34)"].map(place =>
        <path key={place} transform={place} d="M-21-5Q-8-5 0 1Q8-9 21-10Q8-6 1 5L-2 4Q-8-2-21-5Z" />)}
    </svg>
    <CoffeeShop size={260} />
  </aside>;
}

export function Auth({ signup = false }: { signup?: boolean }) {
  const { account, busy, task, open, twin, error, dismiss } = useDesk();
  const [sentTo, setSentTo] = useState("");
  const router = useRouter();
  const mode = entryMode(account);
  // Without an account service, visitors go straight to the demo. While developing, the page stays open so the team can work on it.
  const preview = mode === "demo" && process.env.NODE_ENV === "development";
  const visible = mode === "login" || preview;
  useEffect(() => {
    if (!visible) router.replace("/beranda");
  }, [visible, router]);
  if (!visible) return <Loading>{mode === "demo" ? "Membuka demo…" : "Membuka beranda…"}</Loading>;

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email")).trim();
    const password = String(data.get("password"));
    const ok = await task(async () => {
      try {
        if (signup) {
          const answer = await chronos.signUp(email, password);
          if (answer.status === "cek_email") { setSentTo(email); return; }
        } else await chronos.logIn(email, password);
      } catch (e) {
        if (e instanceof ChronosError && e.code === "tidak_valid") throw new ChronosError(e.status, e.code, "Email atau kata sandi ini belum bisa dipakai. Periksa lagi isinya.");
        throw e;
      }
      open();
      router.replace("/beranda");
    });
    // The button was disabled for a moment, so the keyboard focus is gone.
    if (ok === false) focus(form.elements.namedItem("password") as HTMLInputElement);
  }

  const { title, text, action } = copy[signup ? "signup" : "login"];
  return <section className="entry panel">
    <div className="entry-form stack">
      {sentTo ? <>
        <Icon name="mail" size={44} />
        <h1 tabIndex={-1} ref={focus}>Periksa emailmu</h1>
        <p>Buka tautan konfirmasi yang dikirim ke <b>{sentTo}</b>, lalu masuk dengan kata sandi yang baru kamu buat.</p>
        <Link className="primary" href="/masuk">Ke halaman masuk<span><Icon name="arrow" /></span></Link>
        <button className="secondary" onClick={() => setSentTo("")}>Pakai alamat lain</button>
        <small>Belum ada email? Periksa folder spam. Jika alamat ini pernah didaftarkan, kamu bisa langsung masuk.</small>
      </> : <>
        <div className="toggle" role="group" aria-label="Pilih masuk atau daftar">
          <Link href="/masuk" aria-current={signup ? undefined : "page"}>Masuk</Link>
          <Link href="/daftar" aria-current={signup ? "page" : undefined}>Daftar</Link>
        </div>
        <div><h1>{title}</h1><p>{text}</p></div>
        {preview && <Notice>Pratinjau saat pengembangan. Layanan akun belum tersambung, jadi formulir ini belum bisa dipakai. Isi kunci Supabase di .env.local untuk mengaktifkannya.</Notice>}
        {preview && signup && <Link className="secondary" href="/beranda?sambutan">Lihat sambutan setelah daftar <Icon name="arrow" /></Link>}
        <form className="stack" onSubmit={event => void submit(event)} onInput={() => { if (error) dismiss(); }}>
          <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <Password fresh={signup} />
          {error && <Notice error>{error}</Notice>}
          <Primary busy={busy}>{busy ? "Memeriksa…" : action}</Primary>
        </form>
        <div className="or">atau</div>
        <button className="secondary" disabled={busy} onClick={() => {
          if (!("seed" in twin.dataCard)) open("S1");
          router.push("/beranda");
        }}>Coba data contoh tanpa akun</button>
        <small>Data yang kamu buat di mode demo tidak ikut pindah ke akun.</small>
      </>}
    </div>
    <Scene />
  </section>;
}
