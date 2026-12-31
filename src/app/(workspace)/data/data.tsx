"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { UploadAnswer } from "@/lib/agent/events";
import type { UploadFiles } from "@/lib/data/upload";
import { chronos } from "@/lib/client/chronos";
import { WELCOME, WORRIES, type Worry } from "@/lib/agent/welcome";
import type { CsvName } from "@/lib/data/csv";
import { business, period, time } from "../_ui/format";
import { Confirm, Fact, Heading, Icon, Notice, Primary } from "../_ui/parts";
import { clearRuns, useDesk } from "../_ui/workspace";
import { isRoom, rooms } from "../ruang/session";
import { afterUpload, uploadStep } from "./guide";

const files = [
  ["penjualan", "Penjualan"], ["produk_bahan", "Resep dan bahan"], ["pembelian", "Pembelian"],
  ["biaya", "Biaya usaha"], ["limbah", "Limbah (opsional)"],
] as const;

function Report({ answer, show, destination }: { answer: UploadAnswer; show: () => void; destination: string }) {
  const { report, saved, reality } = answer;
  return <section className="panel stack" aria-live="polite">
    <h2>{saved ? "Data tersimpan" : "Periksa kembali data"}</h2>
    {report.problems.map((text, i) => <Notice error key={i}>{text}</Notice>)}
    <div className="facts">{report.files.map(item => <Fact key={item.file} title={files.find(([key]) => key === item.file)?.[1]}>
      {item.accepted} diterima · {item.rejected} ditolak · {item.duplicates} kembar
    </Fact>)}</div>
    {report.rejected.length > 0 && <details open={!saved}>
      <summary>Baris yang dilewati</summary>
      {report.rejected.map((line, i) => <p key={i}>{line.file} · baris {line.line} {line.column ?? ""} · {line.reason}</p>)}
    </details>}
    {report.warnings.map((text, i) => <p key={i}>{text}</p>)}
    {report.assumed.length > 0 && <><h3>Angka yang memakai perkiraan</h3><ul>{report.assumed.map((text, i) => <li key={i}>{text}</li>)}</ul></>}
    {reality && <Notice>{reality.message}</Notice>}
    {saved && <button className="primary" onClick={show}>{isRoom(destination) ? "Lanjut ke " + rooms[destination].title : "Buka ringkasan"}<span><Icon name="arrow" /></span></button>}
  </section>;
}

