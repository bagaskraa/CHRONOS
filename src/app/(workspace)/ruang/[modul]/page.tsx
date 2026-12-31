import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageLoading } from "../../_ui/loader";
import { Shell } from "../../_ui/shell";
import { isRoom, rooms } from "../session";
import { RoomView } from "../room";
import "../room.css";

type Params = Promise<{ modul: string }>;
type Props = {
  params: Params; searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props) {
  const { modul } = await params;
  return { title: isRoom(modul) ? rooms[modul].title : "Halaman tidak ditemukan" };
}

export default function Page(props: Props) {
  return <Suspense fallback={<Shell path="/ruang/"><PageLoading /></Shell>}><Content {...props}/></Suspense>;
}

async function Content({ params, searchParams }: Props) {
  const { modul } = await params;
  if (!isRoom(modul)) notFound();
  const { run, source, worry } = await searchParams;
  const query = (s: typeof run) => typeof s === "string" ? s : "";
  return <Shell><RoomView key={JSON.stringify([modul,run,source,worry])} room={modul}
    runId={query(run)} sourceId={query(source)} worry={query(worry)} /></Shell>;
}
