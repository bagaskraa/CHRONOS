import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { Theme } from "./_theme";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const instrument = Instrument_Serif({
  variable: "--font-instrument",
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
});

const title = "Chronos · Uji strategi kedai kopi sebelum dijalankan";
const description = "Agen AI mencari penyebab laba turun, membandingkan pemasok, dan menguji strategi kedai kopi. Tindakan hanya berjalan setelah kamu setujui.";

/** The picture of a shared link is opengraph-image.jpg. Vercel fills in the address of the site by itself. */
export const metadata: Metadata = {
  title,
  description,
  applicationName: "Chronos",
  openGraph: { type: "website", locale: "id_ID", siteName: "Chronos", title, description },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} ${instrument.variable} h-full antialiased`}
      data-scroll-behavior="smooth"
    >
      <body className="min-h-full flex flex-col"><Theme>{children}</Theme></body>
    </html>
  );
}
