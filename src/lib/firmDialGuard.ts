import { callHref, isMobileUA, type CallApp } from "@/lib/callApp";
// Firm dial guard (Dec 16 2026): inside a firm account, every "call" link (tel:) is checked first against the
// firm's rules. Since Dec 31 2026 there are none: it only routes calls to the firm's call app.
// NewLight's own dialer pages are reused as-is; this guard is what makes them follow the firm's rules.
import { normalizePhone } from "@/lib/firmDialRules";

export interface GuardData {
  callApp?: CallApp;
  dnc: Set<string>;                    // 10-digit numbers
  leadState: Map<string, string>;      // 10-digit phone → lead's state (from my leads)
  licensed: string[] | null;           // my licensed states; null = not restricted (managers, or not set)
  start: string; end: string;          // "08:00", "21:00"
  /** National DNC registry: null = not enforced (business-only firm); otherwise the date lists were last checked. */
  registry?: { checkedOn: string | null } | null;
}

/** Why a call may not be placed right now (empty = OK). Dec 31 2026 (Niko): firms have no dialing restrictions:
 *  no do-not-call blocks, no registry check, no calling hours, no licensed states. Every call goes through.
 *  Kept as a function so the guard can still route tel: links to the firm's call app. */
export function dialBlockers(_phone: string, _g: GuardData, _now = new Date()): string[] {
  return [];
}

export const parseStates = (s: string | null | undefined): string[] | null => {
  const list = String(s || "").toUpperCase().split(/[^A-Z]+/).filter((x) => x.length === 2);
  return list.length ? list : null;
};

let data: GuardData | null = null;
let listener: ((e: MouseEvent) => void) | null = null;

let onRingCentralMissing: ((tel: string) => void) | null = null;
/** Starts guarding tel: links (call once a firm account opens); returns the stop function. */
export function startDialGuard(load: () => Promise<GuardData>, onBlocked: (reasons: string[]) => void, onMissing?: (tel: string) => void): () => void {
  stopDialGuard();
  onRingCentralMissing = onMissing || null;
  load().then((d) => { data = d; }).catch(() => { data = null; });
  listener = (e: MouseEvent) => {
    const a = (e.target as HTMLElement | null)?.closest?.("a[href^='tel:']") as HTMLAnchorElement | null;
    if (!a) return;
    if (!data) return; // settings not loaded yet: the phone's own app opens the call
    const reasons = dialBlockers(a.getAttribute("href")!.slice(4), data);
    if (reasons.length) { e.preventDefault(); e.stopPropagation(); onBlocked(reasons); return; }
    // Dec 31 2026: firms that call through RingCentral — the allowed call opens the RingCentral app instead of tel:.
    // Only the navigation changes; the link's own click handlers (logging the dial) still run.
    if (data.callApp === "ringcentral") {
      e.preventDefault();
      const tel = a.getAttribute("href")!;
      // Dec 31 2026 (Mike tapped one number 3 times in 16 seconds): if RingCentral isn't installed nothing opens, so
      // when the page is still in front after 2.5 s, say so and offer the phone's own app for this call.
      // On a phone, Safari's "cannot open the page" alert also blurs the page, so only leaving the page counts there.
      const mobile = isMobileUA(navigator.userAgent);
      let left = false;
      const away = () => { left = true; };
      if (!mobile) window.addEventListener("blur", away, { once: true });
      document.addEventListener("visibilitychange", away, { once: true });
      window.location.href = callHref(tel, "ringcentral", mobile);
      window.setTimeout(() => {
        window.removeEventListener("blur", away); document.removeEventListener("visibilitychange", away);
        if (!left && !document.hidden) onRingCentralMissing?.(tel);
      }, 2500);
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
