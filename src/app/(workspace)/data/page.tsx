import { Suspense } from "react";
import { Outline, Shell } from "../_ui/shell";
import { Data } from "./data";

export const metadata = { title: "Data usaha" };

export default function Page() {
  return <Shell><Suspense fallback={<Outline />}><Data /></Suspense></Shell>;
}
