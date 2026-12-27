"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { entryMode } from "../beranda/entry";
import { chronos } from "@/lib/client/chronos";
import { Icon, Notice, Primary } from "./parts";
import { useDesk } from "./workspace";

export function Auth({ signup = false }: { signup?: boolean }) {
  const { account, busy, task, open, twin } = useDesk();
  const [checkEmail, setCheckEmail] = useState(false);
  const router = useRouter();
  const mode = entryMode(account);
  useEffect(() => {
    if (mode !== "login") router.replace("/beranda");
  }, [mode, router]);
  if (mode !== "login") return <p role="status">{mode === "demo" ? "Membuka demo…" : "Membuka beranda…"}</p>;
  return <section className="panel stack auth">
    <Icon name="shop" size={52} />
    <h1>{signup ? "Buat akun" : "Masuk"}</h1>
    {checkEmail ? <Notice>Periksa email dan buka tautan konfirmasi untuk mengaktifkan akunmu.</Notice> :
        <form className="stack" onSubmit={event => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const email = String(form.get("email")).trim();
          const password = String(form.get("password"));
          void task(async () => {
            if (signup) {
              const result = await chronos.signUp(email, password);
              if (result.status === "cek_email") { setCheckEmail(true); return; }
            } else await chronos.logIn(email, password);
            open();
            router.replace("/beranda");
          });
        }}>
          <p>Data yang dibuat sebelum masuk tetap terpisah dari akunmu.</p>
          <label>Email<input name="email" type="email" autoComplete="email" required /></label>
          <label>Kata sandi<input name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} required minLength={8} maxLength={72} /></label>
          <small>Gunakan 8 sampai 72 karakter.</small>
          <Primary disabled={busy}>{signup ? "Daftar" : "Masuk"}</Primary>
        </form>}
    <Link className="textlink" href={signup ? "/masuk" : "/daftar"}>{signup ? "Sudah punya akun? Masuk" : "Belum punya akun? Daftar"}</Link>
    <button className="secondary" disabled={busy} onClick={() => {
      if (!("seed" in twin.dataCard)) open("S1");
      router.push("/beranda");
    }}>Coba data contoh</button>
  </section>;
}
