import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { rangeStart, type RangeKey } from "@/components/insights/PipelineInsightsView";
import CustomerProfilePanel from "@/components/CustomerProfilePanel";
import { buildLeadJourney, furthestStageLabel, journeyStatusText, type LeadJourney } from "@/lib/leadJourney";
import { getAccountScope } from "@/lib/accountScope";
import { lostReasonLabel, lostReasonsFor, objectionLabel } from "@/lib/lostReasons";
import { ANOTHER_MEETING_REASONS, LOST_REASONS, MEETING_KINDS, RESCHEDULE_REASONS, type LostReason } from "@/lib/meetingOutcomes";

const NEON = "hsl(211,96%,60%)";
const KINDS = ["discovery", "closing", "onboarding"] as const;

interface Ev { id: string; user_id: string; lead_id: string | null; meeting_kind: string; attempt_number: number | null; meeting_sequence?: number | null; followup_number?: number | null; created_at?: string | null; starts_at: string; ends_at: string | null; attendance: string | null }
interface Out {
  id: string; event_id: string; lead_id: string | null; rep_user_id: string; meeting_kind: string; attempt_number: number;
  attendance: string | null; result: "won" | "rescheduled" | "lost" | "another_meeting"; next_step: string | null; reschedule_reason: string | null;
  primary_lost_reason: string | null; lost_reasons: string[] | null; notes: string | null; logged_at: string;
  meeting_sequence?: number | null;
  followup_number?: number | null;
}
interface Lead { id: string; business_name: string; user_id: string; crm_deal_id: string | null }
interface Deal { id: string; pay_sign_status: string | null; paid_signed_at: string | null; fully_activated_at: string | null }
interface Item { ev?: Ev; out?: Out }
interface Rate { num: number; den: number; items: Item[] }

export interface MeetingOutcomeAnalyticsProps {
  range: RangeKey;
  repFilter: string;
  reps: { id: string; name: string }[];
  onRepSelect: (repId: string) => void;
  /** When set, force-filter to this rep and hide the by-salesman table. */
  repUserId?: string;
  /** Show only one part of the analytics (used by the Results pages). Omit for everything. */
  section?: "summary" | "meetings" | "losses" | "reps";
}

const SHORT: Record<string, string> = { discovery: "Discovery", closing: "Closing", onboarding: "Onboarding", pay_sign: "Pay & Sign" };
const kindLabel = (k: string, a?: number | null) => (k === "pay_sign" ? "Pay & Sign" : `${SHORT[k] || k} #${a ?? 1}`);
const pct = (r: { num: number; den: number }) => (r.den ? Math.round((r.num / r.den) * 1000) / 10 : null);
const reasonLabel = (k: string) => lostReasonLabel(k);
// Dec 31 2026: the reasons this account offers (a recruiter's hiring-firm and advisor lists, else NewLight's), in order.
const reasonKeys = (): string[] => {
  const ft = getAccountScope()?.firmType;
  return ft === "recruiter" ? Array.from(new Set([...Object.keys(lostReasonsFor(ft, "firm")), ...Object.keys(lostReasonsFor(ft, "candidate"))])) : ft && ft !== "agency" ? Object.keys(lostReasonsFor(ft, "firm")) : Object.keys(LOST_REASONS);
};

async function pageAll<T>(build: (from: number, to: number) => any): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error || !data) break;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}
async function inChunks<T>(ids: string[], fn: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const res: T[] = [];
  for (let i = 0; i < ids.length; i += 200) res.push(...(await fn(ids.slice(i, i + 200))));
  return res;
}

/** Per lead: meetings held at each stage until the next form, extra meetings, last outcome and the objection. */
function stageCounts(j: LeadJourney) {
  const rows = j.timeline.filter((r) => r.outcome && r.kind !== "pay_sign");
  const held = (k: string) => rows.filter((r) => r.kind === k && r.outcome!.attendance === "attended").length;
  const reached = (k: string) => rows.some((r) => r.kind === k && r.outcome!.result === "won");
  const disc = held("discovery"), clos = held("closing");
  const last = j.timeline.filter((r) => r.outcome).sort((a, b) => String(a.outcome!.logged_at).localeCompare(String(b.outcome!.logged_at))).pop()?.outcome || null;
  const resultText: Record<string, string> = { won: "Moved forward", another_meeting: "Wanted another meeting", rescheduled: "Rescheduled", lost: "Lost" };
  const lostOut = j.timeline.map((r) => r.outcome).filter((o) => o && o.result === "lost").pop() || null;
  const objections = lostOut ? [lostOut.primary_lost_reason, ...((lostOut.lost_reasons || []) as string[])].filter((x, i, a) => x && a.indexOf(x) === i) as string[] : [];
  const lastReason = last?.result === "another_meeting" && last.reschedule_reason
    ? ANOTHER_MEETING_REASONS[last.reschedule_reason as keyof typeof ANOTHER_MEETING_REASONS] || last.reschedule_reason
    : last?.result === "rescheduled" && last.reschedule_reason
    ? RESCHEDULE_REASONS[last.reschedule_reason as keyof typeof RESCHEDULE_REASONS] || last.reschedule_reason : null;
  return {
    toForm2: disc ? `${disc}${reached("discovery") ? " ✓" : " so far"}` : "—",
    toPaySign: clos ? `${clos}${reached("closing") ? " ✓" : " so far"}` : "—",
    extras: j.extraMeetings,
    lastOutcome: last ? `${resultText[last.result] || last.result}${lastReason ? ` (${lastReason})` : ""}` : "—",
    objection: objections.length ? objections.map((o) => reasonLabel(o)).join(", ") : "—",
  };
}

/* ─── metric engine ─── */
function computeMetrics(events: Ev[], outs: Out[], leads: Map<string, Lead>, deals: Map<string, Deal>) {
  const evById = new Map(events.map((e) => [e.id, e]));
  const item = (o: Out): Item => ({ out: o, ev: evById.get(o.event_id) });
  const dealOf = (leadId: string | null) => { const l = leadId ? leads.get(leadId) : null; return l?.crm_deal_id ? deals.get(l.crm_deal_id) : undefined; };
  const byKind = (k: string) => outs.filter((o) => o.meeting_kind === k);

  const show = (k: string): Rate => {
    const den = byKind(k).filter((o) => o.attendance === "attended" || o.attendance === "no_show");
    return { num: den.filter((o) => o.attendance === "attended").length, den: den.length, items: den.map(item) };
  };
  const leadConv = (k: string): Rate => {
    const os = byKind(k).filter((o) => o.lead_id);
    const all = new Set(os.map((o) => o.lead_id!));
    const won = new Set(os.filter((o) => o.result === "won").map((o) => o.lead_id!));
    return { num: won.size, den: all.size, items: os.map(item) };
  };
  const closingWon = byKind("closing").filter((o) => o.result === "won" && o.lead_id);
  const cwLeads = new Set(closingWon.map((o) => o.lead_id!));
  const paidLeads = new Set(Array.from(cwLeads).filter((l) => dealOf(l)?.pay_sign_status === "paid_signed"));
  const discOuts = byKind("discovery").filter((o) => o.lead_id);
  const discLeads = new Set(discOuts.map((o) => o.lead_id!));
  const allPaidInScope = new Set(Array.from(new Set(outs.map((o) => o.lead_id).filter(Boolean) as string[])).filter((l) => dealOf(l)?.pay_sign_status === "paid_signed"));
  const paidDeals = new Map<string, string>();
  allPaidInScope.forEach((l) => { const d = dealOf(l); if (d) paidDeals.set(d.id, l); });
  const activated = Array.from(paidDeals.keys()).filter((d) => deals.get(d)?.fully_activated_at).length;

  const resched = outs.filter((o) => o.result === "rescheduled");
  const recovered = resched.filter((r) => outs.some((o) => o.result === "won" && o.lead_id === r.lead_id && o.meeting_kind === r.meeting_kind && o.logged_at > r.logged_at));

  const attempt = (k: string, first: boolean): Rate => {
    const os = byKind(k).filter((o) => (first ? (o.attempt_number ?? 1) <= 1 : (o.attempt_number ?? 1) >= 2));
    return { num: os.filter((o) => o.result === "won").length, den: os.length, items: os.map(item) };
  };

  const lost = outs.filter((o) => o.result === "lost");
  const stageOf = (o: Out) => o.meeting_kind === "pay_sign" ? "Pay & Sign" : o.meeting_kind === "onboarding" ? "Onboarding"
    : `${SHORT[o.meeting_kind]} ${(o.attempt_number ?? 1) >= 2 ? "#2+" : "#1"}`;

  const now = Date.now();
  const logged = new Set(outs.filter((o) => o.meeting_kind !== "pay_sign").map((o) => o.event_id));
  const missing = events.filter((e) => new Date(e.starts_at).getTime() < now && e.attendance !== "rescheduled" && !logged.has(e.id));

  return {
    discShow: show("discovery"),
    discForm2: leadConv("discovery"),
    closShow: show("closing"),
    closPS: leadConv("closing"),
    psPaid: { num: paidLeads.size, den: cwLeads.size, items: closingWon.map(item) } as Rate,
    paidAct: { num: activated, den: paidDeals.size, items: outs.filter((o) => o.lead_id && allPaidInScope.has(o.lead_id) && o.meeting_kind === "closing").map(item) } as Rate,
    // Main close rate: first booked meeting → won client, decided leads only (won = paid + signed, lost = a meeting logged as lost).
    overall: (() => {
      const lostLeads = new Set(outs.filter((o) => o.result === "lost" && o.lead_id).map((o) => o.lead_id!));
      const wonL = Array.from(discLeads).filter((l) => dealOf(l)?.pay_sign_status === "paid_signed");
      const decided = Array.from(discLeads).filter((l) => dealOf(l)?.pay_sign_status === "paid_signed" || lostLeads.has(l));
      return { num: wonL.length, den: decided.length, items: discOuts.filter((o) => decided.includes(o.lead_id!)).map(item) } as Rate;
    })(),
    recovery: { num: recovered.length, den: resched.length, items: resched.map(item) } as Rate,
    discA1: attempt("discovery", true), discA2: attempt("discovery", false),
    closA1: attempt("closing", true), closA2: attempt("closing", false),
    lost, lostItems: (os: Out[]) => os.map(item), stageOf,
    missing, discoveryMeetings: events.filter((e) => e.meeting_kind === "discovery"),
  };
}

