import { Suspense } from "react";
import { PageLoading } from "../_ui/loader";
import { Shell } from "../_ui/shell";
import { Home } from "./home";

export const metadata = { title: "Beranda" };

export default function Page() {
  return <Shell><Suspense fallback={<PageLoading />}><Home /></Suspense></Shell>;
}
