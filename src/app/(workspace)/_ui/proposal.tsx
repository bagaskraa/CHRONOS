"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ProposedAction } from "@/lib/agent/types";
import type { Range } from "@/lib/domain/types";
import { chronos } from "@/lib/client/chronos";
import { actionName, amountIn, label, money, num, range, time } from "./format";
import { Currency, Fact, Icon, Modal, Notice, Primary } from "./parts";
import { useDesk } from "./workspace";

function Impact({ action: a }: { action: ProposedAction }) {
  const { view } = useDesk();
  const fromWeb = a.type === "pesan_sampel" && !!view?.run.result.offers.find(o => o.id === a.supplierId)?.source;
  if (a.type === "pesan_sampel") return <>
    <div className="facts">
      <Fact title={fromWeb ? "Pemasok dari web" : "Pemasok tiruan"}>{a.supplierName}</Fact>
      <Fact title="Jumlah">{num(a.quantity)} {a.unit} {a.ingredient}</Fact>
      <Fact title={a.shippingKnown ? "Biaya termasuk ongkir" : "Biaya di luar ongkir"}>{money(a.cost)}</Fact>
      <Fact title="Batas termasuk ongkir">{money(a.maxCost)}</Fact>
    </div>
    {!a.shippingKnown && <Notice>Ongkir belum diketahui.</Notice>}
    {fromWeb && <Notice>Stok asli belum dicek. Pesanan dicatat di sistem demo dan tidak dikirim ke {a.supplierName}. Hubungi mereka sendiri setelah kamu setuju.</Notice>}
  </>;
  if (a.type === "jadwalkan_tugas") return <p>Tugas untuk tim selama {a.days} hari. Tanpa biaya.</p>;
  if (a.type === "aktifkan_promo" && a.offer) return <div className="facts">
    <Fact title="Produk">{a.offer.products.join(" + ")}</Fact>
    <Fact title="Harga baru">{money(a.offer.price)}</Fact>
    {a.offer.hours && <Fact title="Jam berlaku">{a.offer.hours.start}.00 – {a.offer.hours.end}.00</Fact>}
  </div>;
  return null;
}

/** What approval sets in motion, and how much of it can be taken back. */
function consequence(type: ProposedAction["type"]) {
  switch (type) {
    case "pesan_sampel": return "Pesanan demo bisa dibatalkan selama diproses, maksimal 24 jam. Email hanya ditujukan ke kotak masuk tim jika layanan aktif. Email terkirim tidak bisa ditarik.";
    case "jadwalkan_tugas": return "Tugas bisa dibatalkan sampai ditandai selesai.";
    default: return "Etalase demo langsung berubah tanpa biaya eksekusi. Perubahan bisa dikembalikan. Transaksi yang sudah tercatat tetap ada.";
  }
}

const scope = (profit: Range) => "Proyeksi " + money(profit.base) + (profit.low === profit.high ? "" : " (bisa antara " + range(profit) + ")") + " berlaku untuk seluruh strategi. Persetujuan ini hanya menjalankan satu tindakan.";

