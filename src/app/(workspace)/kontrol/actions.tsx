import { useState, type ReactNode } from "react";
import Link from "next/link";
import { chronos } from "@/lib/client/chronos";
import { label, money, num, time } from "../_ui/format";
import { Confirm, Icon, Modal, Notice } from "../_ui/parts";
import { useDesk } from "../_ui/workspace";

type Preview = Awaited<ReturnType<typeof chronos.askUndo>>;

function Undo({ runId }: { runId: string }) {
  const { canWrite, busy, task, refresh, notify } = useDesk();
  const [preview, setPreview] = useState<Preview>();
  if (!canWrite) return null;
  const impact = preview?.impact;
  function decide(approve: boolean) {
    if (!preview || busy) return;
    const { token } = preview.approval;
    setPreview(undefined);
    void task(async () => {
      await chronos.decideUndo(runId, token, approve);
      await refresh();
      notify(approve ? "Tindakan dikembalikan." : "Tindakan tetap berjalan.");
    });
  }
  return <>
    <button className="textlink" disabled={busy} onClick={() => void task(async () => setPreview(await chronos.askUndo(runId)))}><Icon name="undo" size={15} />Kembalikan</button>
    {preview && impact && <Modal title="Tinjau pembatalan" close={() => decide(false)}>
      {impact.type === "katalog" && <p>{label(impact.change)} akan dinonaktifkan. Penawaran yang tersisa · {impact.activeAfter.map(label).join(", ") || "Tidak ada"}. Penjualan lama tetap tercatat.</p>}
      {impact.type === "tugas" && <p>Tugas “{label(impact.task)}” akan dibatalkan.</p>}
      {impact.type === "pesanan" && <><p>Pesanan {impact.number} senilai {money(impact.cost)} ke pemasok tiruan akan dibatalkan.</p>
        {impact.emailStays && <Notice>Email yang terkirim tidak bisa ditarik.</Notice>}</>}
      <small>Konfirmasi berlaku sampai {time(preview.approval.expiresAt)}</small>
      <button className="secondary danger" disabled={busy} onClick={() => decide(true)}>Ya, kembalikan</button>
      <button className="secondary" disabled={busy} onClick={() => decide(false)}>Biarkan berjalan</button>
    </Modal>}
  </>;
}

const tones: Record<string, string> = { jatuh_tempo: " down", selesai: " good", dibatalkan: " quiet" };

function Item({ title, status, children }: { title: string; status: string; children: ReactNode }) {
  return <div className="stack tight breakdown">
    <div className="between"><b>{title}</b><span className={"tag" + (tones[status] ?? "")}>{label(status)}</span></div>
    {children}
  </div>;
}

export function Actions() {
  const { shop, monitor, canWrite, busy, task, refresh, notify, review } = useDesk();
  const [finishing, finish] = useState<typeof shop.tasks[number]>();
  const name = (item: typeof shop.tasks[number]) => label(item.task) + (item.ingredient ? " " + item.ingredient : "");
  const isOver = (item: { status: string }) => item.status === "selesai" || item.status === "dibatalkan";

  const orders = (list: typeof shop.orders) => list.map(order => <Item key={order.number} title={order.number + " · Pemasok tiruan"} status={order.status}>
    <p>{order.supplierName} · {num(order.quantity)} {order.unit} {order.ingredient} · {money(order.cost)}{!order.shippingKnown && " di luar ongkir"}</p>
    <small>{time(order.createdAt)}{order.status === "diproses" && " · Bisa dibatalkan selama diproses, maksimal 24 jam."}</small>
    <div className="row links">
      <button className="textlink" disabled={busy} onClick={() => void review(order.runId, "/keputusan")}>Detail pesanan<Icon name="next" size={15} /></button>
      {order.status === "diproses" && <Undo runId={order.runId} />}
    </div>
  </Item>);
  const tasks = (list: typeof shop.tasks) => list.map(item => <Item key={item.runId} title={name(item)} status={item.status}>
    <small>Tenggat {time(item.dueAt)}</small>
    {canWrite && !isOver(item) && <div className="row links">
      <button className="secondary" disabled={busy} onClick={() => finish(item)}>Tandai selesai</button>
      <Undo runId={item.runId} />
    </div>}
  </Item>);

  // What needs attention comes first. Finished work stays within reach without taking up the page.
  const running = shop.tasks.filter(item => !isOver(item)).toSorted((a, b) => a.dueAt.localeCompare(b.dueAt));
  const past = shop.orders.filter(isOver).length + shop.tasks.filter(isOver).length;
  const empty = !running.length && !shop.active.length && shop.orders.length === shop.orders.filter(isOver).length;
  return <section className="panel stack" id="tindakan">
    <div className="between"><h2>Pelaksanaan</h2><Link className="textlink" href="/etalase">Lihat etalase <Icon name="next" size={14} /></Link></div>
    {empty && <p>Belum ada pesanan, tugas, atau perubahan katalog yang berjalan.</p>}
    {tasks(running)}
    {orders(shop.orders.filter(order => !isOver(order)))}
    {shop.active.map(change => {
      const undo = monitor.undoable.find(u => u.change === change);
      const offer = shop.offers[change];
      return <Item key={change} title={offer?.name ?? label(change)} status="aktif">
        <p>{[offer && label(change), offer && money(offer.price), offer?.hours && "Pukul " + offer.hours.start + ".00 – " + offer.hours.end + ".00", "Katalog versi " + shop.version].filter(Boolean).join(" · ")}</p>
        {undo && <div className="row links"><Undo runId={undo.runId} /></div>}
      </Item>;
    })}
    {past > 0 && <details className="breakdown">
      <summary>Sudah selesai atau dibatalkan ({past})</summary>
      <div className="stack">{tasks(shop.tasks.filter(isOver))}{orders(shop.orders.filter(isOver))}</div>
    </details>}
    {finishing && <Confirm title={name(finishing)} action="Ya, sudah selesai" close={() => finish(undefined)} run={() => void task(async () => {
      await chronos.finishTask(finishing.runId);
      await refresh();
      notify("Tugas sudah selesai.");
    })}><p>Tandai tugas ini selesai? Tugas yang selesai tidak bisa dibatalkan.</p></Confirm>}
  </section>;
}
