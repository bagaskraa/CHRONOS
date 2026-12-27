import { Suspense } from "react";
import { Shell } from "../_ui/shell";
import { Data } from "./data";

export const metadata = { title: "Data usaha" };

export default function Page() {
  return <Shell><Suspense fallback={<p role="status">Menyiapkan panduan…</p>}><Data /></Suspense></Shell>;
}
