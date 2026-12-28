import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./_message.module.css";

/** One message on a page of its own, for an address that leads nowhere or a page that broke. */
export function Message({ sign, title, children }: { sign: string; title: string; children: ReactNode }) {
  return <main className={styles.page}>
    <div className={styles.sky}><Image src="/dawn.webp" alt="" fill unoptimized loading="eager" /></div>
    <Link className={styles.brand} href="/" aria-label="Chronos, ke halaman depan">
      <Image src="/Chronos-Horizontal.svg" width={152} height={37} alt="Chronos" unoptimized loading="eager" />
    </Link>
    <div className={styles.body}>
      <svg viewBox="0 0 56 50" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 49h46M8 49V26m40 0v23M5 21l5-13h36l5 13v1a4.6 4.6 0 0 1-9.2 0 4.6 4.6 0 0 1-9.2 0 4.6 4.6 0 0 1-9.2 0 4.6 4.6 0 0 1-9.2 0A4.6 4.6 0 0 1 5 22Z" />
        <path d="m14.2 22 3-14m6.2 14 1-14m8.2 14-1-14m10.2 14-3-14M36 49V32h8v17" />
        <path d="m14.5 34 7-4.5 7 4.5M12.5 34h18v8.5h-18Z" />
        <text x="21.5" y="40.1" textAnchor="middle" fill="currentColor" stroke="none">{sign}</text>
      </svg>
      <h1>{title}</h1>
      {children}
    </div>
  </main>;
}
