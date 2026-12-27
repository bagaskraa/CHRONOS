import { useState } from "react";
import Link from "next/link";
import { chronos } from "@/lib/client/chronos";
import { label, money, num, time } from "../_ui/format";
import { Icon, Modal, Notice } from "../_ui/parts";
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

export function Actions() {
  const { shop, monitor, canWrite, busy, task, refresh, notify, review } = useDesk();
  return <section className="panel stack" id="tindakan">
    <div className="between"><h2>Pelaksanaan</h2><Link className="textlink" href="/etalase">Lihat etalase <Icon name="next" size={14} /></Link></div>
    {!shop.tasks.length && !shop.orders.length && !shop.active.length && <p>Belum ada pesanan, tugas, atau perubahan katalog untuk usaha ini.</p>}
    {shop.active.map(change => {
      const undo = monitor.undoable.find(u => u.change === change);
      return <div className="between breakdown" key={change}>
        <div><b>{label(change)}</b><small> · Aktif di katalog versi {shop.version}</small></div>
        {undo && <Undo runId={undo.runId} />}
      </div>;
    })}
    {shop.orders.map(order => <div className="stack tight breakdown" key={order.number}>
      <div className="between"><b>{order.number} · Pemasok tiruan</b><span className="tag">{label(order.status)}</span></div>
      <p>{order.supplierName} · {num(order.quantity)} {order.unit} {order.ingredient} · {money(order.cost)}{!order.shippingKnown && " di luar ongkir"}</p>
      <small>{time(order.createdAt)} · Bisa dibatalkan selama diproses, maksimal 24 jam.</small>
      <div className="between">
        <button className="textlink" disabled={busy} onClick={() => void review(order.runId, "/keputusan")}>Detail pesanan</button>
        {order.status === "diproses" && <Undo runId={order.runId} />}
      </div>
    </div>)}
    {shop.tasks.map(item => <div className="stack tight breakdown" key={item.runId}>
      <div className="between"><b>{label(item.task)} {item.ingredient}</b><span className="tag">{label(item.status)}</span></div>
      <small>Tenggat {time(item.dueAt)}</small>
      {canWrite && (item.status === "berjalan" || item.status === "jatuh_tempo") &&
        <div className="between">
          <button className="secondary" disabled={busy} onClick={() => {
            if (window.confirm("Tandai tugas ini selesai? Tugas yang selesai tidak bisa dibatalkan.")) {
              void task(async () => { await chronos.finishTask(item.runId); await refresh(); notify("Tugas sudah selesai."); });
            }
          }}>Tandai selesai</button>
          <Undo runId={item.runId} />
        </div>}
    </div>)}
  </section>;
}
