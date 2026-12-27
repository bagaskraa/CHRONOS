import { getDemo } from "./_landing/demo";
import { Experience } from "./_landing/experience";
import { Action, Brand } from "./_landing/graphics";
import { Simulator } from "./_landing/simulator";
import { CaseStudy } from "./_landing/case-study";
import { ScrollTitle } from "./_landing/scroll-title";
import styles from "./_landing/landing.module.css";

const questions = [
  ["Haruskah saya punya akun untuk mencoba?", "Kamu bisa langsung menggeser harga susu dan membandingkan strategi di halaman ini tanpa akun atau unggahan data."],
  ["Dari mana angka simulasinya?", "Demo memakai data sintetis Kedai Kopi Sehat selama 30 hari. Chronos menghitung laba awal ditambah perubahan omzet, lalu mengurangi perubahan biaya. Hasilnya adalah perkiraan berdasarkan asumsi, bukan jaminan laba."],
  ["Kenapa harga susu tidak mengubah semua hasil?", "Slider mengatur penawaran dari pemasok baru. Paket hemat dan promo siang tetap memakai pemasok lama dengan harga Rp24.000 per liter. Hanya pilihan ganti pemasok dan strategi gabungan yang mengikuti harga baru."],
  ["Apakah agen langsung memesan bahan?", "Setiap tindakan perlu persetujuan pemilik kedai. Di halaman demo ini, mengubah harga atau memilih strategi hanya menghitung proyeksi. Tidak ada pesanan atau pesan yang dikirim."],
];

export default function Home() {
  return (
    <div id="beranda" className={styles.page}>
      <main>
        <Experience>
          <CaseStudy />
          <section className={styles.demo} aria-labelledby="demo-title">
            <ScrollTitle
              id="demo-title"
              lines={["Mana yang paling", "menguntungkan?"]}
              description="Pilih strategi dan geser harga susu dari pemasok baru. Lihat pengaruhnya pada laba kedai Bu Rina."
            />
            <Simulator data={getDemo()} />
          </section>
        </Experience>
        <section className={styles.faq} id="faq" aria-labelledby="faq-title">
          <ScrollTitle id="faq-title" lines={["Pertanyaan umum"]} />
          {questions.map(([question, answer]) => (
            <details key={question} name="faq">
              <summary>{question}<i aria-hidden="true" /></summary>
              <p>{answer}</p>
            </details>
          ))}
        </section>
        <section className={styles.closing}>
          <h2>Strategi mana yang<br />ingin kamu coba?</h2>
          <Action>Coba Simulasi</Action>
        </section>
      </main>
      <footer className={styles.footer}>
        <Brand />
        <p lang="en">Test tomorrow before changing today.</p>
        <a href="#beranda">Kembali ke atas ↑</a>
      </footer>
    </div>
  );
}