/** The last look before anything runs. The card and the agent's steps both open it. */
export function Review({ primary = false }: { primary?: boolean }) {
  const { view, approval, busy, canWrite, task, decision } = useDesk();
  const [open, setOpen] = useState(false);
  if (!canWrite || !approval || view?.run.result.status !== "usulan_siap") return null;
  const { id, result: { proposal: p } } = view.run;
  return <>
    <button className={primary ? "primary" : "secondary"} disabled={busy} onClick={() => setOpen(true)}>
      Tinjau persetujuan{primary && <span><Icon name="arrow" /></span>}
    </button>
    {open && <Modal title={actionName(p.action)} close={() => setOpen(false)}>
      <Impact action={p.action} />
      {p.profit && <p>{scope(p.profit)}</p>}
      <p>{consequence(p.action.type)}</p>
      <form className="stack" onSubmit={event => {
        event.preventDefault();
        setOpen(false);
        void task(async () => decision(id, await chronos.decide(id, approval, true)));
      }}><Primary busy={busy}>Setujui dan jalankan</Primary></form>
      <button className="secondary" onClick={() => setOpen(false)}>Kembali</button>
    </Modal>}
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
  const cancelled = entry?.cancellation;
  if (!view || (!cancelled && view.status !== "approved" && view.status !== "reverted")) return null;
  const id = view.run.id;
  const mayRetry = view.status === "approved" && !e?.order && !e?.problem && (!e || e.status === "failed" || e.status === "unknown" || (e.status === "executing" && retry));
  return <div className="stack tight breakdown">
    <h3>Hasil eksekusi</h3>
    {cancelled ? <>
      <Notice>Tindakan dibatalkan. {cancelled.violations.join(" ")}</Notice>
      {!!cancelled.alternatives?.length && <p>Alternatif · {cancelled.alternatives.join(", ")}. Pemasok lain perlu usulan dan persetujuan baru.</p>}
      <Link href="/keputusan?target" className="textlink">Uji strategi baru</Link>
    </> : !e?.task && <p>{e?.problem ? "Sudah aktif. Tidak ada perubahan tambahan." : e ? label(e.status) : "Sudah disetujui. Penyimpanan belum merespons."}</p>}
    {e?.order && <div className="facts">
      <Fact title="Pemasok tiruan">{e.order.number}</Fact>
      <Fact title={label(e.order.status)}>{money(e.order.cost)}</Fact>
      {!e.email && <small>Hasil pengiriman email belum tersedia. Gunakan Perbarui status untuk memeriksa lagi.</small>}
    </div>}
    {e?.task && <p>{label(e.task.status)} · Tenggat {time(e.task.dueAt)}</p>}
    {e?.catalogVersion != null && <Link href="/etalase" className="textlink">Lihat katalog versi {e.catalogVersion}<Icon name="next" /></Link>}
    {e?.email && <div className="facts">
      <Fact title="Email ke tim">{label(e.email.status)}</Fact>
      {e.email.id && <small>ID email · {e.email.id}</small>}
      {e.email.status === "tidak_pasti" && <p>Tunggu konfirmasi layanan dan periksa kotak masuk tim. Jangan kirim ulang secara manual.</p>}
      {e.email.delivery && <p>{e.email.delivery.status === "terpental" ? "Email tidak sampai" : label(e.email.delivery.status)} · {time(e.email.delivery.at)}</p>}
    </div>}
    {canWrite && e?.status !== "reverted" && entry?.contact && (["whatsapp","email"] as const).map(channel => {
      const href = entry.contact?.[channel];
      if (!href || !(channel === "whatsapp" ? /^https:\/\/wa\.me\// : /^mailto:/).test(href)) return null;
      return <a key={channel} className="textlink" href={href} target="_blank" rel="noreferrer"
        onClick={() => void task(async () => { await chronos.contactOpened(id, channel); await refresh(); })}>
        Buka draf {channel === "email" ? "email" : "WhatsApp"}<Icon name="launch" size={14} /></a>;
    })}
    {canWrite && mayRetry && <button className="secondary" disabled={busy} onClick={() => void task(async () => {
      const current = await chronos.read(id);
      const result = current.execution;
      if (current.status !== "approved" || result?.order || result?.problem || result?.status === "executed" || result?.status === "reverted") {
        await refresh();
        return;
      }
      await decision(id, await chronos.execute(id));
    })}>Periksa dan coba eksekusi lagi</button>}
  </div>;
}

function SampleControls({ action }: { action: Extract<ProposedAction, { type: "pesan_sampel" }> }) {
  const { view, task, busy, remember, notify, twin } = useDesk();
  if (!view) return null;
  const { id, rules } = view.run;
  const simulated = "seed" in twin.dataCard && !view.run.result.offers.find(o => o.id === action.supplierId)?.source;
  return <>
    <details><summary>Ubah batas biaya</summary>
      <form className="stack tight" onSubmit={event => {
        event.preventDefault();
        const max = amountIn(new FormData(event.currentTarget), "budget");
        void task(async () => {
          const next = await chronos.changeBudget(id, max);
          await remember(next.runId, next.approval, actionName(next.proposal.action));
          notify("Batas diperbarui. Tinjau kembali usulan sebelum menyetujui.");
        });
      }}>
        <Currency title="Batas termasuk ongkir" name="budget" value={action.maxCost} min={action.cost} max={Math.min(rules.maxSpendPerAction, rules.maxSpendPerMonth)} />
        <button className="secondary" disabled={busy}>Perbarui usulan</button>
      </form>
    </details>
    {simulated && <details><summary>Uji stok pemasok</summary>
      <form className="stack tight" onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const stock = form.get("stock");
        void task(async () => {
          const result = await chronos.moveSupplierStock(id, form.has("active"), stock ? Number(stock) : null);
          notify(!result.active ? "Pemasok demo dinonaktifkan." : result.availableMl === null ? "Stok demo belum diketahui." : "Stok demo diatur ke " + num(result.availableMl) + " ml.");
        });
      }}>
        <label className="check"><input name="active" type="checkbox" defaultChecked />Pemasok aktif</label>
        <label>Stok simulasi (ml)<input name="stock" type="number" min={0} placeholder="Belum diketahui" /></label>
        <small>Kosongkan jika stok belum diketahui. Persetujuan akan memeriksa ketersediaan sampel.</small>
        <button className="secondary" disabled={busy}>Ubah stok demo</button>
      </form>
    </details>}
    {simulated && <details><summary>Uji perubahan harga pemasok</summary>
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
  const { view, latest, task, decision, approval, busy, canWrite, stream, refresh, expired, outdated, sessions } = useDesk();
  if (!view || view.run.result.status !== "usulan_siap") return null;
  const { id, result: { proposal: p } } = view.run;
  const pending = view.status === "pending_approval";
  const over = pending && (outdated || expired);
  return <section className="panel inspector stack">
    <div className="between"><span className="tag">{over ? "Tidak berlaku" : view.status && label(view.status)}</span>
      <button disabled={busy} className="icon" aria-label="Perbarui status" onClick={() => void task(() => refresh())}><Icon name="undo" /></button>
    </div>
    <h2>{actionName(p.action)}</h2>
    <Execution key={id} />
    <p>{p.branchName && <><b>Strategi {p.branchName}</b> · </>}{p.reason}</p>
    <Impact action={p.action} />
    {p.profit && <small>{scope(p.profit)}</small>}
    {canWrite && pending && approval && <div className="stack tight decide">
      <Review primary />
      <button className="secondary" disabled={busy} onClick={() => void task(async () => decision(id, await chronos.decide(id, approval, false)))}>Tolak usulan</button>
      <small>Berlaku sampai {time(approval.expiresAt)}</small>
    </div>}
    {pending && canWrite && !approval && <Notice>{over ? "Waktu atau data usulan ini sudah lewat. " : "Buka tab asal untuk menyetujui atau jalankan simulasi baru. "}
      <Link className="textlink" href="/keputusan?target">Uji strategi lagi</Link></Notice>}
    {!outdated && view.status === "rejected" && canWrite && <button className="secondary" disabled={busy} onClick={() =>
      void stream((emit, signal) => chronos.askForAnother(latest?.run.id ?? id, emit, signal), "revise")}>Minta alternatif</button>}
    {pending && !over && <small>{consequence(p.action.type)}</small>}
    {sessions.filter(s => s.module === "domino" && s.sourceId === id).map(s =>
      <Link className="textlink start" key={s.id} href={"/ruang/domino?run="+encodeURIComponent(s.id)}>Uji risiko terkait · {time(s.at)}</Link>)}
    {canWrite && pending && approval && p.action.type === "pesan_sampel" && <SampleControls action={p.action} />}
    {!pending && <Link className="textlink start" href={control ? "/keputusan" : "/kontrol"}>{control ? "Lihat simulasi" : "Buka pusat kendali"}<Icon name="next" size={16} /></Link>}
  </section>;
}
