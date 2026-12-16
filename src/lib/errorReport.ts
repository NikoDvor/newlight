// App error reporting (Dec 16 2026): crashes and unhandled errors go to public.app_errors through the
// log_app_error RPC (repeats within an hour are counted, not re-added), so NewLight hears about a broken page
// before a firm does. Admins see them at /admin/app-health; the ops-alerts function emails new ones.
// Pure filter + fingerprint helpers tested in src/test/errorReport.test.ts.
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { BUILD_TAG } from "@/buildTag";

/** Browser noise that isn't a bug in the app (extensions, aborted requests, offline, resize loops, stale chunks). */
const NOISE = [
  /ResizeObserver loop/i, /Script error\.?$/i, /Non-Error promise rejection captured/i, /AbortError/i,
  /The user aborted a request/i, /Failed to fetch$/i, /NetworkError when attempting/i, /Load failed$/i,
  /Failed to fetch dynamically imported module/i, /Importing a module script failed/i, /ChunkLoadError/i,
  /chrome-extension:\/\//i, /moz-extension:\/\//i, /safari-extension:\/\//i,
];
export function isNoise(message: string, stack?: string | null): boolean {
  return !message.trim() || NOISE.some((r) => r.test(message.trim()) || (!!stack && r.test(stack)));
}
export function errorText(err: unknown): { message: string; stack: string | null } {
  if (err instanceof Error) return { message: `${err.name}: ${err.message}`, stack: err.stack || null };
  if (typeof err === "string") return { message: err, stack: null };
  try { return { message: JSON.stringify(err).slice(0, 500), stack: null }; } catch { return { message: String(err), stack: null }; }
}

const sent = new Map<string, number>();
/** Sends one error (same message at most once a minute per tab). Never throws. */
export function reportError(err: unknown, where?: string) {
  try {
    const { message, stack } = errorText(err);
    if (isNoise(message, stack)) return;
    const key = message.slice(0, 200);
    const now = Date.now();
    if ((sent.get(key) || 0) > now - 60_000) return;
    sent.set(key, now);
    if (sent.size > 200) sent.clear();
    const scope = getAccountScope();
    // Called on the raw RPC route: in a firm account the scope adds the firm's id.
    (supabase as any).rpc("log_app_error", {
      p_message: where ? `${message} (${where})` : message, p_stack: stack, p_url: location.pathname + location.search.slice(0, 100),
      p_build: BUILD_TAG, p_user_agent: navigator.userAgent, ...(scope ? {} : { p_client_id: null }),
    }).then(() => {}, () => {});
  } catch { /* reporting must never break the app */ }
}

let installed = false;
export function installErrorReporting() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (e) => reportError(e.error || e.message));
  window.addEventListener("unhandledrejection", (e) => reportError(e.reason, "unhandled promise"));
}
