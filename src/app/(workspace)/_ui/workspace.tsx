"use client";

import { createContext, useCallback, useContext, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Approval, StreamEvent } from "@/lib/agent/events";
import type { Worry } from "@/lib/agent/welcome";
import { chronos, ChronosError, type DecisionAnswer, type Done, type Profile, type RunView } from "@/lib/client/chronos";
import type { OwnerRules } from "@/lib/policy/echo";
import { sameAccount, shouldWelcome } from "../beranda/entry";
import type { Intro } from "../beranda/intro";
import { isStrategy, replacedProposal, rooms } from "../ruang/session";
import { actionName } from "./format";
import { useJudge } from "./judge";

export function errorText(error: unknown) {
  return error instanceof ChronosError ? error.message : "Koneksi terputus. Periksa jaringan lalu coba lagi.";
}

async function directory() {
  const [account, { scenarios }, { uploads }] = await Promise.all([chronos.me(), chronos.scenarios(), chronos.uploads()]);
  return { account, scenarios, uploads };
}

type Directory = Awaited<ReturnType<typeof directory>>;
type Scope = Directory & { id: string; worry?: Worry; open: (id?: string, worry?: Worry, rules?: OwnerRules) => void };
type Contact = Extract<DecisionAnswer, { status: "approved" }>["contact"];
type Entry = {
  id: string; title: string; at: string; module?: string; source?: string; snapshot?: string;
  approval?: Approval | null; contact?: Contact;
  cancellation?: Extract<DecisionAnswer, { status: "dibatalkan_aturan" }>;
};
type Flow = (onEvent: (e: StreamEvent) => void, signal: AbortSignal) => Promise<Done>;
/** Who shows a run: the page that started it, or Chlono, who comes along to every page. */
type Place = "page" | "chat";

export const storageKey = (id: string, account: Directory["account"]) =>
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

