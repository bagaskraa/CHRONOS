import { Suspense } from "react";
import { PageLoading } from "../_ui/loader";
import { Shell } from "../_ui/shell";
import { Data } from "./data";

export const metadata = { title: "Data usaha" };

export default function Page() {
  return <Shell><Suspense fallback={<PageLoading />}><Data /></Suspense></Shell>;
}
