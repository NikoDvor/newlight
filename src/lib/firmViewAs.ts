// "View as" a position inside a firm account (Dec 15 2026): previews the sidebar and access a position gets.
// Kept for the browser tab only.
import { useSyncExternalStore } from "react";

const KEY = "nl-firm-view-as";
const listeners = new Set<() => void>();
let value: string | null = (() => { try { return sessionStorage.getItem(KEY); } catch { return null; } })();

export function setViewAs(position: string | null) {
  value = position;
  try { if (position) sessionStorage.setItem(KEY, position); else sessionStorage.removeItem(KEY); } catch { /* storage off */ }
  listeners.forEach((f) => f());
}
export function useViewAs(): string | null {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => value, () => null);
}
