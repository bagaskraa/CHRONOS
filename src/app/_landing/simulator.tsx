"use client";

import { CoffeeShop } from "./graphics";
import { useState } from "react";
import type { DemoData } from "./demo";
import styles from "./simulator.module.css";

const rupiah = (n: number) => "Rp" + n.toLocaleString("id-ID");
const millions = (n: number) => rupiah(n / 1_000_000) + " jt";

const assumptions = [
  "Kedai membeli 500 liter susu dari pemasok baru. Harga saat ini Rp24.000 per liter.",
  "Kedai menjual kopi dalam paket hemat. Tambahan omzet Rp7 juta dengan biaya Rp3 juta, tanpa ganti pemasok.",
  "Promo pukul 13.00–16.00 menambah omzet Rp6 juta dengan biaya Rp3 juta, tanpa ganti pemasok.",
  "Kedai mengganti pemasok, mengurangi bahan terbuang, menjual paket hemat, dan memberi promo siang.",
];

export function Simulator({ data }: { data: DemoData }) {
  const { initial, baselineProfit, quotes, targetProfit, names } = data;
  const [position, setPosition] = useState(initial);
  const [strategy, setStrategy] = useState(3);
  const { unitPrice, profits } = quotes[position];
  const profit = profits[strategy];
  const difference = profit - baselineProfit;
  const reached = profit >= targetProfit;
  const max = Math.max(...quotes.flatMap((quote) => quote.profits));
  const last = quotes.length - 1;

  return (
    <div className={styles.frame} id="simulasi" role="group" aria-labelledby="sim-title" tabIndex={-1}>
      <div className={styles.panel}>
        <div className={styles.top}>
          <CoffeeShop />
          <div>
            <h3 id="sim-title">{data.name}</h3>
            <p>Simulasi 30 hari <span>·</span> Data sintetis</p>
          </div>
          <button className={styles.reset} aria-label="Atur ulang simulasi" onClick={() => {
            setPosition(initial);
            setStrategy(3);
          }}>
            <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 11a9 9 0 1 1 2.3 7M3 4v7h7" />
            </svg>
            <span>Atur ulang</span>
          </button>
        </div>
        <div className={styles.body}>
          <div className={styles.controls}>
            <div aria-live="polite" aria-atomic="true">
              <h4>Proyeksi laba</h4>
              <p className={styles.value}>{rupiah(profit)}</p>
              <p className={styles.change}>
                <strong data-negative={difference < 0}>
                  {difference > 0 ? "+" : difference < 0 ? "−" : ""}{millions(Math.abs(difference))}
                </strong>
                dari laba awal {millions(baselineProfit)}
              </p>
            </div>
            <div className={styles.slider}>
              <label htmlFor="quote">Harga susu pemasok baru</label>
              <div><output htmlFor="quote">{rupiah(unitPrice)}</output> / liter</div>
              <input
                id="quote" type="range" min={0} max={last} value={position}
                aria-valuetext={rupiah(unitPrice) + " per liter"}
                style={{ backgroundSize: (position / last * 100) + "% 6px" }}
                onChange={(event) => setPosition(event.target.valueAsNumber)}
              />
              <div className="flex justify-between">
                <span>{rupiah(quotes[0].unitPrice)}</span>
                <span>{rupiah(quotes[last].unitPrice)}</span>
              </div>
            </div>
          </div>
          <div className={styles.chart}>
            <h4>Pilih strategi</h4>
            {names.map((name, i) => (
              <button key={name} aria-pressed={i === strategy} onClick={() => setStrategy(i)}>
                {name}<strong>{millions(profits[i])}</strong>
                <span><i style={{ width: (profits[i] / max * 100) + "%" }} /></span>
              </button>
            ))}
          </div>
        </div>
        <div className={styles.note}>
          <p>
            <b>{names[strategy]}</b>
            {" "}{assumptions[strategy]}
          </p>
          <span data-reached={reached}>Target {millions(targetProfit)} {reached ? "tercapai" : "belum tercapai"}</span>
        </div>
      </div>
    </div>
  );
}