// shortcut: the name, notes and capacity from the greeting last as long as this tab. Move them once Profile has fields for them.
function getIntro(account: Directory["account"]): Intro | null {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey("intro", account)) || "null");
  } catch {
    return null;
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
/** `record` = the run opened in the analysis notes. Reading it leaves the decision in `selection` alone. */
type Startup = { data: Data; selection: Selection | null; record: RunView | null; entries: Entry[] };

async function loadBusiness(id: string, account: Directory["account"]): Promise<Startup> {
  const data = await businessData(id);
  let entries = getEntries(id, account);
  // This tab holds the approval tokens, so its own strategies go first. A new tab continues with the latest saved one.
  const saved = data.sessions.find(s => isStrategy(s) && s.snapshot === data.twin.snapshotId);
  let selection: Selection | null = null;
  for (const runId of [...entries.filter(isStrategy).map(e => e.id), ...(saved ? [saved.id] : [])]) {
    try {
      const found = await analysis(runId, id, entries);
      if (!isStrategy(found.latest.run)) continue;
      selection = found;
      break;
    } catch (e) {
      if (!(e instanceof ChronosError && e.status === 404)) throw e;
      entries = entries.filter(entry => entry.id !== runId);
    }
  }
  const newest = entries[0]?.id;
  const record = newest && newest !== selection?.latest.run.id ? await chronos.read(newest).catch(() => null) : null;
  return { data, entries, selection, record };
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
  const [intro, setIntro] = useState(() => getIntro(account));
  /** Ends the greeting. The answers show at once, and the server keeps the worry and the rules. */
  function meet(answers: Intro, changes: Profile) {
    setIntro(answers);
    sessionStorage.setItem(storageKey("intro", account), JSON.stringify(answers));
    setData(old => ({...old, profile: {...old.profile, ...changes}}));
    saveProfile(changes).catch(e => { setNoticePath(path); setError(errorText(e)); });
  }
  const [selection, setSelection] = useState(initial.selection);
  const [record, setRecord] = useState(initial.record);
  const [entries, setEntries] = useState(initial.entries);
  const [events, setEvents] = useState<StreamEvent[]>([]);
  const [unsaved, setUnsaved] = useState<Done | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const abort = useRef<{ controller: AbortController; place: Place } | null>(null);
  // A page takes its run with it. Chlono's run goes on until the owner stops it or opens another shop.
  useEffect(() => () => { if (abort.current?.place === "page") abort.current.controller.abort(); }, [path]);
  useEffect(() => () => abort.current?.controller.abort(), []);
  const [running, setRunning] = useState<Place | null>(null);
  const canWrite = account.role === "owner";
  const judging = useJudge() !== "";
  // The server counts the public tries here, and those do not stop a judge.
  const quota = judging && (data.quota.reason === "jatah_habis" || data.quota.reason === "jatah_demo_habis")
    ? { ...data.quota, mode: "ai" as const } : data.quota;
  const newcomer = shouldWelcome({ sample: "seed" in data.twin.dataCard, canWrite, started: data.profile.started,
    activity: data.sessions.length + data.shop.history.length });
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
  async function task(fn: () => Promise<void>, place: Place = "page") {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNoticePath(place === "page" ? path : place);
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
        abort.current?.controller.abort();
        clearRuns(id, account);
        clearRuns("intro", account);
        clearRuns("kabar-" + id, account);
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
      setRecord(null);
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
    const next = [{ ...pending, title:heading, source, module:latest.run.module, at:latest.run.createdAt },
      ...previous.map(e => e.id === replaced ? {...e,approval:null} : e)];
    save(next);
    // An investigation or a risk test may not push the strategy off the decision page.
    if (isStrategy(latest.run)) setSelection(await analysis(runId, id, next, latest));
    setRecord(latest);
    setUnsaved(null);
    await reloadSessions();
  }

  /** Resolves to the outcome, or to nothing when it failed. A page moves on to `destination`, and "chat" leaves the owner where they are. */
  async function stream(flow: Flow, kind: "start" | "revise" | "ask", destination?: "chat" | ((runId: string) => string)) {
    const origin = location.href;
    const place = destination === "chat" ? "chat" : "page";
    let done: Done | undefined;
    const ok = await task(async () => {
      const controller = new AbortController();
      abort.current = { controller, place };
      setEvents([]);
      setRunning(place);
      try {
        done = await flow(event => {
          if (event.type === "mode" || event.type === "run") setEvents([event]);
          else if (event.type !== "done") setEvents(old => [...old, event]);
        }, controller.signal);
        if (!done.saved) {
          if (place === "page") { setUnsaved(done); setSelection(null); }
        } else {
          const result = done.result;
          const title = result.status === "usulan_siap" ? actionName(result.proposal.action) : kind === "ask" ? "Pesan lanjutan" : "Analisis laba";
          await remember(done.runId, done.approval, title);
        }
        if (destination !== "chat") {
          if (location.href === origin) {
            if (destination && done.saved) router.replace(destination(done.runId));
            else router.push("/keputusan");
          }
          if (path === "/keputusan") window.scrollTo({ top: 0 });
        }
        const quota = await chronos.quota();
        setData(old => ({ ...old, quota }));
      } finally {
        abort.current = null;
        setRunning(null);
      }
    }, place);
    return ok ? done : undefined;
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
      const { latest } = await read(runId);
      setRecord(latest);
      if (destination) router.push(destination);
    });
  }

  function openRecord(runId: string, destination?: string) {
    return task(async () => {
      setRecord(await chronos.read(runId));
      if (destination) router.push(destination);
    });
  }

  function reset() {
    return task(async () => {
      await chronos.reset(id);
      clearRuns(id, account);
      clearRuns("intro", account);
      setIntro(null);
      setEntries([]);
      setSelection(null);
      setRecord(null);
      setUnsaved(null);
      await refresh("");
      setMessage("Riwayat dan perubahan usaha ini sudah diatur ulang.");
    });
  }

  return {
    ...scope, ...data, quota, judging, newcomer, intro, meet, uploads, savedUpload, entry, entries, view, latest, record: record ?? latest, approval, now, outdated, evidence: selection?.evidence,
    expired, waiting, reminders, events, busy, running: running === "page", unsaved, canWrite, error: noticePath === path ? error : "", message: noticePath === path ? message : "",
    chatting: running === "chat", chatError: noticePath === "chat" ? error : "",
    task, stream, decision, remember, review, openRecord, refresh, reset, saveProfile, reloadSessions, stop: () => abort.current?.controller.abort(),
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

/** Why a page has no data yet: it is on its way, or it did not come. */
const Opening = createContext<{ error: string; retry: () => void }>({ error: "", retry: () => {} });
export const useOpening = () => useContext(Opening);

export function Workspace({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState<{ scope: Directory; initial: Startup } | null>(null);
  const [error, setError] = useState("");
  const [request, setRequest] = useState<{ id?: string; worry?: Worry; rules?: OwnerRules }>({});
  const open: Scope["open"] = (id, worry, rules) => { setReady(null); setError(""); setRequest({ id, worry, rules }); };

  useEffect(() => {
    let active = true;
    async function load() {
      const scope = await directory();
      const preferred = request.id || (await chronos.lastScenario()).scenarioId;
      const id = [...scope.uploads, ...scope.scenarios].find(s => s.id === preferred)?.id || "S1";
      if (request.id === id && scope.account.role === "owner" && active) {
        const { worry, rules } = request;
        await chronos.saveProfile(id, { started: true, ...(worry && { worry }), ...(rules && { rules }) });
      }
      const initial = await loadBusiness(id, scope.account);
      if (active) {
        setReady({ scope, initial });
      }
    }
    load().catch(e => { if (active) setError(errorText(e)); });
    return () => { active = false; };
  }, [request]);

  // Keep every page in the prerendered route tree while its data is loading. The shell draws an outline of it.
  if (!ready) return <Opening.Provider value={{ error, retry: () => open() }}>{children}</Opening.Provider>;
  const id = ready.initial.data.twin.scenario.id;
  return <Ready key={id} scope={{ ...ready.scope, id, open, worry: request.worry ?? ready.initial.data.profile.worry }} initial={ready.initial}>{children}</Ready>;
}
