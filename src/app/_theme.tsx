"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

const key = "chronos:night";
const change = "chronos-theme";
function subscribe(listener: () => void) {
  window.addEventListener(change, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(change, listener);
    window.removeEventListener("storage", listener);
  };
}
let fallback = false;
function read() {
  try { return localStorage.getItem(key) === "true"; }
  catch { return fallback; }
}

function toggle() {
  fallback = !read();
  try { localStorage.setItem(key, String(fallback)); }
  catch { /* The in-memory preference still works if storage is blocked. */ }
  window.dispatchEvent(new Event(change));
}

const Night = createContext(false);

// Next keeps inactive routes mounted. Only the persistent layout owns the palette.
export function Theme({ children }: { children: ReactNode }) {
  const night = useSyncExternalStore(subscribe, read, () => false);
  return <Night.Provider value={night}>
    <div data-theme={night ? "night" : "day"}>{children}</div>
  </Night.Provider>;
}

export function useNight() {
  return [useContext(Night), toggle] as const;
}
