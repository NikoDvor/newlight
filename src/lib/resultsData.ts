import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { fetchRepNames } from "@/lib/repNames";

export type RangeKey = "30" | "90" | "365" | "all";

export interface CallRow { bdr_user_id: string; lead_id: string | null; outcome: string; logged_at: string; direction?: string | null }
export interface DialRow { bdr_user_id: string; dialed_at: string }
export interface TextRow { rep_user_id: string; channel: string | null; sent_at: string }
export interface MeetingOutRow { rep_user_id: string; lead_id: string | null; meeting_kind: string; attendance: string | null; result: string; logged_at: string; primary_lost_reason: string | null }
export interface EventRow { user_id: string; lead_id: string | null; meeting_kind: string | null; attendance: string | null; starts_at: string; is_extra: boolean | null }

export interface ResultsData {
  loading: boolean;
  calls: CallRow[]; dials: DialRow[]; texts: TextRow[]; meetings: MeetingOutRow[]; events: EventRow[];
  paidLeadIds: Set<string>;
  names: Record<string, string>;
}

const EMPTY: ResultsData = { loading: true, calls: [], dials: [], texts: [], meetings: [], events: [], paidLeadIds: new Set(), names: {} };

async function all<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data } = await build(from, from + 999);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** A calendar window [since, until) — overrides `range` when given (Statistics period picker). */
export interface DateWindow { since: string | null; until: string | null }

/** Loads cold outreach and meeting rows for one period. `rep` = "" means everyone. */
export function useResultsData(range: RangeKey, rep: string, win?: DateWindow): ResultsData {
  const [d, setD] = useState<ResultsData>(EMPTY);
  useEffect(() => {
    let alive = true;
    setD((p) => ({ ...p, loading: true }));
    (async () => {
      const since = win ? win.since : range === "all" ? null : new Date(Date.now() - Number(range) * 86400000).toISOString();
      const until = win?.until || null;
      const sb = supabase as any;
      const q = (table: string, cols: string, tcol: string, rcol: string) => (from: number, to: number) => {
        let b = sb.from(table).select(cols).order(tcol, { ascending: false }).range(from, to);
        if (since) b = b.gte(tcol, since);
        if (until) b = b.lt(tcol, until);
        if (rep) b = b.eq(rcol, rep);
        return b;
      };
      const [calls, dials, texts, meetings, events] = await Promise.all([
        all<CallRow>(q("bdr_call_outcomes", "bdr_user_id, lead_id, outcome, logged_at, direction", "logged_at", "bdr_user_id")),
        all<DialRow>(q("nl_bdr_dial_log", "bdr_user_id, dialed_at", "dialed_at", "bdr_user_id")),
        all<TextRow>(q("nl_text_sends", "rep_user_id, channel, sent_at", "sent_at", "rep_user_id")),
        all<MeetingOutRow>(q("bdr_meeting_outcomes", "rep_user_id, lead_id, meeting_kind, attendance, result, logged_at, primary_lost_reason", "logged_at", "rep_user_id")),
        all<EventRow>((from, to) => {
          let b = sb.from("bdr_calendar_events").select("user_id, lead_id, meeting_kind, attendance, starts_at, is_extra").not("meeting_kind", "is", null).order("starts_at", { ascending: false }).range(from, to);
          if (since) b = b.gte("starts_at", since);
          if (until) b = b.lt("starts_at", until);
          if (rep) b = b.eq("user_id", rep);
          return b;
        }),
      ]);
      const leadIds = Array.from(new Set(meetings.map((m) => m.lead_id).filter(Boolean) as string[]));
      const paid = new Set<string>();
      for (let i = 0; i < leadIds.length; i += 200) {
        const { data: ls } = await sb.from("nl_bdr_leads").select("id, crm_deal_id").in("id", leadIds.slice(i, i + 200));
        const dealIds = (ls || []).map((l: any) => l.crm_deal_id).filter(Boolean);
        if (!dealIds.length) continue;
        const { data: ds } = await sb.from("crm_deals").select("id, pay_sign_status").in("id", dealIds).eq("pay_sign_status", "paid_signed");
        const ok = new Set((ds || []).map((x: any) => x.id));
        (ls || []).forEach((l: any) => { if (ok.has(l.crm_deal_id)) paid.add(l.id); });
      }
      const names = await fetchRepNames([...calls.map((c) => c.bdr_user_id), ...dials.map((c) => c.bdr_user_id), ...texts.map((c) => c.rep_user_id), ...meetings.map((c) => c.rep_user_id), ...events.map((c) => c.user_id)]);
      if (alive) setD({ loading: false, calls, dials, texts, meetings, events, paidLeadIds: paid, names });
    })();
    return () => { alive = false; };
  }, [range, rep, win?.since, win?.until]);
  return d;
}

export const STAGE_OPTIONS: { key: string; label: string }[] = [
  { key: "discovery", label: "Discovery" },
  { key: "closing", label: "Closing" },
  { key: "pay_sign", label: "Pay & Sign" },
  { key: "onboarding", label: "Onboarding" },
  { key: "check_in", label: "Check-in" },
];
export const stageLabel = (k: string) => STAGE_OPTIONS.find((s) => s.key === k)?.label ?? k;

export const RESULT_OPTIONS: { key: string; label: string }[] = [
  { key: "won", label: "Won / moved forward" },
  { key: "another_meeting", label: "Another meeting" },
  { key: "rescheduled", label: "Rescheduled" },
  { key: "lost", label: "Lost" },
];

/** Call outcomes that mean nobody real was reached. */
export const NO_CONTACT = ["Didn't Answer", "Left a Voicemail", "Gatekeeper", "Didn't Get Past Gatekeeper"];
/** A real conversation the rep made happen (Dec 18 2026: their calls back to us — direction 'inbound' — don't count toward talk/connect rates). */
export const isTalk = (c: { outcome: string; direction?: string | null }) => c.direction !== "inbound" && !NO_CONTACT.includes(c.outcome);
export const isOutbound = (c: { direction?: string | null }) => c.direction !== "inbound";

export const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
