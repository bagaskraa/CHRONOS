"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ProposedAction } from "@/lib/agent/types";
import { chronos } from "@/lib/client/chronos";
import { actionName, label, money, num, time } from "./format";
import { Currency, Fact, Icon, Modal, Notice, Primary } from "./parts";
import { useDesk } from "./workspace";

function Impact({ action: a }: { action: ProposedAction }) {
  if (a.type === "pesan_sampel") return <>
    <div className="facts">
      <Fact title="Pemasok tiruan">{a.supplierName}</Fact>
      <Fact title="Jumlah">{num(a.quantity)} {a.unit} {a.ingredient}</Fact>
      <Fact title={a.shippingKnown ? "Biaya termasuk ongkir" : "Biaya di luar ongkir"}>{money(a.cost)}</Fact>
      <Fact title="Batas termasuk ongkir">{money(a.maxCost)}</Fact>
    </div>
    {!a.shippingKnown && <Notice>Ongkir belum diketahui.</Notice>}
    <p>Pesanan demo bisa dibatalkan selama diproses, maksimal 24 jam. Email hanya ditujukan ke kotak masuk tim jika layanan aktif. Email terkirim tidak bisa ditarik.</p>
  </>;
  if (a.type === "jadwalkan_tugas") return <p>Tugas untuk tim selama {a.days} hari. Tanpa biaya. Bisa dibatalkan sampai ditandai selesai.</p>;
  return <>
    {a.type === "aktifkan_promo" && a.offer && <div className="facts">
      <Fact title="Produk">{a.offer.products.join(" + ")}</Fact>
      <Fact title="Harga baru">{money(a.offer.price)}</Fact>
      {a.offer.hours && <Fact title="Jam berlaku">{a.offer.hours.start}.00 – {a.offer.hours.end}.00</Fact>}
    </div>}
    <p>Etalase demo langsung berubah tanpa biaya eksekusi. Perubahan bisa dikembalikan. Transaksi yang sudah tercatat tetap ada.</p>
  </>;
}

