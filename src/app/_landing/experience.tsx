"use client";

import { useRef, useState } from "react";
import { useNight } from "../_theme";
import { Action, Brand, CoffeeShop, FeatureIcon, Sky } from "./graphics";
import { ScrollTitle } from "./scroll-title";
import styles from "./landing.module.css";

const steps = [
  {
    label: "Analisis laba",
    title: "Cari penyebab laba turun",
    explanation: "Mulai dari catatan penjualan, bahan, dan biaya. Di kedai Bu Rina, Chronos menemukan harga susu naik meski jumlah pesanan tetap tinggi.",
    preview: <><CoffeeShop size={90} />
      <b>Kedai Kopi Sehat</b>
      <p>Harga susu per liter</p><strong>Rp21.000 → Rp24.000</strong></>,
  },
  {
    label: "Cari pemasok",
    title: "Bandingkan pemasok",
    explanation: "Agen AI mencari penawaran lain dan memperhitungkan ongkir, minimum pembelian, serta masa simpan. Harga per liter terendah belum tentu memberi biaya paling kecil.",
    preview: <><b>Biaya untuk 500 liter</b>
      <p>Pemasok A <strong>Rp12 juta</strong></p>
      <p>Pemasok B <strong>Rp10 juta</strong></p>
      <strong>Hemat Rp2 juta</strong></>,
  },
  {
    label: "Uji strategi",
    title: "Uji beberapa pilihan",
    explanation: "Bandingkan hasil ganti pemasok dengan paket hemat atau promo siang. Geser harga susu di simulasi untuk melihat strategi mana yang masih memenuhi target laba.",
    preview: <><b>Strategi gabungan</b><p>Asumsi harga susu Rp20.000/liter</p>
      <strong>Rp26 juta</strong><span className={styles.progress} /><p>Target laba Rp25 juta</p></>,
  },
  {
    label: "Kontrol aksi",
    title: "Tentukan langkah berikutnya",
    explanation: "Tinjau usulan agen dan pilih tindakan yang kamu setujui. Bu Rina bisa meminta sampel untuk mengecek rasa susu sebelum memutuskan pindah pemasok.",
    preview: <><b>Permintaan sampel</b>
      <p>Tujuan <strong>Pemasok B</strong></p>
      <p>Produk <strong>Susu segar</strong></p>
      <strong>Menunggu persetujuan</strong></>,
  },
];

function Menu() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  return (
    <header className={styles.header} onKeyDown={(event) => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        toggle.current?.focus();
      }
    }} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <Brand />
      <button ref={toggle} className={styles.menu} aria-label={open ? "Tutup menu" : "Buka menu"} aria-controls="links" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span /><span />
      </button>
      <nav id="links" aria-label="Navigasi utama" data-open={open} onClick={() => setOpen(false)}>
        <a href="#studi-kasus">Studi Kasus</a>
        <a href="#simulasi">Simulasi</a>
        <a href="#cara-kerja">Cara Kerja</a>
        <a href="#faq">FAQ</a>
      </nav>
      <Action href="/masuk">Buka Aplikasi</Action>
    </header>
  );
}

function DaySwitch() {
  const [night, toggleNight] = useNight();
  return (
    <button className={styles.switch} role="switch" aria-label="Mode malam" aria-checked={night}
      title={night ? "Beralih ke mode siang" : "Beralih ke mode malam"} onClick={toggleNight}>
      <span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          {night ? <path d="M20.5 14a9 9 0 0 1-11-11A9 9 0 1 0 20.5 14Z" /> :
            <><circle cx="12" cy="12" r="4.3" />
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.5 1.5m11.2 11.2 1.5 1.5m-14.2 0 1.5-1.5M17.6 6.4l1.5-1.5" /></>}
        </svg>
      </span>
    </button>
  );
}

export function Experience({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState(0);

  return (
    <>
      <div className={styles.hero}>
        <Sky />
        <Menu />
        <div className={styles.intro}>
          <DaySwitch />
          <h1>Intip masa depan<br />kedaimu <span>hari ini.</span></h1>
          <p>Chronos membantu pemilik kedai kopi menguji strategi dan membandingkan potensi laba sebelum mengambil keputusan.</p>
          <Action>Coba Simulasi</Action>
        </div>
        <div className={styles.features}>
          {steps.map(({ label }, i) => (
            <a key={label} href="#cara-kerja" onClick={() => setActive(i)}>
              <FeatureIcon index={i} />{label}
            </a>
          ))}
        </div>
      </div>
      {children}
      <section className={styles.workflow} id="cara-kerja" aria-labelledby="how-title">
        <ScrollTitle id="how-title" lines={["Cara kerja Chronos"]} description="Ikuti langkah agen AI dari membaca catatan kedai sampai meminta persetujuan Bu Rina." />
        <div className={styles.walkthrough}>
          <div className={styles.stage} aria-live="polite">
            <div key={active}>
              {active > 0 && <FeatureIcon index={active} />}
              {steps[active].preview}
            </div>
            <small>Contoh simulasi Bu Rina</small>
          </div>
          <div>
            {steps.map(({ title, explanation }, i) => (
              <div key={title} className={styles.step} data-active={active === i}>
                <h3>
                  <button aria-expanded={active === i} aria-disabled={active === i} aria-controls={"step-" + i} onClick={() => setActive(i)}>
                    <FeatureIcon index={i} />{title}<i aria-hidden="true" />
                  </button>
                </h3>
                <p id={"step-" + i} hidden={active !== i}>{explanation}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
