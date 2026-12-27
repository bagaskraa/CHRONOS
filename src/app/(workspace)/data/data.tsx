"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { UploadAnswer } from "@/lib/agent/events";
import type { UploadFiles } from "@/lib/data/upload";
import { chronos } from "@/lib/client/chronos";
import { guideUpload, WELCOME, type Worry } from "@/lib/agent/welcome";
import type { CsvName } from "@/lib/data/csv";
import { business, period, time } from "../_ui/format";
import { Fact, Heading, Icon, Notice, Primary } from "../_ui/parts";
import { clearRuns, useDesk } from "../_ui/workspace";

const files = [
  ["penjualan", "Penjualan"], ["produk_bahan", "Resep dan bahan"], ["pembelian", "Pembelian"],
  ["biaya", "Biaya usaha"], ["limbah", "Limbah (opsional)"],
] as const;

function Report({ answer, show }: { answer: UploadAnswer; show: () => void }) {
  const { report, saved, reality } = answer;
  return <section className="panel stack" aria-live="polite">
    <h2>{saved ? "Data tersimpan" : "Periksa kembali data"}</h2>
    {report.problems.map((text, i) => <Notice error key={i}>{text}</Notice>)}
    <div className="facts">{report.files.map(item => <Fact key={item.file} title={files.find(([key]) => key === item.file)?.[1]}>
      {item.accepted} diterima · {item.rejected} ditolak · {item.duplicates} kembar
    </Fact>)}</div>
    {report.rejected.length > 0 && <details>
      <summary>Baris yang dilewati</summary>
      {report.rejected.map((line, i) => <p key={i}>{line.file} · baris {line.line} {line.column ?? ""} · {line.reason}</p>)}
    </details>}
    {report.warnings.map((text, i) => <p key={i}>{text}</p>)}
    {report.assumed.length > 0 && <><h3>Angka yang memakai perkiraan</h3><ul>{report.assumed.map((text, i) => <li key={i}>{text}</li>)}</ul></>}
    {reality && <Notice>{reality.message}</Notice>}
    {saved && <button className="primary" onClick={show}>Buka ringkasan<span><Icon name="arrow" /></span></button>}
  </section>;
}

export function Data() {
  const { id, uploads, twin, open, busy, canWrite, task, notify, account, savedUpload } = useDesk();
  const [replaces, setReplaces] = useState(uploads.find(item => item.id === id)?.id ?? "");
  const previous = uploads.find(item => item.id === replaces);
  const [answer, setAnswer] = useState<UploadAnswer>();
  const router = useRouter();
  const [worry, setWorry] = useState<Worry>("tidak_tahu");
  const [chosen, setChosen] = useState<CsvName[]>([]);
  const guide = guideUpload(worry, chosen);

  function show(id: string) {
    open(id, worry);
    router.push("/twin");
  }

  return <>
    <Heading title="Data usaha" aside={<Link className="secondary" href="/twin"><Icon name="back" />Ringkasan</Link>}>
      <span>{business(twin.scenario)}</span><span>{uploads.length} dari 5 usaha tersimpan</span>
    </Heading>
    {canWrite && <div className="split">
      <div className="stack spaced">
        {answer && <Report answer={answer} show={() => show(answer.scenarioId!)} />}
        {!answer?.saved && <form className="panel stack" onSubmit={event => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const chosen = files.map(([key]) => [key, form.get(key) as File] as const);
          if (chosen.reduce((size, [,file]) => size + file.size, 0) > 2 * 1024 * 1024) {
            notify("Total ukuran file melebihi 2 MB. Kecilkan file lalu coba lagi.");
            return;
          }
          if (previous && !window.confirm("Ganti data " + previous.name + "? Usulan dari data lama tidak bisa disetujui lagi.")) return;
          void task(async () => {
            const content: UploadFiles = {};
            for (const [key, file] of chosen) if (file.name) content[key] = await file.text();
            const result = await chronos.upload({
              info: { name: String(form.get("name")).trim(), businessType: String(form.get("type")).trim(),
                ...(form.get("capacity") && { capacityPerHour: Number(form.get("capacity")) }) },
              files: content, dropDuplicates: form.has("dedupe"), ...(replaces && { replaces }),
            });
            setAnswer(result);
            window.scrollTo({ top: 0 });
            if (result.saved && result.scenarioId) await savedUpload(result.scenarioId);
          });
        }}>
          <h2>Unggah CSV</h2>
          <p>{WELCOME.message}</p>
          <label>{WELCOME.question}
            <select value={worry} onChange={e => setWorry(e.target.value as Worry)}>
              {WELCOME.worries.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <Notice>{guide.message}</Notice>
          {!chosen.length && <button type="button" className="textlink" disabled={busy} onClick={() => show(guide.exampleId)}>Lihat contoh {guide.exampleId} <Icon name="next" /></button>}
          <label>Tujuan unggahan<select value={replaces} onChange={e => { setReplaces(e.target.value); setAnswer(undefined); }}>
            <option value="">Tambah usaha baru</option>
            {uploads.map(item => <option value={item.id} key={item.id}>Perbarui {item.name}</option>)}
          </select></label>
          <div className="pair" key={replaces}>
            <label>Nama usaha<input name="name" required maxLength={60} defaultValue={previous?.name} placeholder="Kedai Rina" /></label>
            <label>Jenis usaha<input name="type" required maxLength={60} defaultValue={previous?.businessType} placeholder="Kedai kopi" /></label>
          </div>
          <label>Kapasitas per jam (opsional)<input name="capacity" type="number" inputMode="numeric" min={1} max={10000} placeholder="Porsi yang bisa disajikan" /></label>
          <div className="facts">
            {guide.files.map(({name: key, label, required, use, done}) => <div key={key} className="upload-row">
              <div className="between"><label htmlFor={key}>{label}{!required && " (opsional)"}</label><a className="textlink" href={chronos.templateUrl(key)} download>Unduh contoh</a></div>
              <small>{done ? "Dipilih · " : guide.next === key ? "Selanjutnya · " : ""}{use}</small>
              <input id={key} type="file" name={key} required={required} accept=".csv,text/csv" onChange={e => {
                const picked = !!e.target.files?.length;
                setChosen(old => [...old.filter(n => n !== key), ...(picked ? [key] : [])]);
              }} />
            </div>)}
          </div>
          <label className="check"><input type="checkbox" name="dedupe" />Abaikan baris kembar</label>
          <Notice>Nama produk, nama bahan, dan ringkasan angka dikirim ke penyedia AI. Nama bahan dipakai untuk mencari pemasok di web. Hindari data pribadi pelanggan.</Notice>
          <Primary disabled={busy || !guide.ready}>{busy ? "Memeriksa…" : "Periksa dan simpan"}</Primary>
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
            <button className="textlink danger" disabled={busy} onClick={() => {
              if (window.confirm("Hapus " + item.name + " beserta data dan seluruh riwayatnya? Tindakan ini tidak bisa dibatalkan.")) {
                void task(async () => {
                  await chronos.deleteUpload(item.id);
                  clearRuns(item.id, account);
                  open(id === item.id ? "S1" : id);
                });
              }
            }}>Hapus</button>
          </div>
        </section>)}
      </aside>
    </div>}
    {!canWrite && <Notice>Hanya pemilik yang bisa mengelola berkas.</Notice>}
  </>;
}
