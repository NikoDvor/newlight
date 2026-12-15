import { useEffect, useState } from "react";

/**
 * Database reachability (Dec 15 2026). Watches the app's own requests to the backend (no extra queries): a 5xx,
 * 504 or network failure marks it down, any success marks it up. Pages show a banner instead of silently
 * rendering empty data when the database is unreachable.
 */
const BACKEND = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || "";
let state: { down: boolean; since: number } = { down: false, since: 0 };
const subs = new Set<(s: typeof state) => void>();
const set = (down: boolean) => {
  if (state.down === down) return;
  state = { down, since: Date.now() };
  subs.forEach((f) => f(state));
};

export function installDbHealthWatch() {
  if (typeof window === "undefined" || !BACKEND || (window as any).__nlDbWatch) return;
  (window as any).__nlDbWatch = true;
  const orig = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const watched = url.startsWith(BACKEND) && /\/(rest|rpc)\/v1\//.test(url);
    try {
      const res = await orig(input, init);
      if (watched) set(res.status >= 500 || res.status === 0);
      return res;
    } catch (e) {
      if (watched && !(e instanceof DOMException && e.name === "AbortError")) set(true);
      throw e;
    }
  };
}

export function useDbHealth() {
  const [s, setS] = useState(state);
  useEffect(() => { subs.add(setS); return () => { subs.delete(setS); }; }, []);
  return s;
}