/* ─── component ─── */
export default function MeetingOutcomeAnalytics({ range, repFilter: repFilterProp, reps, onRepSelect, repUserId, section }: MeetingOutcomeAnalyticsProps) {
  const show = (s: string) => !section || section === s;
  const repFilter = repUserId || repFilterProp;
  const [events, setEvents] = useState<Ev[]>([]);
  const [outs, setOuts] = useState<Out[]>([]);
  const [leads, setLeads] = useState<Map<string, Lead>>(new Map());
  const [deals, setDeals] = useState<Map<string, Deal>>(new Map());
  const [loading, setLoading] = useState(true);
  const [allReasons, setAllReasons] = useState(false);
  const [drill, setDrill] = useState<{ title: string; items: Item[] } | null>(null);
  const [sortKey, setSortKey] = useState("discMeetings");
  const [sortAsc, setSortAsc] = useState(false);
  const [jSearch, setJSearch] = useState("");
  const [jSortKey, setJSortKey] = useState("meetings");
  const [jSortAsc, setJSortAsc] = useState(false);
  const [profileLeadId, setProfileLeadId] = useState<string | null>(null);
  // Dec 31 2026: objections logged on meetings and lost leads (nl_bdr_objections; firm copy inside a firm).
  const [objs, setObjs] = useState<{ user_id: string; objection_category: string; meeting_kind: string | null; outcome_logged: string | null; lead_id: string | null }[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const db = supabase as any;
      const since = rangeStart(range);
      const evs = await pageAll<Ev>((f, t) => {
        let q = db.from("bdr_calendar_events")
          .select("id, user_id, lead_id, meeting_kind, attempt_number, meeting_sequence, followup_number, created_at, starts_at, ends_at, attendance")
          .in("meeting_kind", KINDS as unknown as string[]).order("starts_at", { ascending: false });
        if (since) q = q.gte("starts_at", since);
        if (repUserId) q = q.eq("user_id", repUserId);
        return q.range(f, t);
      });
      const os = await inChunks<Out>(evs.map((e) => e.id), async (c) => {
        const { data } = await db.from("bdr_meeting_outcomes").select("*").in("event_id", c);
        return data || [];
      });
      const leadIds = Array.from(new Set([...evs.map((e) => e.lead_id), ...os.map((o) => o.lead_id)].filter(Boolean) as string[]));
      const ls = await inChunks<Lead>(leadIds, async (c) => {
        const { data } = await db.from("nl_bdr_leads").select("id, business_name, user_id, crm_deal_id").in("id", c);
        return data || [];
      });
      const dealIds = Array.from(new Set(ls.map((l) => l.crm_deal_id).filter(Boolean) as string[]));
      const ds = await inChunks<Deal>(dealIds, async (c) => {
        const { data } = await db.from("crm_deals").select("id, pay_sign_status, paid_signed_at, fully_activated_at").in("id", c);
        return data || [];
      });
      const ob = await pageAll<any>((f, t) => {
        let q = db.from("nl_bdr_objections").select("user_id, objection_category, meeting_kind, outcome_logged, lead_id").order("created_at", { ascending: false });
        if (since) q = q.gte("created_at", since);
        if (repUserId) q = q.eq("user_id", repUserId);
        return q.range(f, t);
      }).catch(() => []);
      if (cancelled) return;
      setObjs(ob);
      setEvents(evs); setOuts(os);
      setLeads(new Map(ls.map((l) => [l.id, l])));
      setDeals(new Map(ds.map((d) => [d.id, d])));
      setLoading(false);
    })().catch((e) => { console.error("[MeetingOutcomeAnalytics]", e); if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [range, repUserId]);

  const repName = useMemo(() => new Map(reps.map((r) => [r.id, r.name])), [reps]);

  const fEvents = useMemo(() => repFilter === "all" ? events : events.filter((e) => e.user_id === repFilter), [events, repFilter]);
  const fOuts = useMemo(() => repFilter === "all" ? outs : outs.filter((o) => o.rep_user_id === repFilter), [outs, repFilter]);
  const m = useMemo(() => computeMetrics(fEvents, fOuts, leads, deals), [fEvents, fOuts, leads, deals]);

  /* stage bars */
  const STAGES = getAccountScope() ? ["Discovery #1", "Discovery #2+", "Closing #1", "Closing #2+"] : ["Discovery #1", "Discovery #2+", "Closing #1", "Closing #2+", "Pay & Sign", "Onboarding"];
  const stageRows = STAGES.map((s) => { const os = m.lost.filter((o) => m.stageOf(o) === s); return { s, os }; });

  /* reasons table */
  // Firm accounts have no Pay & Sign or Onboarding meetings (NewLight's own steps).
  const RCOLS = getAccountScope() ? [{ key: "discovery", label: "Discovery" }, { key: "closing", label: "Closing" }] : [
    { key: "discovery", label: "Discovery" }, { key: "closing", label: "Closing" },
    { key: "pay_sign", label: "Pay & Sign" }, { key: "onboarding", label: "Onboarding" },
  ];
  const reasonsOf = (o: Out) => allReasons ? (o.lost_reasons?.length ? o.lost_reasons : o.primary_lost_reason ? [o.primary_lost_reason] : []) : (o.primary_lost_reason ? [o.primary_lost_reason] : []);
  const lostAt = (k: string | null) => k ? m.lost.filter((o) => o.meeting_kind === k) : m.lost;

  /* per-rep */
  const repRows = useMemo(() => {
    const ids = new Set<string>(reps.map((r) => r.id));
    events.forEach((e) => ids.add(e.user_id)); outs.forEach((o) => ids.add(o.rep_user_id));
    return Array.from(ids).map((id) => {
      const mm = computeMetrics(events.filter((e) => e.user_id === id), outs.filter((o) => o.rep_user_id === id), leads, deals);
      const counts = new Map<string, number>();
      mm.lost.forEach((o) => o.primary_lost_reason && counts.set(o.primary_lost_reason, (counts.get(o.primary_lost_reason) || 0) + 1));
      const top = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0];
      return {
        id, name: repName.get(id) || id.slice(0, 8), mm,
        discMeetings: mm.discoveryMeetings.length,
        discShow: pct(mm.discShow), discForm2: pct(mm.discForm2), closShow: pct(mm.closShow),
        closPS: pct(mm.closPS), psPaid: pct(mm.psPaid), overall: pct(mm.overall),
        lost: mm.lost.length, topLost: top ? reasonLabel(top[0]) : "", missing: mm.missing.length,
      };
    });
  }, [events, outs, leads, deals, reps, repName]);
  const sortedReps = useMemo(() => {
    const dir = sortAsc ? 1 : -1;
    return [...repRows].sort((a: any, b: any) => {
      const av = a[sortKey], bv = b[sortKey];
      if (typeof av === "string" || typeof bv === "string") return String(av ?? "").localeCompare(String(bv ?? "")) * dir;
      return ((av ?? -1) - (bv ?? -1)) * dir;
    });
  }, [repRows, sortKey, sortAsc]);

  const open = (title: string, items: Item[]) => setDrill({ title, items });

  /* Every meeting step: the form's own meeting vs extra meetings they asked for, and each try after a reschedule. */
  const steps = useMemo(() => {
    const evById = new Map(fEvents.map((e) => [e.id, e]));
    const fu = (o: Out) => o.followup_number ?? evById.get(o.event_id)?.followup_number ?? 0;
    const tryOf = (o: Out) => o.attempt_number ?? 1;
    const NEXT_FORM: Record<string, string> = { discovery: "Onboarding Prep (2)", closing: "Pay & Sign" };
    const rowOf = (label: string, os: Out[]) => {
      const att = os.filter((o) => o.attendance === "attended" || o.attendance === "no_show");
      const n = os.length;
      const r = (res: string) => ({ num: os.filter((o) => o.result === res).length, den: n, items: os.filter((o) => o.result === res).map((o) => ({ out: o, ev: evById.get(o.event_id) })) });
      const lostC = new Map<string, number>();
      os.filter((o) => o.result === "lost").forEach((o) => { const r = o.primary_lost_reason || "other"; lostC.set(r, (lostC.get(r) || 0) + 1); });
      const topLost = Array.from(lostC.entries()).sort((a, b) => b[1] - a[1])[0] || null;
      return {
        label, n, items: os.map((o) => ({ out: o, ev: evById.get(o.event_id) })), topLost,
        show: { num: att.filter((o) => o.attendance === "attended").length, den: att.length, items: att.map((o) => ({ out: o, ev: evById.get(o.event_id) })) },
        forward: r("won"), another: r("another_meeting"), resched: r("rescheduled"), lost: r("lost"),
      };
    };
    const kinds = ["discovery", "closing"] as const;
    const byFollowup = kinds.flatMap((k) => {
      const os = fOuts.filter((o) => o.meeting_kind === k);
      const top = Math.max(2, ...os.map((o) => fu(o))); // Dec 18 2026: extra meeting 1, 2, 3 … no "3+" cap
      return [
        rowOf(`${SHORT[k]} — the form's meeting`, os.filter((o) => fu(o) === 0)),
        ...Array.from({ length: top }, (_, i) => rowOf(`${SHORT[k]} — extra meeting ${i + 1}`, os.filter((o) => fu(o) === i + 1))),
      ].map((row) => ({ ...row, kind: k, next: NEXT_FORM[k] }));
    });
    const byTry = kinds.flatMap((k) => {
      const os = fOuts.filter((o) => o.meeting_kind === k);
      return [
        rowOf(`${SHORT[k]} — first booking`, os.filter((o) => tryOf(o) <= 1)),
        rowOf(`${SHORT[k]} — after 1 reschedule / no-show`, os.filter((o) => tryOf(o) === 2)),
        rowOf(`${SHORT[k]} — after 2`, os.filter((o) => tryOf(o) === 3)),
        rowOf(`${SHORT[k]} — after 3 or more`, os.filter((o) => tryOf(o) >= 4)),
      ].map((row) => ({ ...row, kind: k, next: NEXT_FORM[k] }));
    });

    // Close rate by how many extra meetings a lead needed at each stage (decided leads only).
    const dealOf = (l: string) => { const ld = leads.get(l); return ld?.crm_deal_id ? deals.get(ld.crm_deal_id) : undefined; };
    const needed = kinds.map((k) => {
      const byLead = new Map<string, Out[]>();
      fOuts.filter((o) => o.meeting_kind === k && o.lead_id).forEach((o) => { const a = byLead.get(o.lead_id!) || []; a.push(o); byLead.set(o.lead_id!, a); });
      const lostLeads = new Set(fOuts.filter((o) => o.result === "lost" && o.lead_id).map((o) => o.lead_id!));
      // Dec 18 2026 (Niko): as many rows as the most extra meetings any lead needed (no "3+" cap).
      const extras = Array.from(byLead.values()).map((os) => os.filter((o) => o.result === "another_meeting").length);
      const buckets = Array.from({ length: Math.max(3, ...extras) + 1 }, (_, i) => String(i)).map((b) => {
        const ids = Array.from(byLead.entries()).filter(([, os]) => {
          const x = os.filter((o) => o.result === "another_meeting").length;
          return x === Number(b);
        }).map(([id]) => id);
        const moved = ids.filter((id) => byLead.get(id)!.some((o) => o.result === "won"));
        const decidedStage = ids.filter((id) => byLead.get(id)!.some((o) => o.result === "won" || o.result === "lost"));
        const wonClient = ids.filter((id) => dealOf(id)?.pay_sign_status === "paid_signed");
        const decidedClient = ids.filter((id) => dealOf(id)?.pay_sign_status === "paid_signed" || lostLeads.has(id));
        const items = ids.flatMap((id) => byLead.get(id)!.map((o) => ({ out: o, ev: evById.get(o.event_id) })));
        return {
          b, leads: ids.length, items,
          forward: { num: moved.length, den: decidedStage.length, items },
          won: { num: wonClient.length, den: decidedClient.length, items },
        };
      });
      // average meetings held at this stage for leads that moved forward
      const movedLeads = Array.from(byLead.entries()).filter(([, os]) => os.some((o) => o.result === "won"));
      const held = movedLeads.map(([, os]) => os.filter((o) => o.attendance === "attended").length);
      const avgHeld = held.length ? held.reduce((a, b) => a + b, 0) / held.length : null;
      const attended = fOuts.filter((o) => o.meeting_kind === k && o.attendance === "attended");
      const notReady = attended.filter((o) => o.result === "another_meeting");
      const reasons = new Map<string, number>();
      notReady.forEach((o) => { const r = o.reschedule_reason || "other"; reasons.set(r, (reasons.get(r) || 0) + 1); });
      const topReason = Array.from(reasons.entries()).sort((a, b) => b[1] - a[1])[0] || null;
      return {
        kind: k, next: NEXT_FORM[k], buckets, avgHeld, movedN: movedLeads.length,
        notReady: { num: notReady.length, den: attended.length, items: notReady.map((o) => ({ out: o, ev: evById.get(o.event_id) })) },
        topReason,
      };
    });
    return { byFollowup, byTry, needed };
  }, [fEvents, fOuts, leads, deals]);

  /* Between the forms: every meeting in order between Discovery Meeting (1) → Onboarding Prep (2) (discovery) and Onboarding Prep (2) → Pay & Sign (3) (closing),
     counting no-shows, reschedules and extra meetings. How many it took, what happened at each, where leads were lost. */
  const between = useMemo(() => {
    const outByEv = new Map(fOuts.map((o) => [o.event_id, o]));
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    const leadEvents = (k: string) => {
      const m = new Map<string, Ev[]>();
      fEvents.filter((e) => e.meeting_kind === k && e.lead_id).forEach((e) => { const a = m.get(e.lead_id!) || []; a.push(e); m.set(e.lead_id!, a); });
      m.forEach((a) => a.sort((x, y) => String(x.starts_at).localeCompare(String(y.starts_at))));
      return m;
    };
    // Dec 18 2026 (Niko): Meeting 1, 2, 3 … as many as any lead had at a stage (at least 3 rows), no "4+" cap.
    const most = Math.max(3, ...(["discovery", "closing"] as const).flatMap((k) => Array.from(leadEvents(k).values()).map((a) => a.length)));
    const bucket = (n: number) => String(n);
    const BUCKETS = Array.from({ length: most }, (_, i) => String(i + 1));
    const stages = (["discovery", "closing"] as const).map((k) => {
      const byLead = leadEvents(k);
      const rowsMap = new Map<string, { ev: Ev; out?: Out }[]>(BUCKETS.map((b) => [b, []]));
      const reached: { n: number; held: number }[] = [];
      const lostAt = new Map<string, number>(BUCKETS.map((b) => [b, 0]));
      const lostReasons = new Map<string, number>();
      const reachedItems: Item[] = [], lostItems: Item[] = [];
      byLead.forEach((evs) => {
        let held = 0;
        for (let i = 0; i < evs.length; i++) {
          const ev = evs[i], out = outByEv.get(ev.id);
          rowsMap.get(bucket(i + 1))!.push({ ev, out });
          if (out?.attendance === "attended") held++;
          if (out?.result === "won") { reached.push({ n: i + 1, held }); reachedItems.push({ ev, out }); break; }
          if (out?.result === "lost") {
            lostAt.set(bucket(i + 1), (lostAt.get(bucket(i + 1)) || 0) + 1);
            const r = out.primary_lost_reason || "other";
            lostReasons.set(r, (lostReasons.get(r) || 0) + 1);
            lostItems.push({ ev, out });
            break;
          }
        }
      });
      const rows = BUCKETS.map((b) => {
        const list = rowsMap.get(b)!;
        const os = list.map((x) => x.out).filter(Boolean) as Out[];
        const att = os.filter((o) => o.attendance === "attended" || o.attendance === "no_show");
        const r = (res: string) => ({ num: os.filter((o) => o.result === res).length, den: os.length, items: list.filter((x) => x.out?.result === res) as Item[] });
        const lc = new Map<string, number>();
        os.filter((o) => o.result === "lost").forEach((o) => { const k2 = o.primary_lost_reason || "other"; lc.set(k2, (lc.get(k2) || 0) + 1); });
        const top = Array.from(lc.entries()).sort((a, b2) => b2[1] - a[1])[0] || null;
        return {
          b, booked: list.length, logged: os.length, items: list as Item[], top,
          show: { num: att.filter((o) => o.attendance === "attended").length, den: att.length, items: list as Item[] },
          forward: r("won"), another: r("another_meeting"), resched: r("rescheduled"), lost: r("lost"),
        };
      });
      const dist = BUCKETS.map((b) => ({ b, n: reached.filter((x) => bucket(x.n) === b).length }));
      const topLost = Array.from(lostReasons.entries()).sort((a, b2) => b2[1] - a[1])[0] || null;
      return {
        kind: k, from: k === "discovery" ? "Discovery Meeting (1)" : "Onboarding Prep (2)", to: k === "discovery" ? "Onboarding Prep (2)" : "Pay & Sign (3)",
        rows, dist, reachedN: reached.length, reachedItems,
        avgAll: avg(reached.map((x) => x.n)), avgHeld: avg(reached.map((x) => x.held)),
        lostN: lostItems.length, lostItems, lostAt: BUCKETS.map((b) => ({ b, n: lostAt.get(b) || 0 })), topLost,
      };
    });
    // Whole way: Discovery Meeting (1) → Pay & Sign (3) paid, for won clients.
    const won = Array.from(leads.values()).filter((l) => l.crm_deal_id && deals.get(l.crm_deal_id)?.pay_sign_status === "paid_signed");
    const toClose = won.map((l) => {
      const evs = fEvents.filter((e) => e.lead_id === l.id && (e.meeting_kind === "discovery" || e.meeting_kind === "closing"));
      return { all: evs.length, held: evs.filter((e) => outByEv.get(e.id)?.attendance === "attended").length };
    }).filter((x) => x.all > 0);
    return { stages, toCloseAll: avg(toClose.map((x) => x.all)), toCloseHeld: avg(toClose.map((x) => x.held)), wonN: toClose.length };
  }, [fEvents, fOuts, leads, deals]);

  /* journeys */
  const journeys = useMemo(() => buildLeadJourney(fEvents as any, fOuts as any), [fEvents, fOuts]);
  const jx = useMemo(() => {
    const all = Array.from(journeys.values()).filter((j) => j.meetings > 0);
    const won = all.filter((j) => j.status === "won"), lostJ = all.filter((j) => j.status === "lost");
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    const evById = new Map(fEvents.map((e) => [e.id, e]));
    const seqOf = (o: Out) => o.meeting_sequence ?? evById.get(o.event_id)?.meeting_sequence ?? null;
    const meetingLost = m.lost.filter((o) => o.meeting_kind !== "pay_sign");
    const onResched = m.lost.filter((o) => o.meeting_kind !== "pay_sign" && (o.attempt_number ?? 1) > 1);
    const cancelled = fEvents.filter((e) => e.attendance === "cancelled" || fOuts.some((o) => o.event_id === e.id && o.attendance === "cancelled"));
    const attDen = fOuts.filter((o) => o.attendance === "attended" || o.attendance === "no_show");
    const maxSeq = Math.max(3, ...meetingLost.map((o) => seqOf(o) || 0));
    const buckets = Array.from({ length: maxSeq }, (_, i) => String(i + 1)).map((b) => {
      const os = meetingLost.filter((o) => { const s = seqOf(o); if (!s) return false; return s === Number(b); });
      return { b, os, first: os.filter((o) => (o.attempt_number ?? 1) <= 1), resched: os.filter((o) => (o.attempt_number ?? 1) > 1) };
    });
    const leadsWithEv = (k: string, pred: (e: Ev) => boolean = () => true) => new Set(fEvents.filter((e) => e.lead_id && e.meeting_kind === k && pred(e)).map((e) => e.lead_id!));
    const attendedEv = (e: Ev) => e.attendance === "attended" || fOuts.some((o) => o.event_id === e.id && o.attendance === "attended");
    const leadsWithOut = (k: string, res: string) => new Set(fOuts.filter((o) => o.lead_id && o.meeting_kind === k && o.result === res).map((o) => o.lead_id!));
    const discBooked = leadsWithEv("discovery");
    const dealOf = (l: string) => { const ld = leads.get(l); return ld?.crm_deal_id ? deals.get(ld.crm_deal_id) : undefined; };
    const allLeads = new Set(all.map((j) => j.leadId));
    const funnel: [string, Set<string>][] = [
      ["Discovery booked", discBooked],
      ["Discovery held", leadsWithEv("discovery", attendedEv)],
      ["Onboarding Prep (2)", leadsWithOut("discovery", "won")],
      ["Closing held", leadsWithEv("closing", attendedEv)],
      ["Pay & Sign sent", leadsWithOut("closing", "won")],
      ["Paid + signed", new Set(Array.from(allLeads).filter((l) => dealOf(l)?.pay_sign_status === "paid_signed"))],
      ["Onboarding held", leadsWithEv("onboarding", attendedEv)],
      ["Activated", new Set(Array.from(allLeads).filter((l) => dealOf(l)?.fully_activated_at || journeys.get(l)?.status === "won"))],
    ];
    return {
      all, won, lostJ, buckets, funnel, discBookedN: discBooked.size, meetingLostN: meetingLost.length,
      tiles: [
        { label: "Avg meetings per won lead", value: avg(won.map((j) => j.meetings)), fmt: "num", sub: `${won.length} won lead${won.length === 1 ? "" : "s"}`, items: [] as Item[] },
        { label: "Avg reschedules — won vs lost", value: null, text: `${avg(won.map((j) => j.reschedules))?.toFixed(1) ?? "—"} vs ${avg(lostJ.map((j) => j.reschedules))?.toFixed(1) ?? "—"}`, sub: `${won.length} won · ${lostJ.length} lost`, items: [] as Item[] },
        { label: "Losses on a rescheduled meeting", r: { num: onResched.length, den: m.lost.length, items: onResched.map((o) => ({ out: o, ev: evById.get(o.event_id) })) } as Rate },
        { label: "Cancellation rate", r: { num: cancelled.length, den: fEvents.length, items: cancelled.map((ev) => ({ ev })) } as Rate },
        { label: "Overall attendance rate", r: { num: attDen.filter((o) => o.attendance === "attended").length, den: attDen.length, items: attDen.map((o) => ({ out: o, ev: evById.get(o.event_id) })) } as Rate },
      ],
    };
  }, [journeys, fEvents, fOuts, m.lost, leads, deals]);

  const jRows = useMemo(() => {
    const q = jSearch.trim().toLowerCase();
    const rows = jx.all.map((j) => {
      const lead = leads.get(j.leadId);
      const repId = lead?.user_id || fEvents.find((e) => e.lead_id === j.leadId)?.user_id || "";
      return {
        j, id: j.leadId, business: lead?.business_name || "Unknown lead", salesman: repName.get(repId) || (repId ? repId.slice(0, 8) : "—"),
        meetings: j.meetings, attended: j.attended, noShows: j.noShows, reschedules: j.reschedules, cancellations: j.cancellations,
        attendance: j.attendanceRate == null ? null : Math.round(j.attendanceRate * 100),
        furthest: furthestStageLabel(j.furthestStage), status: journeyStatusText(j, reasonLabel),
        ...stageCounts(j),
      };
    }).filter((r) => !q || r.business.toLowerCase().includes(q) || r.salesman.toLowerCase().includes(q) || r.status.toLowerCase().includes(q));
    const dir = jSortAsc ? 1 : -1;
    return rows.sort((a: any, b: any) => {
      const av = a[jSortKey], bv = b[jSortKey];
      if (typeof av === "string" || typeof bv === "string") return String(av ?? "").localeCompare(String(bv ?? "")) * dir;
      return ((av ?? -1) - (bv ?? -1)) * dir;
    });
  }, [jx.all, leads, fEvents, repName, jSearch, jSortKey, jSortAsc]);
  const JCOLS: { key: string; label: string }[] = [
    { key: "business", label: "Business" }, ...(repUserId ? [] : [{ key: "salesman", label: "Salesman" }]),
    { key: "meetings", label: "Meetings" }, { key: "attended", label: "Attended" }, { key: "noShows", label: "No-shows" },
    { key: "reschedules", label: "Reschedules" }, { key: "cancellations", label: "Cancellations" },
    { key: "attendance", label: "Attendance %" },
    { key: "toForm2", label: "Discovery mtgs → Onboarding Prep (2)" }, { key: "toPaySign", label: "Closing mtgs → Pay & Sign" },
    { key: "extras", label: "Extra mtgs" }, { key: "lastOutcome", label: "Last outcome" }, { key: "objection", label: "Objection" },
    { key: "furthest", label: "Furthest stage" }, { key: "status", label: "Status" },
  ];
  const evItems = (es: Ev[]): Item[] => es.map((ev) => ({ ev }));

  const isFirmView = !!getAccountScope() && getAccountScope()?.firmType !== "agency";
  const tiles: { label: string; r: Rate }[] = [
    { label: "Discovery show rate", r: m.discShow },
    { label: "Discovery → Onboarding Prep (2)", r: m.discForm2 },
    { label: "Closing show rate", r: m.closShow },
    // Dec 31 2026: firms read "Job intake → engaged sent / Engaged → engaged" before; they get plain paperwork steps,
    // and NewLight's own "Activated" step stays NewLight-only.
    ...(isFirmView ? [
      { label: "Closing → paperwork sent", r: m.closPS },
      { label: "Paperwork sent → won", r: m.psPaid },
    ] : [
      { label: "Closing → Pay & Sign sent", r: m.closPS },
      { label: "Pay & Sign → Paid + signed", r: m.psPaid },
      { label: "Paid + signed → Activated", r: m.paidAct },
    ]),
    { label: "Close rate (first booked meeting → won)", r: m.overall },
    { label: "Reschedule recovery", r: m.recovery },
  ];

  const COLS: { key: string; label: string }[] = [
    { key: "name", label: "Salesman" }, { key: "discMeetings", label: "Discovery mtgs" },
    { key: "discShow", label: "Disc show %" }, { key: "discForm2", label: "Disc → Onboarding Prep (2) %" },
    { key: "closShow", label: "Closing show %" }, { key: "closPS", label: "Closing → P&S %" },
    { key: "psPaid", label: "P&S → Paid %" }, { key: "overall", label: "Close rate %" },
    { key: "lost", label: "Lost" }, { key: "topLost", label: "Top lost reason" }, { key: "missing", label: "Outcomes missing" },
  ];
  const repCellItems = (row: typeof repRows[number], key: string): Item[] | null => {
    const mm = row.mm;
    switch (key) {
      case "discMeetings": return evItems(mm.discoveryMeetings);
      case "discShow": return mm.discShow.items; case "discForm2": return mm.discForm2.items;
      case "closShow": return mm.closShow.items; case "closPS": return mm.closPS.items;
      case "psPaid": return mm.psPaid.items; case "overall": return mm.overall.items;
      case "lost": case "topLost": return mm.lostItems(mm.lost);
      case "missing": return evItems(mm.missing);
      default: return null;
    }
  };

  return (
    <Card className="border-0 bg-white/[0.03]">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm text-white flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: NEON }} /> {section === "meetings" ? "Between the forms" : section === "losses" ? "Where and why leads are lost" : section === "reps" ? "By salesman" : "Meeting Outcomes"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <div className="py-10 text-center text-sm text-white/40">Loading outcomes…</div>
        ) : (
          <>
            {show("summary") && (<>
            {/* 1. Close rates */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {tiles.map((t) => (
                <button key={t.label} onClick={() => open(t.label, t.r.items)} className="text-left rounded-xl bg-white/[0.04] p-4 hover:bg-white/[0.07] transition-colors">
                  <p className="text-[10px] text-white/40 uppercase tracking-wider font-semibold">{t.label}</p>
                  <p className="text-2xl font-bold text-white mt-1">{pct(t.r) == null ? "—" : `${pct(t.r)}%`}</p>
                  <p className="text-[11px] text-white/35 mt-1">{t.r.den ? `${t.r.num} of ${t.r.den}` : "no meetings yet"}</p>
                </button>
              ))}
              {([["Discovery", m.discA1, m.discA2], ["Closing", m.closA1, m.closA2]] as const).map(([k, a1, a2]) => (
                <div key={k} className="rounded-xl bg-white/[0.04] p-4 col-span-2 sm:col-span-2">
                  <p className="text-[10px] text-white/40 uppercase tracking-wider font-semibold">{k} win rate by attempt</p>
                  <div className="grid grid-cols-2 gap-3 mt-1">
                    {([["Attempt 1", a1], ["Attempt 2+", a2]] as const).map(([lbl, r]) => (
                      <button key={lbl} onClick={() => open(`${k} win rate — ${lbl}`, r.items)} className="text-left rounded-lg hover:bg-white/[0.05] p-1">
                        <p className="text-[11px] text-white/50">{lbl}</p>
                        <p className="text-lg font-bold text-white">{pct(r) == null ? "—" : `${pct(r)}%`}</p>
                        <p className="text-[11px] text-white/35">{r.den ? `${r.num} of ${r.den}` : "no meetings yet"}</p>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            </>)}

            {show("summary") && (<>
            {/* 1b. Journey tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {jx.tiles.map((t: any) => {
                const v = t.r ? (pct(t.r) == null ? "—" : `${pct(t.r)}%`) : t.text ?? (t.value == null ? "—" : t.value.toFixed(1));
                const sub = t.r ? (t.r.den ? `${t.r.num} of ${t.r.den}` : "no meetings yet") : t.sub;
                return (
                  <button key={t.label} onClick={() => t.r && open(t.label, t.r.items)} className="text-left rounded-xl bg-white/[0.04] p-4 hover:bg-white/[0.07] transition-colors">
                    <p className="text-[10px] text-white/40 uppercase tracking-wider font-semibold">{t.label}</p>
                    <p className="text-2xl font-bold text-white mt-1">{v}</p>
                    <p className="text-[11px] text-white/35 mt-1">{sub}</p>
                  </button>
                );
              })}
            </div>
            </>)}

            {show("summary") && (<>
            {/* 1c. Journey funnel */}
            <div>
              <p className="text-[10px] uppercase tracking-wider text-white/40 font-semibold mb-2">Lead journey funnel</p>
              {jx.discBookedN === 0 ? <p className="text-xs text-white/35">No discovery meetings yet.</p> : (
                <div className="space-y-1.5">
                  {jx.funnel.map(([label, set]) => {
                    const p = Math.round((set.size / jx.discBookedN) * 100);
                    return (
                      <button key={label} className="w-full text-left group" onClick={() => open(label, fOuts.filter((o) => o.lead_id && set.has(o.lead_id)).map((o) => ({ out: o, ev: fEvents.find((e) => e.id === o.event_id) })))}>
                        <div className="flex justify-between text-xs text-white/70"><span>{label}</span><span className="text-white/50">{set.size} · {p}%</span></div>
                        <div className="h-2 rounded bg-white/[0.06] mt-1 overflow-hidden">
                          <div className="h-full rounded group-hover:brightness-125" style={{ width: `${Math.min(p, 100)}%`, background: NEON }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            </>)}

            {show("meetings") && (<>
            {/* 1c. Between the forms */}
            <div className="space-y-4">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-white/40 font-semibold">Between the forms</p>
                <p className="text-[11px] text-white/40 mt-0.5">
                  Every meeting in order from one form to the next — no-shows, reschedules and extra meetings all count as a meeting. Click any number to see the meetings.
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.04] p-4">
                <p className="text-[10px] text-white/40 uppercase tracking-wider font-semibold">Meetings to close · Discovery Meeting (1) → Pay & Sign (3) paid</p>
                <p className="text-2xl font-bold text-white mt-1">
                  {between.toCloseAll == null ? "—" : between.toCloseAll.toFixed(1)}
                  <span className="text-sm font-normal text-white/45"> booked · {between.toCloseHeld == null ? "—" : between.toCloseHeld.toFixed(1)} held</span>
                </p>
                <p className="text-[11px] text-white/35 mt-1">{between.wonN ? `average across ${between.wonN} won client${between.wonN === 1 ? "" : "s"}` : "no won clients yet"}</p>
              </div>
              {between.stages.map((st) => (
                <div key={st.kind} className="rounded-xl border border-white/[0.06] p-4 space-y-3">
                  <p className="text-sm font-semibold text-white">{st.from} → {st.to} <span className="text-white/40 font-normal">· {SHORT[st.kind]} meetings</span></p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button onClick={() => open(`Reached ${st.to}`, st.reachedItems)} className="text-left rounded-lg bg-white/[0.04] p-3 hover:bg-white/[0.07]">
                      <p className="text-[10px] text-white/40 uppercase tracking-wider font-semibold">Reached {st.to}</p>
                      <p className="text-xl font-bold text-white mt-1">{st.reachedN}</p>
                      <p className="text-[11px] text-white/35">{st.dist.filter((d) => d.n).map((d) => `${d.n} after ${d.b} mtg${d.b === "1" ? "" : "s"}`).join(" · ") || "none yet"}</p>
                    </button>
                    <div className="rounded-lg bg-white/[0.04] p-3">
                      <p className="text-[10px] text-white/40 uppercase tracking-wider font-semibold">Meetings it took (avg)</p>
                      <p className="text-xl font-bold text-white mt-1">{st.avgAll == null ? "—" : st.avgAll.toFixed(1)} <span className="text-xs font-normal text-white/45">booked · {st.avgHeld == null ? "—" : st.avgHeld.toFixed(1)} held</span></p>
                      <p className="text-[11px] text-white/35">for leads that reached {st.to}</p>
                    </div>
                    <button onClick={() => open(`Lost between ${st.from} and ${st.to}`, st.lostItems)} className="text-left rounded-lg bg-white/[0.04] p-3 hover:bg-white/[0.07]">
                      <p className="text-[10px] text-white/40 uppercase tracking-wider font-semibold">Lost here</p>
                      <p className="text-xl font-bold text-red-400 mt-1">{st.lostN}</p>
                      <p className="text-[11px] text-white/35">
                        {st.lostAt.filter((d) => d.n).map((d) => `${d.n} at mtg ${d.b}`).join(" · ") || "none yet"}
                        {st.topLost ? ` · top: ${reasonLabel(st.topLost[0])}` : ""}
                      </p>
                    </button>
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-white/[0.06]">
                    <table className="w-full min-w-[900px] text-xs">
                      <thead><tr className="text-left text-white/40">
                        <th className="px-3 py-2 font-medium">Meeting # since {st.from}</th><th className="px-3 py-2 font-medium text-right">Booked</th>
                        <th className="px-3 py-2 font-medium text-right">Logged</th><th className="px-3 py-2 font-medium text-right">Show-up %</th>
                        <th className="px-3 py-2 font-medium text-right">→ {st.to} %</th><th className="px-3 py-2 font-medium text-right">Another meeting %</th>
                        <th className="px-3 py-2 font-medium text-right">Rescheduled %</th><th className="px-3 py-2 font-medium text-right">Lost %</th>
                        <th className="px-3 py-2 font-medium">Top objection</th>
                      </tr></thead>
                      <tbody>
                        {st.rows.map((r) => (
                          <tr key={r.b} className={`border-t border-white/[0.06] ${r.booked ? "text-white/80" : "text-white/30"}`}>
                            <td className="px-3 py-1.5"><button className="hover:underline" onClick={() => open(`${st.from} → ${st.to}: meeting ${r.b}`, r.items)}>Meeting {r.b}</button></td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{r.booked}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{r.logged}</td>
                            {[r.show, r.forward, r.another, r.resched, r.lost].map((x, i) => (
                              <td key={i} className="px-3 py-1.5 text-right tabular-nums">
                                <button className="hover:underline" onClick={() => open(`${st.from} → ${st.to}: meeting ${r.b}`, x.items)}>{pct(x) == null ? "—" : `${pct(x)}%`}</button>
                              </td>
                            ))}
                            <td className="px-3 py-1.5 text-white/60">{r.top ? `${reasonLabel(r.top[0])} (${r.top[1]})` : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
            </>)}

            {show("meetings") && (<>
            {/* 1d. Every meeting step */}
            <div className="space-y-4">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-white/40 font-semibold">Extra meetings before the next form</p>
                <p className="text-[11px] text-white/40 mt-0.5">
                  When a lead attends but wants another meeting before Onboarding Prep (2) or Pay &amp; Sign. Not a reschedule — the meeting happened.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {steps.needed.map((n) => (
                  <button key={n.kind + "nr"} onClick={() => open(`${SHORT[n.kind]} — wanted another meeting`, n.notReady.items)} className="text-left rounded-xl bg-white/[0.04] p-4 hover:bg-white/[0.07] transition-colors">
                    <p className="text-[10px] text-white/40 uppercase tracking-wider font-semibold">{SHORT[n.kind]}: wanted another meeting</p>
                    <p className="text-2xl font-bold text-white mt-1">{pct(n.notReady) == null ? "—" : `${pct(n.notReady)}%`}</p>
                    <p className="text-[11px] text-white/35 mt-1">
                      {n.notReady.den ? `${n.notReady.num} of ${n.notReady.den} attended` : "no meetings yet"}
                      {n.topReason ? ` · top: ${ANOTHER_MEETING_REASONS[n.topReason[0] as keyof typeof ANOTHER_MEETING_REASONS] || n.topReason[0]}` : ""}
                    </p>
                  </button>
                ))}
                {steps.needed.map((n) => (
                  <div key={n.kind + "avg"} className="rounded-xl bg-white/[0.04] p-4">
                    <p className="text-[10px] text-white/40 uppercase tracking-wider font-semibold">{SHORT[n.kind]} meetings held before {n.next}</p>
                    <p className="text-2xl font-bold text-white mt-1">{n.avgHeld == null ? "—" : n.avgHeld.toFixed(1)}</p>
                    <p className="text-[11px] text-white/35 mt-1">{n.movedN ? `average, ${n.movedN} lead${n.movedN === 1 ? "" : "s"} moved on` : "no leads moved on yet"}</p>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto rounded-lg border border-white/[0.06]">
                <table className="w-full min-w-[640px] text-xs">
                  <thead><tr className="text-left text-white/40">
                    <th className="px-3 py-2 font-medium">Extra meetings needed</th><th className="px-3 py-2 font-medium text-right">Leads</th>
                    <th className="px-3 py-2 font-medium text-right">→ next form %</th><th className="px-3 py-2 font-medium text-right">→ won client %</th>
                  </tr></thead>
                  <tbody>
                    {steps.needed.flatMap((n) => n.buckets.map((b) => (
                      <tr key={n.kind + b.b} className="border-t border-white/[0.06] text-white/80">
                        <td className="px-3 py-1.5">{SHORT[n.kind]}: {b.b === "0" ? "none (moved on from the form's meeting)" : `${b.b} extra meeting${b.b === "1" ? "" : "s"}`}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{b.leads}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums"><button className="hover:underline" onClick={() => open(`${SHORT[n.kind]} · ${b.b} extra → ${n.next}`, b.forward.items)}>{pct(b.forward) == null ? "—" : `${pct(b.forward)}%`}</button> <span className="text-white/35">({b.forward.num}/{b.forward.den})</span></td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{pct(b.won) == null ? "—" : `${pct(b.won)}%`} <span className="text-white/35">({b.won.num}/{b.won.den})</span></td>
                      </tr>
                    )))}
                  </tbody>
                </table>
              </div>

              {([["Every meeting — the form's meeting and each extra meeting", steps.byFollowup], ["Every meeting — by try (after reschedules and no-shows)", steps.byTry]] as const).map(([title, rows]) => (
                <div key={title}>
                  <p className="text-[10px] uppercase tracking-wider text-white/40 font-semibold mb-2">{title}</p>
                  <div className="overflow-x-auto rounded-lg border border-white/[0.06]">
                    <table className="w-full min-w-[900px] text-xs">
                      <thead><tr className="text-left text-white/40">
                        <th className="px-3 py-2 font-medium">Meeting</th><th className="px-3 py-2 font-medium text-right">Logged</th>
                        <th className="px-3 py-2 font-medium text-right">Show-up %</th><th className="px-3 py-2 font-medium text-right">Moved forward %</th>
                        <th className="px-3 py-2 font-medium text-right">Another meeting %</th><th className="px-3 py-2 font-medium text-right">Rescheduled %</th>
                        <th className="px-3 py-2 font-medium text-right">Lost %</th>
                        <th className="px-3 py-2 font-medium">Top objection</th>
                      </tr></thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.label} className={`border-t border-white/[0.06] ${r.n ? "text-white/80" : "text-white/30"}`}>
                            <td className="px-3 py-1.5"><button className="hover:underline text-left" onClick={() => open(r.label, r.items)}>{r.label}</button></td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{r.n}</td>
                            {[r.show, r.forward, r.another, r.resched, r.lost].map((x, i) => (
                              <td key={i} className="px-3 py-1.5 text-right tabular-nums">
                                <button className="hover:underline" onClick={() => open(r.label, x.items)}>{pct(x) == null ? "—" : `${pct(x)}%`}</button>
                              </td>
                            ))}
                            <td className="px-3 py-1.5 text-white/60">{r.topLost ? `${reasonLabel(r.topLost[0])} (${r.topLost[1]})` : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
              <p className="text-[11px] text-white/35">"Moved forward" = discovery → Onboarding Prep (2), closing → Pay &amp; Sign sent. Percentages are of logged outcomes for that meeting.</p>
            </div>
            </>)}

            {show("losses") && (<>
            {/* 2. Where lost */}
            <div>
              <p className="text-[10px] uppercase tracking-wider text-white/40 font-semibold mb-2">Where leads are lost</p>
              {m.lost.length === 0 ? <p className="text-xs text-white/35">No lost outcomes yet.</p> : (
                <div className="space-y-1.5">
                  {stageRows.map(({ s, os }) => {
                    const p = Math.round((os.length / m.lost.length) * 100);
                    return (
                      <button key={s} onClick={() => open(`Lost at ${s}`, m.lostItems(os))} className="w-full text-left group">
                        <div className="flex justify-between text-xs text-white/70"><span>{s}</span><span className="text-white/50">{os.length} · {p}%</span></div>
                        <div className="h-2 rounded bg-white/[0.06] mt-1 overflow-hidden">
                          <div className="h-full rounded group-hover:brightness-125" style={{ width: `${p}%`, background: NEON }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            </>)}

            {show("losses") && (<>
            {/* 2b. Lost on which meeting */}
            <div>
              <p className="text-[10px] uppercase tracking-wider text-white/40 font-semibold mb-2">Lost on which meeting</p>
              {jx.meetingLostN === 0 ? <p className="text-xs text-white/35">No lost meetings yet.</p> : (
                <div className="space-y-1.5">
                  {jx.buckets.map(({ b, os, first, resched }) => {
                    const p = Math.round((os.length / jx.meetingLostN) * 100);
                    const pf = (first.length / jx.meetingLostN) * 100, pr = (resched.length / jx.meetingLostN) * 100;
                    return (
                      <button key={b} onClick={() => open(`Lost on meeting ${b}`, m.lostItems(os))} className="w-full text-left group">
                        <div className="flex justify-between text-xs text-white/70">
                          <span>Meeting {b}</span>
                          <span className="text-white/50">{os.length} · {p}% <span className="text-white/35">({first.length} first attempt · {resched.length} rescheduled)</span></span>
                        </div>
                        <div className="h-2 rounded bg-white/[0.06] mt-1 overflow-hidden flex">
                          <div className="h-full group-hover:brightness-125" style={{ width: `${pf}%`, background: NEON }} />
                          <div className="h-full group-hover:brightness-125" style={{ width: `${pr}%`, background: "hsl(38,92%,58%)" }} />
                        </div>
                      </button>
                    );
                  })}
                  <p className="text-[10px] text-white/35 flex gap-3 pt-1">
                    <span><span className="inline-block h-2 w-2 rounded-sm mr-1" style={{ background: NEON }} />First attempt</span>
                    <span><span className="inline-block h-2 w-2 rounded-sm mr-1" style={{ background: "hsl(38,92%,58%)" }} />Rescheduled attempt</span>
                  </p>
                </div>
              )}
            </div>
            </>)}

            {show("losses") && (<>
            {/* 3. Why lost */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <p className="text-[10px] uppercase tracking-wider text-white/40 font-semibold">Why leads are lost</p>
                <div className="flex rounded-md border border-white/10 overflow-hidden text-[11px]">
                  {[["Main reason only", false], ["All reasons mentioned", true]].map(([lbl, v]) => (
                    <button key={String(lbl)} onClick={() => setAllReasons(v as boolean)}
                      className={`px-2.5 py-1 ${allReasons === v ? "bg-white/10 text-white" : "text-white/50 hover:bg-white/[0.05]"}`}>{lbl as string}</button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto rounded-lg border border-white/[0.06]">
                <table className="w-full text-xs min-w-[560px]">
                  <thead><tr className="text-white/40 text-left">
                    <th className="p-2 font-medium">Reason</th>
                    {RCOLS.map((c) => <th key={c.key} className="p-2 font-medium text-right">{c.label}</th>)}
                    <th className="p-2 font-medium text-right">Total</th>
                  </tr></thead>
                  <tbody>
                    {Array.from(new Set([...reasonKeys(), ...lostAt(null).flatMap((o) => reasonsOf(o))])).map((rk) => {
                      const cells = [...RCOLS.map((c) => c.key), null].map((k) => {
                        const base = lostAt(k);
                        const hits = base.filter((o) => reasonsOf(o).includes(rk));
                        return { k, base, hits };
                      });
                      const zero = cells[cells.length - 1].hits.length === 0;
                      return (
                        <tr key={rk} className={`border-t border-white/[0.04] ${zero ? "opacity-35" : ""}`}>
                          <td className="p-2 text-white/80">{reasonLabel(rk)}</td>
                          {cells.map(({ k, base, hits }) => (
                            <td key={k ?? "total"} className="p-2 text-right">
                              {hits.length ? (
                                <button className="text-white/80 hover:underline"
                                  onClick={() => open(`${reasonLabel(rk)} — ${k ? SHORT[k] : "All stages"}`, m.lostItems(hits))}>
                                  {hits.length} <span className="text-white/40">({Math.round((hits.length / base.length) * 100)}%)</span>
                                </button>
                              ) : <span className="text-white/30">0</span>}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            {/* 4. Objections (Dec 31 2026) */}
            {(() => {
              const fo = repFilter && repFilter !== "all" ? objs.filter((o) => o.user_id === repFilter) : objs;
              const OCOLS = [{ key: "call", label: "Calls" }, { key: "discovery", label: "Discovery" }, { key: "closing", label: "Closing" }];
              const colOf = (o: typeof fo[number]) => (o.meeting_kind === "discovery" || o.meeting_kind === "closing" ? o.meeting_kind : "call");
              const cats = Array.from(new Set(fo.map((o) => o.objection_category))).map((c) => {
                const rows = fo.filter((o) => o.objection_category === c);
                return { c, rows, lost: rows.filter((o) => /lost/i.test(o.outcome_logged || "")).length };
              }).sort((a, b) => b.rows.length - a.rows.length);
              return (
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-white/40 font-semibold mb-1">Objections they raised</p>
                  <p className="mb-2 text-[11px] text-white/45">Every objection logged on a call, a meeting outcome or the Lost lead form, where it came up, and how many of those leads were lost.</p>
                  {cats.length === 0 ? <p className="text-xs text-white/40">No objections logged in this period.</p> : (
                    <div className="overflow-x-auto rounded-lg border border-white/[0.06]">
                      <table className="w-full text-xs min-w-[520px]">
                        <thead><tr className="text-white/40 text-left">
                          <th className="p-2 font-medium">Objection</th>
                          {OCOLS.map((c) => <th key={c.key} className="p-2 font-medium text-right">{c.label}</th>)}
                          <th className="p-2 font-medium text-right">Total</th>
                          <th className="p-2 font-medium text-right">Lost after it</th>
                        </tr></thead>
                        <tbody>
                          {cats.map(({ c, rows, lost }) => (
                            <tr key={c} className="border-t border-white/[0.04]">
                              <td className="p-2 text-white/80">{objectionLabel(c)}</td>
                              {OCOLS.map((k) => { const n = rows.filter((o) => colOf(o) === k.key).length; return <td key={k.key} className="p-2 text-right text-white/70">{n || <span className="text-white/30">0</span>}</td>; })}
                              <td className="p-2 text-right font-semibold text-white">{rows.length}</td>
                              <td className="p-2 text-right text-white/70">{lost ? `${lost} (${Math.round((lost / rows.length) * 100)}%)` : <span className="text-white/30">0</span>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })()}
            </>)}

            {show("reps") && (<>
            {/* 4. By salesman */}
            {!repUserId && <div>
              <p className="text-[10px] uppercase tracking-wider text-white/40 font-semibold mb-2">By salesman</p>
              <div className="overflow-x-auto rounded-lg border border-white/[0.06]">
                <table className="w-full text-xs min-w-[900px]">
                  <thead><tr className="text-white/40 text-left">
                    {COLS.map((c) => (
                      <th key={c.key} className="p-2 font-medium cursor-pointer select-none whitespace-nowrap hover:text-white/70"
                        onClick={() => { if (sortKey === c.key) setSortAsc(!sortAsc); else { setSortKey(c.key); setSortAsc(false); } }}>
                        {c.label}{sortKey === c.key ? (sortAsc ? " ▲" : " ▼") : ""}
                      </th>
                    ))}
                  </tr></thead>
                  <tbody>
                    {sortedReps.map((row) => (
                      <tr key={row.id} className={`border-t border-white/[0.04] ${repFilter === row.id ? "bg-white/[0.05]" : ""}`}>
                        {COLS.map((c) => {
                          const v = (row as any)[c.key];
                          if (c.key === "name") return (
                            <td key={c.key} className="p-2"><button className="text-white hover:underline" onClick={() => onRepSelect(row.id)}>{v}</button></td>
                          );
                          const isPct = ["discShow", "discForm2", "closShow", "closPS", "psPaid", "overall"].includes(c.key);
                          const display = isPct ? (v == null ? "—" : `${v}%`) : (v === "" ? "—" : v);
                          const items = repCellItems(row, c.key);
                          const red = c.key === "missing" && v > 0;
                          return (
                            <td key={c.key} className={`p-2 whitespace-nowrap ${red ? "text-red-400 font-semibold" : "text-white/75"}`}>
                              {items && items.length ? (
                                <button className="hover:underline" onClick={() => open(`${row.name} — ${c.label}`, items)}>{display}</button>
                              ) : display}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>}
            </>)}

            {show("reps") && (<>
            {/* 4b. Lead journeys */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <p className="text-[10px] uppercase tracking-wider text-white/40 font-semibold">Lead journeys ({jRows.length})</p>
                <input value={jSearch} onChange={(e) => setJSearch(e.target.value)} placeholder="Search business, salesman, status…"
                  className="h-8 w-64 max-w-full rounded-md border border-white/10 bg-white/[0.04] px-2.5 text-xs text-white placeholder:text-white/30" />
              </div>
              <div className="overflow-x-auto rounded-lg border border-white/[0.06] max-h-[520px] overflow-y-auto">
                <table className="w-full text-xs min-w-[1400px]">
                  <thead><tr className="text-white/40 text-left">
                    {JCOLS.map((c) => (
                      <th key={c.key} className="p-2 font-medium cursor-pointer select-none whitespace-nowrap hover:text-white/70"
                        onClick={() => { if (jSortKey === c.key) setJSortAsc(!jSortAsc); else { setJSortKey(c.key); setJSortAsc(false); } }}>
                        {c.label}{jSortKey === c.key ? (jSortAsc ? " ▲" : " ▼") : ""}
                      </th>
                    ))}
                  </tr></thead>
                  <tbody>
                    {jRows.length === 0 && <tr><td colSpan={JCOLS.length} className="p-3 text-white/35">No lead journeys yet.</td></tr>}
                    {jRows.map((row: any) => (
                      <tr key={row.id} onClick={() => setProfileLeadId(row.id)} className="border-t border-white/[0.04] cursor-pointer hover:bg-white/[0.04]">
                        {JCOLS.map((c) => {
                          const v = row[c.key];
                          const cls = c.key === "status" ? (row.j.status === "won" ? "text-emerald-400" : row.j.status === "lost" ? "text-red-400" : "text-white/60") : c.key === "business" ? "text-white" : "text-white/75";
                          return <td key={c.key} className={`p-2 whitespace-nowrap ${cls}`}>{c.key === "attendance" ? (v == null ? "—" : `${v}%`) : v}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            </>)}
          </>
        )}
      </CardContent>

      <CustomerProfilePanel open={!!profileLeadId} onOpenChange={(v) => { if (!v) setProfileLeadId(null); }} leadId={profileLeadId} />

      {/* 5. Drill-down */}
      <Sheet open={!!drill} onOpenChange={(o) => { if (!o) setDrill(null); }}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader><SheetTitle>{drill?.title}</SheetTitle></SheetHeader>
          <p className="text-xs text-muted-foreground mt-1">{drill?.items.length ?? 0} meeting{drill?.items.length === 1 ? "" : "s"}</p>
          <div className="mt-4 space-y-2">
            {drill?.items.length === 0 && <p className="text-sm text-muted-foreground">No meetings here.</p>}
            {drill?.items.map(({ ev, out }, i) => {
              const leadId = out?.lead_id ?? ev?.lead_id ?? null;
              const lead = leadId ? leads.get(leadId) : undefined;
              const repId = out?.rep_user_id ?? ev?.user_id;
              const kind = out?.meeting_kind ?? ev?.meeting_kind ?? "";
              const att = out?.attendance ?? ev?.attendance;
              const reasons = out?.result === "lost"
                ? (out.lost_reasons?.length ? out.lost_reasons : out.primary_lost_reason ? [out.primary_lost_reason] : []).map(reasonLabel)
                : out?.reschedule_reason ? [RESCHEDULE_REASONS[out.reschedule_reason as keyof typeof RESCHEDULE_REASONS] || out.reschedule_reason] : [];
              return (
                <div key={(out?.id ?? ev?.id ?? "") + i} className="rounded-lg border border-border bg-muted/20 p-3 text-xs space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium text-foreground truncate">{lead?.business_name || "Unknown lead"}</span>
                    <span className="text-muted-foreground whitespace-nowrap">{ev ? new Date(ev.starts_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : out ? new Date(out.logged_at).toLocaleDateString() : ""}</span>
                  </div>
                  <div className="text-muted-foreground">
                    {(repId && repName.get(repId)) || "Unknown rep"} · {kindLabel(kind, out?.attempt_number ?? ev?.attempt_number)}
                    {kind && MEETING_KINDS[kind as keyof typeof MEETING_KINDS] ? "" : ""}
                  </div>
                  <div className="text-muted-foreground">
                    Attendance: {att ? att.replace(/_/g, " ") : "—"} · Result: {out ? out.result : "no outcome logged"}
                  </div>
                  {reasons.length > 0 && <div className="text-foreground/80">Reasons: {reasons.join(", ")}</div>}
                  {out?.notes && <div className="text-foreground/70 whitespace-pre-wrap">Note: {out.notes}</div>}
                </div>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    </Card>
  );
}