function Execution() {
  const { view, entry, busy, canWrite, task, decision, refresh } = useDesk();
  const [retry, setRetry] = useState(false);
  const e = view?.execution;
  useEffect(() => {
    if (e?.status !== "executing") return;
    const timer = setTimeout(() => setRetry(true), 60_000);
    return () => clearTimeout(timer);
  }, [e?.status]);
  if (!view || (view.status !== "approved" && view.status !== "reverted")) return null;
  const id = view.run.id;
  const mayRetry = !e || (!e.problem && (e.status === "failed" || e.status === "unknown" || (e.status === "executing" && retry)));
  return <div className="stack tight breakdown">
    <h3>Hasil eksekusi</h3>
    <p>{e?.problem ? "Sudah aktif. Tidak ada perubahan tambahan." : e ? label(e.status) : "Sudah disetujui. Penyimpanan belum merespons."}</p>
    {e?.order && <div className="facts">
      <Fact title="Pemasok tiruan">{e.order.number}</Fact>
      <Fact title={label(e.order.status)}>{money(e.order.cost)}</Fact>
    </div>}
    {e?.task && <p>{label(e.task.status)} · Tenggat {time(e.task.dueAt)}</p>}
    {e?.catalogVersion != null && <Link href="/etalase" className="textlink">Lihat katalog versi {e.catalogVersion}<Icon name="next" /></Link>}
    {e?.email && <div className="facts">
      <Fact title="Email ke tim">{e.email.status === "tidak_diatur" ? "Layanan belum diatur" : label(e.email.status)}</Fact>
      {e.email.id && <small>ID email · {e.email.id}</small>}
      {e.email.delivery && <p>{e.email.delivery.status === "terpental" ? "Email tidak sampai" : label(e.email.delivery.status)} · {time(e.email.delivery.at)}</p>}
    </div>}
    {canWrite && e?.status !== "reverted" && entry?.contact && (["whatsapp","email"] as const).map(channel => {
      const href = entry.contact?.[channel];
      if (!href || !(channel === "whatsapp" ? /^https:\/\/wa\.me\// : /^mailto:/).test(href)) return null;
      return <a key={channel} className="textlink" href={href} target="_blank" rel="noreferrer"
        onClick={() => void task(async () => { await chronos.contactOpened(id, channel); await refresh(); })}>
        Buka draf {channel === "email" ? "email" : "WhatsApp"}<Icon name="launch" size={14} /></a>;
    })}
    {canWrite && mayRetry && <button className="secondary" disabled={busy} onClick={() => void task(async () => decision(id, await chronos.execute(id)))}>Coba eksekusi lagi</button>}
  </div>;
}

function SampleControls({ action }: { action: Extract<ProposedAction, { type: "pesan_sampel" }> }) {
  const { view, task, busy, remember, notify, twin } = useDesk();
  if (!view) return null;
  const { id, rules } = view.run;
  return <>
    <details><summary>Ubah batas biaya</summary>
      <form className="stack tight" onSubmit={event => {
        event.preventDefault();
        const max = Number(new FormData(event.currentTarget).get("budget"));
        void task(async () => {
          const next = await chronos.changeBudget(id, max);
          await remember(next.runId, next.approval, actionName(next.proposal.action), id);
          notify("Batas diperbarui. Tinjau kembali usulan sebelum menyetujui.");
        });
      }}>
        <Currency title="Batas termasuk ongkir" name="budget" value={action.maxCost} min={action.cost} max={Math.min(rules.maxSpendPerAction, rules.maxSpendPerMonth)} />
        <button className="secondary" disabled={busy}>Perbarui usulan</button>
      </form>
    </details>
    {"seed" in twin.dataCard && <details><summary>Uji perubahan harga pemasok</summary>
      <form className="stack tight" onSubmit={event => {
        event.preventDefault();
        const pct = Number(new FormData(event.currentTarget).get("percent"));
        void task(async () => {
          const next = await chronos.moveSupplierPrice(id, pct);
          notify("Harga demo berubah menjadi " + money(next.price) + ". Sistem akan memeriksa batas saat disetujui.");
        });
      }}>
        <label>Perubahan harga demo (%)<input required type="number" name="percent" min={-50} max={100} defaultValue={20} /></label>
        <button className="secondary" disabled={busy}>Ubah harga demo</button>
      </form>
    </details>}
  </>;
}

export function ProposalCard({ control = false }: { control?: boolean }) {
  const { view, latest, task, decision, approval, busy, canWrite, stream, refresh, expired, outdated } = useDesk();
  const [confirm, setConfirm] = useState(false);
  if (!view || view.run.result.status !== "usulan_siap") return null;
  const { id, result: { proposal: p } } = view.run;
  const pending = view.status === "pending_approval";
  function decide(yes: boolean) {
    if (!approval) return;
    setConfirm(false);
    void task(async () => decision(id, await chronos.decide(id, approval, yes)));
  }
  return <section className="panel inspector stack">
    <div className="between"><span className="tag">{pending && (outdated || expired) ? "Tidak berlaku" : view.status && label(view.status)}</span>
      <button disabled={busy} className="icon" aria-label="Perbarui status" onClick={() => void task(() => refresh())}><Icon name="undo" /></button>
    </div>
    <h2>{actionName(p.action)}</h2>
    <Impact action={p.action} />
    {p.branchName && <p><b>Strategi {p.branchName}</b> · {p.reason}</p>}
    {!p.branchName && <p>{p.reason}</p>}
    {p.profit && <small>Proyeksi {money(p.profit.base)} berlaku untuk seluruh strategi. Persetujuan ini hanya menjalankan satu tindakan.</small>}
    {canWrite && pending && approval && <>
      {p.action.type === "pesan_sampel" && <SampleControls action={p.action} />}
      <div className="stack tight bottom">
        <small>Berlaku sampai {time(approval.expiresAt)}</small>
        <button className="primary" disabled={busy} onClick={() => setConfirm(true)}>Tinjau persetujuan<span><Icon name="arrow" /></span></button>
        <button className="secondary" disabled={busy} onClick={() => decide(false)}>Tolak usulan</button>
      </div>
      {confirm && <Modal title={actionName(p.action)} close={() => setConfirm(false)}>
        <Impact action={p.action} />
        <form onSubmit={event => { event.preventDefault(); decide(true); }}><Primary disabled={busy}>Setujui dan jalankan</Primary></form>
        <button className="secondary" onClick={() => setConfirm(false)}>Kembali</button>
      </Modal>}
    </>}
    {pending && canWrite && !approval && <Notice>{outdated || expired ? "Uji strategi lagi untuk membuat usulan baru." : "Buka tab asal untuk menyetujui atau jalankan simulasi baru."}</Notice>}
    {!outdated && view.status === "rejected" && canWrite && <button className="secondary" disabled={busy} onClick={() =>
      void stream((emit, signal) => chronos.askForAnother(latest?.run.id ?? id, emit, signal), "revise")}>Minta alternatif</button>}
    <Execution key={id} />
    {!pending && <Link className="textlink" href={control ? "/keputusan" : "/kontrol"}>{control ? "Lihat simulasi" : "Buka pusat kendali"}<Icon name="next" size={16} /></Link>}
  </section>;
}
