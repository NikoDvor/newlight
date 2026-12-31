import { callHref, isMobileUA, type CallApp } from "@/lib/callApp";
// Firm dial guard (Dec 16 2026): inside a firm account, every "call" link (tel:) is checked first against the
// firm's do-not-call list, its calling hours in the lead's local time, and the salesperson's licensed states.
// NewLight's own dialer pages are reused as-is; this guard is what makes them follow the firm's rules.
import { localHour, normalizePhone } from "@/lib/firmDialRules";

export interface GuardData {
  callApp?: CallApp;
  dnc: Set<string>;                    // 10-digit numbers
  leadState: Map<string, string>;      // 10-digit phone → lead's state (from my leads)
  licensed: string[] | null;           // my licensed states; null = not restricted (managers, or not set)
  start: string; end: string;          // "08:00", "21:00"
  /** National DNC registry: null = not enforced (business-only firm); otherwise the date lists were last checked. */
  registry?: { checkedOn: string | null } | null;
}
const toHours = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return (h || 0) + (m || 0) / 60; };
const END_8PM = new Set(["FL", "OK", "MD"]);

/** Why a call may not be placed right now (empty = OK). Pure; tested in src/test/firmDialGuard.test.ts. */
export function dialBlockers(phone: string, g: GuardData, now = new Date()): string[] {
  const d = normalizePhone(phone);
  const out: string[] = [];
  if (d.length !== 10) return ["Not a valid 10-digit number"];
  if (g.dnc.has(d)) out.push("This number is on your firm's do-not-call list");
  if (g.registry) {
    const c = g.registry.checkedOn;
    const fresh = !!c && (now.getTime() - new Date(`${c}T12:00:00Z`).getTime()) / 86400000 <= 31;
    if (!fresh) out.push("Your firm's National Do Not Call registry check is missing or older than 31 days (update it in Contact Rules)");
  }
  const st = (g.leadState.get(d) || "").toUpperCase();
  if (st && g.licensed && g.licensed.length && !g.licensed.includes(st)) out.push(`You aren't licensed in ${st}`);
  if (st) {
    const h = localHour(st, now);
    const end = Math.min(toHours(g.end), END_8PM.has(st) ? 20 : 21);
    const start = Math.max(toHours(g.start), 8);
    if (h != null && (h < start || h >= end)) out.push(`Outside calling hours in ${st} (${g.start}–${END_8PM.has(st) && toHours(g.end) > 20 ? "20:00" : g.end} their time)`);
  }
  return out;
}

export const parseStates = (s: string | null | undefined): string[] | null => {
  const list = String(s || "").toUpperCase().split(/[^A-Z]+/).filter((x) => x.length === 2);
  return list.length ? list : null;
};

let data: GuardData | null = null;
let listener: ((e: MouseEvent) => void) | null = null;

/** Starts guarding tel: links (call once a firm account opens); returns the stop function. */
export function startDialGuard(load: () => Promise<GuardData>, onBlocked: (reasons: string[]) => void): () => void {
  stopDialGuard();
  load().then((d) => { data = d; }).catch(() => { data = null; });
  listener = (e: MouseEvent) => {
    const a = (e.target as HTMLElement | null)?.closest?.("a[href^='tel:']") as HTMLAnchorElement | null;
    if (!a) return;
    if (!data) { e.preventDefault(); e.stopPropagation(); onBlocked(["Still loading your firm's calling rules. Try again in a moment."]); return; }
    const reasons = dialBlockers(a.getAttribute("href")!.slice(4), data);
    if (reasons.length) { e.preventDefault(); e.stopPropagation(); onBlocked(reasons); return; }
    // Dec 31 2026: firms that call through RingCentral — the allowed call opens the RingCentral app instead of tel:.
    // Only the navigation changes; the link's own click handlers (logging the dial) still run.
    if (data.callApp === "ringcentral") {
      e.preventDefault();
      window.location.href = callHref(a.getAttribute("href")!, "ringcentral", isMobileUA(navigator.userAgent));
    }
  };
  document.addEventListener("click", listener, true);
  return stopDialGuard;
}
export function stopDialGuard() {
  if (listener) document.removeEventListener("click", listener, true);
  listener = null; data = null;
}
/** Keep the guard's do-not-call list current after a number is added. */
export function guardAddDnc(phone: string) { const d = normalizePhone(phone); if (data && d.length === 10) data.dnc.add(d); }
/** Dec 31 2026: switch the calling app right away after it's changed in the Dialer. */
export function guardSetCallApp(app: CallApp) { if (data) data.callApp = app; }
