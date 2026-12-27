import { CoffeeShop } from "./graphics";
import { Amount, ScrollTitle } from "./scroll-title";
import styles from "./case-study.module.css";

// Both panels describe the original S1 case, before any slider edits.
export function CaseStudy() {
  return (
    <div className={styles.story} id="studi-kasus">
      <section aria-labelledby="case-title">
        <ScrollTitle
          id="case-title"
          lines={["Kedai tetap ramai.", "Kenapa laba turun?"]}
          description="Omzet kedai Bu Rina bertahan di sekitar Rp100 juta per bulan, tapi labanya turun dari Rp16,5 juta menjadi Rp15 juta."
        />
      </section>

      <section className={styles.row} aria-labelledby="milk-title">
        <div className={styles.sheet}>
          <div className={styles.receipt}>
            <CoffeeShop size={46} />
            <b>Kedai Kopi Sehat</b>
            <p>Data sintetis · 30 hari</p>
            <dl>
              <div><dt>Volume susu</dt><dd>500 liter</dd></div>
              <div><dt>Harga per liter</dt><dd>Rp24.000</dd></div>
              <div><dt>Total</dt><dd>Rp12.000.000</dd></div>
            </dl>
          </div>
        </div>
        <div className={styles.copy}>
          <h3 id="milk-title">Satu bahan, <br />selisihnya jutaan.</h3>
          <p>Chronos menelusuri catatan pembelian. Harga susu naik dari Rp21.000 ke Rp24.000 per liter. Berapa tambahan biayanya untuk 500 liter?</p>
          <p className={styles.figure}><Amount millions={1.5} /> tambahan biaya susu dalam 30 hari</p>
        </div>
      </section>

      <section className={styles.row} aria-labelledby="offer-title">
        <div className={styles.sheet}>
          <div className={styles.comparison}>
            <b>Biaya untuk 500 liter</b>
            <div>Pemasok lama <strong>Rp12 juta</strong></div>
            <div>Pemasok baru <strong>Rp10 juta</strong></div>
          </div>
        </div>
        <div className={styles.copy}>
          <h3 id="offer-title">Bagaimana kalau <br />ganti pemasok?</h3>
          <p>Pemasok baru menawarkan harga Rp20.000 per liter tanpa ongkir. Bu Rina bisa membandingkan biaya untuk jumlah susu yang sama.</p>
          <p className={styles.figure}><Amount millions={2} /> potensi penghematan dalam 30 hari</p>
        </div>
      </section>
    </div>
  );
}
