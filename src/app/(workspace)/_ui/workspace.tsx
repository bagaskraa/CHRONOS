"use client";

import { createContext, useCallback, useContext, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Approval, StreamEvent } from "@/lib/agent/events";
import type { Worry } from "@/lib/agent/welcome";
import { chronos, ChronosError, type DecisionAnswer, type Done, type Profile } from "@/lib/client/chronos";
import { sameAccount } from "../beranda/entry";
import { replacedProposal, rooms } from "../ruang/session";
import { actionName } from "./format";
import { Notice } from "./parts";

export function errorText(error: unknown) {
  return error instanceof ChronosError ? error.message : "Koneksi terputus. Periksa jaringan lalu coba lagi.";
}

async function directory() {
  const [account, { scenarios }, { uploads }] = await Promise.all([chronos.me(), chronos.scenarios(), chronos.uploads()]);
  return { account, scenarios, uploads };
}

type Directory = Awaited<ReturnType<typeof directory>>;
type Scope = Directory & { id: string; worry?: Worry; open: (id?: string, worry?: Worry) => void };
type Contact = Extract<DecisionAnswer, { status: "approved" }>["contact"];
type Entry = {
  id: string; title: string; at: string; source?: string; snapshot?: string;
  approval?: Approval | null; contact?: Contact;
  cancellation?: Extract<DecisionAnswer, { status: "dibatalkan_aturan" }>;
};
type Flow = (onEvent: (e: StreamEvent) => void, signal: AbortSignal) => Promise<Done>;

const storageKey = (id: string, account: Directory["account"]) =>
  ["chronos", "runs", account.email ?? "demo", account.role, id].join(":");
export function clearRuns(id: string, account: Directory["account"]) {
  sessionStorage.removeItem(storageKey(id, account));
}

