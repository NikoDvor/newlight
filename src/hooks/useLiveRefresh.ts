import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Live data (Dec 10 2026). A page re-reads its data within seconds of a change in any of `tables`
 * (Supabase realtime, enabled on the core sales tables), when you come back to the tab, and every
 * `fallbackMs` as a safety net. Changes are batched (debounce) so a burst of writes means one reload.
 * Realtime respects row-level security, so each person only hears about rows they can see.
 */
export const SALES_TABLES = [
  "nl_bdr_leads", "bdr_calendar_events", "bdr_meeting_outcomes", "crm_deals", "nl_billing_schedule",
  "nl_bdr_dial_log", "crm_tasks", "notifications", "nl_text_sends", "nl_commission_entries", "nl_contractor_hires",
  "clients", "sales_rep_days_off",
] as const;
export type LiveTable = (typeof SALES_TABLES)[number];

let seq = 0;

/** Calls `refresh` when any of `tables` change (debounced), on tab focus, and every `fallbackMs`. */
export function useLiveRefresh(refresh: () => void, tables: readonly LiveTable[], opts: { debounceMs?: number; fallbackMs?: number } = {}) {
  const fn = useRef(refresh);
  fn.current = refresh;
  const key = tables.join(",");
  useEffect(() => {
    const debounceMs = opts.debounceMs ?? 1500;
    const fallbackMs = opts.fallbackMs ?? 120_000;
    let t: ReturnType<typeof setTimeout> | null = null;
    const fire = () => { if (t) clearTimeout(t); t = setTimeout(() => { if (!document.hidden) fn.current(); }, debounceMs); };
    let ch = supabase.channel(`live-${++seq}-${key}`);
    key.split(",").filter(Boolean).forEach((table) => {
      ch = ch.on("postgres_changes" as any, { event: "*", schema: "public", table }, fire);
    });
    ch.subscribe();
    const onVisible = () => { if (!document.hidden) fn.current(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    const poll = setInterval(() => { if (!document.hidden) fn.current(); }, fallbackMs);
    return () => {
      if (t) clearTimeout(t);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      supabase.removeChannel(ch);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** A number that goes up whenever `tables` change — add it to an effect's deps (or a `key`) to reload. */
export function useLiveVersion(tables: readonly LiveTable[], opts?: { debounceMs?: number; fallbackMs?: number }) {
  const [v, setV] = useState(0);
  useLiveRefresh(() => setV((x) => x + 1), tables, opts);
  return v;
}
