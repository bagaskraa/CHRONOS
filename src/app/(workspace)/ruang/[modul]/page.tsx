import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Shell } from "../../_ui/shell";
import { isRoom } from "../session";
import { RoomView } from "../room";
import "../room.css";

type Params = Promise<{ modul: string }>;
type Props = {
  params: Params; searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export const metadata = { title: "Ruang kerja" };

export default function Page(props: Props) {
  return <Suspense fallback={<p className="loading">Membuka ruang kerja…</p>}><Content {...props}/></Suspense>;
}

async function Content({ params, searchParams }: Props) {
  const { modul } = await params;
  if (!isRoom(modul)) notFound();
  const { run, source, worry } = await searchParams;
  const query = (s: typeof run) => typeof s === "string" ? s : "";
  return <Shell><RoomView key={JSON.stringify([modul,run,source,worry])} room={modul}
    runId={query(run)} sourceId={query(source)} worry={query(worry)} /></Shell>;
}
