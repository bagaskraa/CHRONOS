import type { Metadata } from "next";
import Link from "next/link";
import { Message } from "./_message";
import styles from "./_message.module.css";

export const metadata: Metadata = { title: "Halaman tidak ditemukan · Chronos" };

export default function NotFound() {
  return <Message sign="404" title="Halaman ini tidak ada.">
    <p>Alamatnya mungkin salah ketik atau halamannya sudah dipindahkan.</p>
    <div className={styles.links}>
      <Link href="/beranda">Buka aplikasi</Link>
      <Link href="/">Halaman depan</Link>
    </div>
  </Message>;
}