function getEntries(id: string, account: Directory["account"]): Entry[] {
  try {
    const items = JSON.parse(sessionStorage.getItem(storageKey(id, account)) || "[]");
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

// Replies can refer back to a proposal. Only the original proposal ID may be used to decide.
async function analysis(id: string, scenarioId: string, entries: Entry[], saved?: Awaited<ReturnType<typeof chronos.read>>) {
  const latest = saved ?? await chronos.read(id);
  const proposalId = latest.run.followUp?.proposalId;
  const view = proposalId && latest.run.result.status !== "usulan_siap" ? await chronos.read(proposalId) : latest;
  if ([view, latest].some(v => v.run.scenarioId !== scenarioId)) throw new Error("Skenario berbeda");
  const source = entries.find(e => e.id === view.run.id)?.source;
  const steps = [...view.run.steps];
  // Revisions reuse the original investigation instead of running the supplier search again.
  if (source && source !== view.run.id && !steps.some(s => s.tool === "investigate_margin")) {
    const prior = await chronos.read(source).catch(() => null);
    if (prior?.run.scenarioId === scenarioId) {
      steps.unshift(...prior.run.steps.filter(s => s.tool === "investigate_margin" || s.tool === "search_suppliers"));
    }
  }
  return { latest, view, evidence: steps };
}

async function businessData(id: string) {
  const [twin, shop, monitor, quota, history] = await Promise.all([
    chronos.twin(id), chronos.shop(id), chronos.monitor(id), chronos.quota(), chronos.sessions(id),
  ]);
  return { twin, shop, monitor, quota, ...history };
}

type Data = Awaited<ReturnType<typeof businessData>>;
type Selection = Awaited<ReturnType<typeof analysis>>;
type Startup = { data: Data; selection: Selection | null; entries: Entry[] };

async function loadBusiness(id: string, account: Directory["account"]): Promise<Startup> {
  const data = await businessData(id);
  const entries = getEntries(id, account);
  while (entries.length) {
    try {
      return { data, entries, selection: await analysis(entries[0].id, id, entries) };
    } catch (e) {
      if (!(e instanceof ChronosError && e.status === 404)) throw e;
      entries.shift();
    }
  }
  return { data, entries, selection: null };
}

function useControls(scope: Scope, initial: Startup) {
  const { id, account } = scope;
  const router = useRouter();
  const path = usePathname();
  const [noticePath, setNoticePath] = useState(path);
  const [uploads, setUploads] = useState(scope.uploads);
  const [data, setData] = useState(initial.data);
  const reloadSessions = useCallback(async () => {
    const history = await chronos.sessions(id);
    setData(old => ({...old, ...history}));
  }, [id]);
  async function saveProfile(changes: Profile) {
    const { profile } = await chronos.saveProfile(id, changes);
    setData(old => ({...old, profile}));
  }
  const [selection, setSelection] = useState(initial.selection);
  const [entries, setEntries] = useState(initial.entries);
  const [events, setEvents] = useState<StreamEvent[]>([]);
  const [unsaved, setUnsaved] = useState<Done | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), [path]);
  const [running, setRunning] = useState(false);
  const canWrite = account.role === "owner";
  const view = selection?.view;
  const latest = selection?.latest;
  const entry = entries.find(item => item.id === view?.run.id);
  const original = view?.run.dataSnapshotId ?? entry?.snapshot ?? view?.run.snapshotId;
  const outdated = !!original && original !== data.twin.snapshotId;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);
  const expired = !!view?.expiresAt && Date.parse(view.expiresAt) <= now;
  const waiting = entries.filter(e => e.approval && Date.parse(e.approval.expiresAt) > now && e.snapshot === data.twin.snapshotId);
  // The server can remind another tab, but the token stays in the original tab.
  const reminders = data.sessions.flatMap(s => s.status === "pending_approval" && s.proposalId &&
    s.snapshot === data.twin.snapshotId && s.expiresAt && Date.parse(s.expiresAt) > now
    ? [{ id: s.proposalId, title: s.title }] : []);
  const approval = !outdated && !expired && view?.status === "pending_approval" && entry?.approval?.proposalHash === view.run.proposalHash
    ? entry?.approval : null;

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 7000);
    return () => clearTimeout(timer);
  }, [message]);

  function save(next: Entry[]) {
    setEntries(next);
    sessionStorage.setItem(storageKey(id, account), JSON.stringify(next));
  }

  // A synchronous lock also catches a second click before React disables the button.
  async function task(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNoticePath(path);
    setMessage("");
    setError("");
    try {
      await fn();
      return true;
    } catch (e) {
      if (e instanceof ChronosError && ["sudah_diputuskan", "sudah_diganti", "data_berubah", "kedaluwarsa"].includes(e.code)) {
        await refresh().catch(() => undefined);
      }
      setError(e instanceof DOMException && e.name === "AbortError" ? "Analisis dihentikan." : errorText(e));
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function read(runId: string, index = entries) {
    const result = await analysis(runId, id, index);
    setSelection(result);
    setUnsaved(null);
    return result;
  }

  async function refresh(runId = latest?.run.id) {
    const [next, selected] = await Promise.all([businessData(id), runId ? read(runId) : null]);
    if (selected && selected.view.status !== "pending_approval" && entries.some(e => e.id === selected.view.run.id && e.approval)) {
      save(entries.map(e => e.id === selected.view.run.id ? { ...e, approval: null } : e));
    }
    setData(next);
  }

  const verifyAccount = useEffectEvent(async (signal: AbortSignal) => {
    try {
      const current = await chronos.me();
      if (signal.aborted) return;
      if (!sameAccount(account, current)) {
        abort.current?.abort();
        clearRuns(id, account);
        scope.open();
        router.replace("/beranda");
        return;
      }
      if (path === "/beranda" && !lock.current) void task(() => refresh(""));
    } catch (error) {
      if (!signal.aborted) { setNoticePath(path); setError(errorText(error)); }
    }
  });
  useEffect(() => {
    const controller = new AbortController();
    const check = () => void verifyAccount(controller.signal);
    window.addEventListener("focus", check);
    return () => { controller.abort(); window.removeEventListener("focus", check); };
  }, []);

  async function savedUpload(uploadId: string) {
    clearRuns(uploadId, account);
    if (uploadId === id) {
      setSelection(null);
      setEntries([]);
      setUnsaved(null);
      await refresh("");
    }
    setUploads((await chronos.uploads()).uploads);
  }

  async function remember(runId: string, token: Approval | null, title: string) {
    const pending = { id: runId, title, at: new Date().toISOString(), approval: token, snapshot: data.twin.snapshotId };
    const previous = entries.filter(e => e.id !== runId);
    // Persist the single-use credential before fetching the server's audit log.
    save([pending, ...previous]);
    const latest = await chronos.read(runId);
    const replaced = replacedProposal(latest.run);
    const source = entries.find(e => e.id === replaced)?.source ?? replaced;
    const heading = latest.run.module && !token ? rooms[latest.run.module].title : title;
    const next = [{ ...pending, title:heading, source, at:latest.run.createdAt },
      ...previous.map(e => e.id === replaced ? {...e,approval:null} : e)];
    save(next);
    const result = await analysis(runId, id, next, latest);
    setSelection(result);
    setUnsaved(null);
    await reloadSessions();
  }

  function stream(flow: Flow, kind: "start" | "revise" | "ask", destination?: (runId: string) => string) {
    const origin = location.href;
    return task(async () => {
      const controller = new AbortController();
      abort.current = controller;
      setEvents([]);
      setRunning(true);
      try {
        const done = await flow(event => {
          if (event.type === "mode" || event.type === "run") setEvents([event]);
          else if (event.type !== "done") setEvents(old => [...old, event]);
        }, controller.signal);
        if (!done.saved) {
          setUnsaved(done);
          setSelection(null);
        } else {
          const result = done.result;
          const title = result.status === "usulan_siap" ? actionName(result.proposal.action) : kind === "ask" ? "Pesan lanjutan" : "Analisis laba";
          await remember(done.runId, done.approval, title);
        }
        if (location.href === origin) {
          if (destination && done.saved) router.replace(destination(done.runId));
          else router.push("/keputusan");
        }
        if (path === "/keputusan") window.scrollTo({ top: 0 });
        const quota = await chronos.quota();
        setData(old => ({ ...old, quota }));
      } finally {
        abort.current = null;
        setRunning(false);
      }
    });
  }

  async function decision(runId: string, answer: DecisionAnswer) {
    let token: Approval | null = null;
    let contact: Contact = null;
    switch (answer.status) {
      case "perlu_persetujuan_baru":
        token = answer.approval;
        setMessage("Harga berubah. Periksa lagi biaya baru sebelum menyetujui. Belum ada pesanan.");
        break;
      case "dibatalkan_aturan":
        contact = answer.contact ?? null;
        setMessage("Tindakan dibatalkan karena melanggar aturan. " + answer.violations.join(" "));
        break;
      case "approved":
        contact = answer.contact;
        setMessage("Persetujuan tercatat. Periksa hasil pelaksanaan di bawah.");
        break;
      case "rejected":
        setMessage("Usulan ditolak. Kamu bisa meminta alternatif.");
    }
    const cancellation = answer.status === "dibatalkan_aturan" ? answer : undefined;
    const next = entries.map(e => e.id === runId ? { ...e, approval: token, contact, cancellation } : e);
    save(next);
    const [updated] = await Promise.all([businessData(id), read(latest?.run.id ?? runId, next)]);
    setData(updated);
  }

  function review(runId: string, destination?: string) {
    return task(async () => {
      await read(runId);
      if (destination) router.push(destination);
    });
  }

  function reset() {
    return task(async () => {
      await chronos.reset(id);
      clearRuns(id, account);
      setEntries([]);
      setSelection(null);
      setUnsaved(null);
      await refresh("");
      setMessage("Riwayat dan perubahan usaha ini sudah diatur ulang.");
    });
  }

  return {
    ...scope, ...data, uploads, savedUpload, entry, entries, view, latest, approval, outdated, evidence: selection?.evidence,
    expired, waiting, reminders, events, busy, running, unsaved, canWrite, error: noticePath === path ? error : "", message: noticePath === path ? message : "",
    task, stream, decision, remember, review, refresh, reset, saveProfile, reloadSessions, stop: () => abort.current?.abort(),
    notify: (text: string) => { setNoticePath(path); setMessage(text); }, dismiss: () => { setError(""); setMessage(""); },
  };
}

type Controls = ReturnType<typeof useControls>;
const Context = createContext<Controls | null>(null);

export function useReady() {
  return useContext(Context) !== null;
}

export function useDesk() {
  const desk = useContext(Context);
  if (!desk) throw new Error("Workspace is not mounted");
  return desk;
}

function Ready({ scope, initial, children }: { scope: Scope; initial: Startup; children: ReactNode }) {
  const controls = useControls(scope, initial);
  return <Context.Provider value={controls}>{children}</Context.Provider>;
}

function Loading({ error, retry }: { error?: string; retry: () => void }) {
  return <div className="loading stack" role="status">
    {error ? <><Notice error>{error}</Notice><button className="secondary" onClick={retry}>Coba lagi</button></>
      : <><span className="spinner" /> Membuka data usaha…</>}
  </div>;
}

export function Workspace({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState<{ scope: Directory; initial: Startup } | null>(null);
  const [error, setError] = useState("");
  const [request, setRequest] = useState<{ id?: string; worry?: Worry }>({});
  const open = (id?: string, worry?: Worry) => { setReady(null); setError(""); setRequest({ id, worry }); };

  useEffect(() => {
    let active = true;
    async function load() {
      const scope = await directory();
      const preferred = request.id || (await chronos.lastScenario()).scenarioId;
      const id = [...scope.uploads, ...scope.scenarios].find(s => s.id === preferred)?.id || "S1";
      if (request.id === id && scope.account.role === "owner" && active) {
        await chronos.saveProfile(id, { started: true, ...(request.worry && { worry: request.worry }) });
      }
      const initial = await loadBusiness(id, scope.account);
      if (active) {
        setReady({ scope, initial });
      }
    }
    load().catch(e => { if (active) setError(errorText(e)); });
    return () => { active = false; };
  }, [request]);

  // Keep every page in the prerendered route tree while its data is loading.
  if (!ready) return <><Loading error={error} retry={() => open()} />{children}</>;
  const id = ready.initial.data.twin.scenario.id;
  return <Ready key={id} scope={{ ...ready.scope, id, open, worry: request.worry ?? ready.initial.data.profile.worry }} initial={ready.initial}>{children}</Ready>;
}