export function Data() {
  const { id, uploads, twin, open, busy, canWrite, task, notify, account, savedUpload, profile, newcomer, intro } = useDesk();
  const params = useSearchParams();
  const destination = params.get("module") ?? "";
  const [replaces, setReplaces] = useState(uploads.find(item => item.id === id)?.id ?? "");
  const previous = uploads.find(item => item.id === replaces);
  const [answer, setAnswer] = useState<UploadAnswer>();
  const router = useRouter();
  const [worry, setWorry] = useState<Worry>(() => WORRIES.find(item => item === params.get("worry")) ?? profile.worry ?? "tidak_tahu");
  const [chosen, setChosen] = useState<CsvName[]>([]);
  const [all, setAll] = useState(false);
  const [skipWaste, setSkipWaste] = useState(false);
  const [replacing, confirmReplace] = useState<FormData>();
  const [removing, remove] = useState<typeof uploads[number]>();
  const guide = uploadStep(worry, chosen, all, skipWaste);
  // What the owner told the agent belongs to the first shop they upload.
  const told = uploads.length ? null : intro;
  const details = all || guide.ready || !!answer;

  function show(id: string) {
    open(id, worry, newcomer ? profile.rules : undefined);
    router.push(afterUpload(destination, worry));
  }

  function save(form: FormData) {
    void task(async () => {
      const content: UploadFiles = {};
      for (const [key] of files) {
        const file = form.get(key) as File;
        if (file.name) content[key] = await file.text();
      }
      const result = await chronos.upload({
        info: { name: String(form.get("name")).trim(), businessType: String(form.get("type")).trim(),
          ...(form.get("capacity") && { capacityPerHour: Number(form.get("capacity")) }) },
        files: content, dropDuplicates: form.has("dedupe"), ...(replaces && { replaces }),
      });
      setAnswer(result);
      window.scrollTo({ top: 0 });
      if (result.saved && result.scenarioId) await savedUpload(result.scenarioId);
    });
  }

  return <>
    <Heading title="Data usaha" aside={<Link className="secondary" href="/beranda"><Icon name="back" />Beranda</Link>}>
      <span>{isRoom(destination) ? rooms[destination].title : business(twin.scenario)}</span><span>{uploads.length} dari 5 usaha tersimpan</span>
    </Heading>
    {canWrite && <div className="split">
      <div className="stack spaced">
        {answer && <Report answer={answer} show={() => show(answer.scenarioId!)} destination={destination} />}
        {!answer?.saved && <form className="panel stack" onSubmit={event => {
          event.preventDefault();
          if (!guide.ready || busy) return;
          const form = new FormData(event.currentTarget);
          if (files.reduce((size, [key]) => size + (form.get(key) as File).size, 0) > 2 * 1024 * 1024) {
            notify("Total ukuran file melebihi 2 MB. Kecilkan file lalu coba lagi.");
            return;
          }
          if (previous) confirmReplace(form);
          else save(form);
        }}>
          <div className="between"><h2>Unggah CSV</h2><small>{guide.files.filter(f => f.done && f.required).length} dari 4 berkas wajib dipilih</small></div>
          <p>Siapkan penjualan, resep, belanja bahan, dan biaya tetap. Catatan bahan terbuang opsional. Kami periksa semua berkas bersama saat kamu menekan Periksa dan simpan.</p>
          <fieldset className="stack" disabled={busy}>
          <label>{WELCOME.question}
            <select value={worry} onChange={e => { setWorry(e.target.value as Worry); setSkipWaste(false); }}>
              {WELCOME.worries.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <Notice>{guide.message}</Notice>
          <div className="facts upload-guide">
            {guide.files.map(({name: key, label, required, use, done}) => <div key={key} hidden={!guide.visible.includes(key)} className="upload-row">
              <div className="between"><label htmlFor={key}>{label}{!required && " (opsional)"}</label><a className="textlink" href={chronos.templateUrl(key)} download aria-label={"Unduh templat " + label}>Unduh templat</a></div>
              <small>{done ? "Dipilih · " : guide.next === key ? "Selanjutnya · " : ""}{use}</small>
              <input id={key} type="file" name={key} required={required && guide.visible.includes(key)} accept=".csv,text/csv" onChange={e => {
                const picked = !!e.target.files?.length;
                setChosen(old => [...old.filter(n => n !== key), ...(picked ? [key] : [])]);
              }} />
              {!required && !all && !done && !guide.ready && <button type="button" className="textlink" onClick={() => setSkipWaste(true)}>Lewati catatan ini <Icon name="next" /></button>}
            </div>)}
          </div>
          {!guide.ready && <div className="between">
            <button type="button" className="secondary" onClick={() => setAll(!all)}>{all ? "Pandu satu per satu" : "Unggah sekaligus"}</button>
            <button type="button" className="textlink" onClick={() => show(guide.exampleId)}>Belum punya data? Coba contoh <Icon name="next" /></button>
          </div>}
          <div className="stack upload-details" hidden={!details}>
            <label>Tujuan unggahan<select value={replaces} onChange={e => { setReplaces(e.target.value); setAnswer(undefined); }}>
              <option value="">Tambah usaha baru</option>
              {uploads.map(item => <option value={item.id} key={item.id}>Perbarui {item.name}</option>)}
            </select></label>
            <div className="pair" key={replaces}>
              <label>Nama usaha<input name="name" required={details} maxLength={60} defaultValue={previous?.name ?? told?.name} placeholder="Kedai Rina" /></label>
              <label>Jenis usaha<input name="type" required={details} maxLength={60} defaultValue={previous?.businessType} placeholder="Kedai kopi" /></label>
            </div>
            <label>Kapasitas per jam (opsional)<input name="capacity" type="number" inputMode="numeric" min={1} max={10000} defaultValue={told?.capacity} placeholder="Porsi yang bisa disajikan" /></label>
            <label className="check"><input type="checkbox" name="dedupe" />Abaikan baris kembar</label>
            <Notice>Nama produk, nama bahan, dan ringkasan angka dikirim ke penyedia AI. Nama bahan dipakai untuk mencari pemasok di web. Hindari data pribadi pelanggan.</Notice>
          </div>
          </fieldset>
          <Primary busy={busy} disabled={!guide.ready}>{busy ? "Memeriksa…" : "Periksa dan simpan"}</Primary>
        </form>}
      </div>
      <aside className="stack spaced">
        <section className="panel inspector stack">
          <h2>Sebelum mengunggah</h2>
          <p>Siapkan empat file wajib dengan penjualan minimal 28 hari. Pakai contoh CSV untuk melihat susunan kolom.</p>
          <ul><li>Total file maksimal 2 MB.</li><li>Maksimal 10.000 baris per file dan 100 produk atau bahan.</li><li>Pisahkan kolom dengan koma atau titik koma.</li></ul>
          {previous && <p>Periode terakhir {period(previous.current)}. Unggah periode yang lebih baru untuk membandingkan hasil dengan proyeksi.</p>}
        </section>
        {!answer?.saved && uploads.map(item => <section className="panel stack" key={item.id}>
          <h3>{item.name}</h3><p>{period(item.current)}</p><small>Disimpan {time(item.savedAt)}</small>
          <div className="between"><button className="textlink" disabled={busy} onClick={() => show(item.id)}>Buka usaha</button>
            <button className="textlink danger" disabled={busy} onClick={() => remove(item)}>Hapus</button>
          </div>
        </section>)}
      </aside>
    </div>}
    {!canWrite && <Notice>Hanya pemilik yang bisa mengelola berkas.</Notice>}
    {replacing && previous && <Confirm title={"Ganti data " + previous.name} action="Ya, ganti data" close={() => confirmReplace(undefined)} run={() => save(replacing)}>
      <p>Data lama diganti dengan berkas yang kamu pilih. Usulan dari data lama tidak bisa disetujui lagi.</p>
    </Confirm>}
    {removing && <Confirm title={"Hapus " + removing.name} action="Hapus usaha ini" danger close={() => remove(undefined)} run={() => void task(async () => {
      await chronos.deleteUpload(removing.id);
      clearRuns(removing.id, account);
      open(id === removing.id ? "S1" : id);
    })}><p>Data dan seluruh riwayat usaha ini akan dihapus. Tindakan ini tidak bisa dibatalkan.</p></Confirm>}
  </>;
}
