import { Suspense } from "react";
import { Outline, Shell } from "../_ui/shell";
import { Home } from "./home";

export const metadata = { title: "Beranda" };

export default function Page() {
  return <Shell><Suspense fallback={<Outline />}><Home /></Suspense></Shell>;
}
