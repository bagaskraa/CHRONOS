import { Suspense } from "react";
import { PageLoading } from "../_ui/loader";
import { Shell } from "../_ui/shell";
import { Decisions } from "./keputusan";

export const metadata = { title: "Ruang keputusan" };

export default function Page() {
  return <Shell><Suspense fallback={<PageLoading />}><Decisions /></Suspense></Shell>;
}
