import Image from "next/image";
import Link from "next/link";
import styles from "./landing.module.css";

export function Brand() {
  return (
    <a href="#beranda" aria-label="Chronos, kembali ke beranda" className={styles.brand}>
      <Image src="/Chronos-Horizontal.svg" width={152} height={37} alt="Chronos" unoptimized />
    </a>
  );
}

export function Action({ children, href = "#simulasi" }: { children: React.ReactNode; href?: string }) {
  return (
    <Link className={styles.action} href={href}>
      {children}
      <span aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path d="M5 19 19 5M6 5h13v13" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </Link>
  );
}

export function Sky() {
  return (
    <div aria-hidden="true" className={styles.sky}>
      <Image src="/dawn.webp" alt="" fill unoptimized preload />
      <svg viewBox="0 0 1440 560" preserveAspectRatio="xMidYMid slice" className={styles.birds}>
        <defs>
          <path id="swallow" fill="currentColor" d="M-21-5Q-8-5 0 1Q8-9 21-10Q8-6 1 5L-2 4Q-8-2-21-5Z" />
        </defs>
        <g>
          <use href="#swallow" transform="translate(288 246) rotate(12) scale(.59)" />
          <use href="#swallow" transform="translate(329 221) rotate(-7) scale(.36)" />
          <use href="#swallow" transform="translate(344 266) rotate(15) scale(.29)" />
        </g>
        <g>
          <use href="#swallow" transform="translate(1100 322) rotate(9) scale(.46)" />
          <use href="#swallow" transform="translate(1140 282) rotate(-8) scale(.73)" />
          <use href="#swallow" transform="translate(1173 305) rotate(6) scale(.35)" />
          <use href="#swallow" transform="translate(1200 267) rotate(-5) scale(.28)" />
        </g>
      </svg>
    </div>
  );
}

export function CoffeeShop({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" fill="none" stroke="currentColor"
      strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 49h46M8 49V26m40 0v23M5 21l5-13h36l5 13v1a4.6 4.6 0 0 1-9.2 0 4.6 4.6 0 0 1-9.2 0 4.6 4.6 0 0 1-9.2 0 4.6 4.6 0 0 1-9.2 0A4.6 4.6 0 0 1 5 22Z" />
      <path d="m14.2 22 3-14m6.2 14 1-14m8.2 14-1-14m10.2 14-3-14M35 49V32h8v17" />
      <path d="M15 34h11v2a5.5 5.5 0 0 1-11 0Zm11 0h1.5a2.5 2.5 0 0 1 0 5H25m-12 5h17" />
    </svg>
  );
}

export function FeatureIcon({ index }: { index: number }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {[
        <path key="chart" d="M3 3v17a1 1 0 0 0 1 1h17M8 16v-4m5 4V8m5 8V4" />,
        <path key="box" d="m12 2 9 5v10l-9 5-9-5V7Zm0 20V12M3 7l9 5 9-5M7.5 4.5l9 5" />,
        <g key="branches">
          <rect x="2" y="3" width="6" height="6" rx="1.5" />
          <rect x="16" y="3" width="6" height="6" rx="1.5" />
          <rect x="9" y="16" width="6" height="6" rx="1.5" />
          <path d="M5 9v1.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9m-7 3.5V16" />
        </g>,
        <path key="shield" d="M12 2 21 5v6q0 7-9 11-9-4-9-11V5Zm-4 9.5 3 3 5-5.5" />,
      ][index]}
    </svg>
  );
}
