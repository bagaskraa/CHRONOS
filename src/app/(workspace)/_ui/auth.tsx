"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { chronos } from "@/lib/client/chronos";
import { Icon, Notice, Primary } from "./parts";
import { useDesk } from "./workspace";

export function Auth({ signup = false }: { signup?: boolean }) {
  const { account, busy, task, open } = useDesk();
  const [checkEmail, setCheckEmail] = useState(false);
  const router = useRouter();
  return <section className="panel stack auth">
    <Icon name="shop" size={52} />
    <h1>{signup ? "Buat akun" : "Masuk"}</h1>
    {account.loggedIn ? <p>Sudah masuk sebagai {account.email}.</p> :
      !account.canLogIn ? <Notice>Layanan akun belum diaktifkan. Kamu tetap bisa menggunakan demo di perangkat ini.</Notice> :
      checkEmail ? <Notice>Periksa email dan buka tautan konfirmasi untuk mengaktifkan akunmu.</Notice> :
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
            open("S1");
            router.replace("/twin");
          });
        }}>
          <p>Data yang dibuat sebelum masuk tetap terpisah dari akunmu.</p>
          <label>Email<input name="email" type="email" autoComplete="email" required /></label>
          <label>Kata sandi<input name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} required minLength={8} maxLength={72} /></label>
          <small>Gunakan 8 sampai 72 karakter.</small>
          <Primary disabled={busy}>{signup ? "Daftar" : "Masuk"}</Primary>
        </form>}
    {account.canLogIn && !account.loggedIn && <Link className="textlink" href={signup ? "/masuk" : "/daftar"}>{signup ? "Sudah punya akun? Masuk" : "Belum punya akun? Daftar"}</Link>}
    <Link className="secondary" href="/twin">{account.loggedIn ? "Kembali ke ringkasan" : "Lanjut tanpa akun"}</Link>
  </section>;
}
