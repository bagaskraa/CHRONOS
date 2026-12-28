"use client";

import Link from "next/link";
import { Message } from "./_message";
import styles from "./_message.module.css";

/** The code matches a line in the server log. Errors from the browser have none. */
const codeOf = (error: unknown) => error instanceof Error && "digest" in error ? String(error.digest) : "";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const code = codeOf(error);
  return <Message sign="Tutup" title="Halaman ini gagal dibuka.">
    <p>Coba muat lagi. Data dan keputusan yang sudah tersimpan tidak berubah.</p>
    <div className={styles.links}>
      <button type="button" onClick={() => retry()}>Coba lagi</button>
      <Link href="/beranda">Buka Beranda</Link>
    </div>
    {code && <small>Kode kejadian {code}</small>}
  </Message>;
}
