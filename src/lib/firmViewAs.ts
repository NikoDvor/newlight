// "View as" a position inside a firm account (Dec 15 2026): previews the sidebar and access a position gets.
// Kept for the browser tab only.
import { useSyncExternalStore } from "react";

const KEY = "nl-firm-view-as";
const listeners = new Set<() => void>();
let value: string | null = (() => { try { return sessionStorage.getItem(KEY); } catch { return null; } })();

export function setViewAs(position: string | null) {
  value = position;
  try { if (position) sessionStorage.setItem(KEY, position); else { sessionStorage.removeItem(KEY); sessionStorage.removeItem("nl-firm-view-person"); } } catch { /* storage off */ }
  listeners.forEach((f) => f());
}
export function useViewAs(): string | null {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => value, () => null);
}

/** Dec 30 2026 (Niko): a preview can also carry "Also works own leads" (a position + SELLS_SUFFIX), so a demo opens
 *  exactly as an owner who calls — e.g. a recruiter account's owner. */
export const SELLS_SUFFIX = " +sells";
export function viewAsParts(v: string | null | undefined): { position: string | null; sells: boolean } {
  if (!v) return { position: null, sells: false };
  return v.endsWith(SELLS_SUFFIX) ? { position: v.slice(0, -SELLS_SUFFIX.length), sells: true } : { position: v, sells: false };
}

/** Dec 30 2026 (Niko): admins can view a firm "as" one of its people — that person's position, My Work, and their own
 *  leads, calendar and numbers — look-only (the account scope blocks every save). Kept per browser tab. */
export interface ViewPerson { user_id: string; name: string; position: string; sells: boolean; client_id: string }
const PERSON_KEY = "nl-firm-view-person";
export function getViewPerson(): ViewPerson | null {
  try { const v = JSON.parse(sessionStorage.getItem(PERSON_KEY) || "null"); return v && v.user_id ? v : null; } catch { return null; }
}
export function setViewPerson(p: ViewPerson | null) {
  try { if (p) sessionStorage.setItem(PERSON_KEY, JSON.stringify(p)); else sessionStorage.removeItem(PERSON_KEY); } catch { /* ignore */ }
}
/** The user whose own rows the My Work pages load: the viewed person while an admin views as them, else the signer-in. */
export function viewedUserId(signedIn: string, clientId?: string | null): string {
  const p = getViewPerson();
  return p && (!clientId || p.client_id === clientId) ? p.user_id : signedIn;
}
