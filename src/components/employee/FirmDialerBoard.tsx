// Dec 23 2026 (Niko): the firm Dialer's selling point — lanes, Today's 10 and the one-page briefing.
// Shown only in financial firm accounts (RIA, BD advisor, hybrid, insurance). Rules: src/lib/leadScore.ts,
// src/lib/voiceRules.ts, src/lib/firmLeadColumns.ts (tested in src/test/firmDialer.test.ts).
import { Fragment, useContext, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { canContact } from "@/lib/voiceRules";
import { scoreLead, laneOf, todaysTen, whyToday, LANE_LABEL, type Lane, type ScoreResult } from "@/lib/leadScore";
import { buildBriefing } from "@/lib/firmLeadColumns";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Phone, Sparkles, ShieldCheck, FileText, Map as MapIcon, Gauge } from "lucide-react";
import { FirmSessionContext } from "@/lib/firmTeam";
import { FirmLeadExtras, useFirmExtrasData } from "./FirmLeadExtras";
import { FirmSpeedBoard } from "./FirmSpeedBoard";
import { STATE_TILES, stateCounts, nextInSession, outcomeLoggedSince } from "@/lib/firmDialerExtras";
import { rowFacts, openerFrom, raisedHandAt, isHandRaised, minutesAgo, promiseStatus, weekWins } from "@/lib/firmNiche";
import { FirmBookScan } from "./FirmBookScan";
import { FirmDialReady } from "./FirmDialReady";
import { FirmColdKit } from "./FirmColdKit";
import { FirmDialerInsights } from "./FirmDialerInsights";
import { FirmPractice } from "./FirmPractice";
import { isResting, notYet, backups } from "@/lib/firmCold";
import { BookOpen, Flame, Trophy, BarChart3, Mic } from "lucide-react";
import { toast } from "sonner";

const db = supabase as any;
type AnyLead = Record<string, any> & { id: string };
interface Outcome { lead_id: string | null; outcome: string; logged_at?: string | null; user_id?: string | null }

const chipTone: Record<string, string> = { ok: "hsl(142,72%,55%)", warn: "hsl(38,95%,60%)", block: "hsl(0,85%,65%)" };

export function FirmDialerBoard({ leads, outcomes, onOpen, onCall }: { leads: AnyLead[]; outcomes: Outcome[]; onOpen: (l: AnyLead) => void; onCall?: (l: AnyLead) => void }) {
  const scope = getAccountScope();
  const firmType = scope?.firmType || "ria";
  const [win, setWin] = useState<{ start?: string | null; end?: string | null }>({});
  const [dnc, setDnc] = useState<Set<string>>(new Set());
  const [brief, setBrief] = useState<AnyLead | null>(null);
  const [speed, setSpeed] = useState(5);
  const [now, setNow] = useState(() => new Date());
  const session = useContext(FirmSessionContext);
  const extras = useFirmExtrasData();
  const [view, setView] = useState<"list" | "map" | "team" | "book" | "insights" | "practice">("list");
  const [booked, setBooked] = useState<Map<string, string>>(new Map());
  const [team, setTeam] = useState<{ user_id: string; full_name: string; states?: string[] | null; license?: string | null; position?: string | null; status?: string | null }[]>([]);
  const [myId, setMyId] = useState<string | null>(null);
  const [dset, setDset] = useState<any>({});
  const [stateF, setStateF] = useState<string | null>(null);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);

  useEffect(() => {
    if (!scope?.clientId) return;
    // select("*") so this works before and after the dialer_settings column exists.
    db.from("firm_compliance_settings").select("*").eq("client_id", scope.clientId).maybeSingle()
      .then(({ data }: any) => { setWin({ start: data?.calling_start, end: data?.calling_end }); setSpeed(Number(data?.dialer_settings?.speed_goal_minutes) || 5); setDset(data?.dialer_settings || {}); }).catch(() => {});
    supabase.auth.getUser().then(({ data }) => setMyId(data.user?.id || null)).catch(() => {});
    db.from("firm_dnc").select("phone_normalized").eq("client_id", scope.clientId).limit(5000)
      .then(({ data }: any) => setDnc(new Set((data || []).map((r: any) => String(r.phone_normalized || "").replace(/\D/g, "").slice(-10))))).catch(() => {});
    // Dec 26 2026 (Wave 1): a lead who booked in the last 24h is a hand-raiser and jumps the line.
    db.from("firm_bdr_calendar_events").select("lead_id, created_at").eq("client_id", scope.clientId).not("lead_id", "is", null)
      .gte("created_at", new Date(Date.now() - 86_400_000).toISOString()).limit(500)
      .then(({ data }: any) => { const m = new Map<string, string>(); for (const r of data || []) if (!m.has(r.lead_id) || m.get(r.lead_id)! < r.created_at) m.set(r.lead_id, r.created_at); setBooked(m); }).catch(() => {});
    db.from("firm_team_members").select("user_id, full_name, status, states, license, position").eq("client_id", scope.clientId).not("user_id", "is", null)
      .then(({ data }: any) => setTeam((data || []).filter((r: any) => r.status !== "removed"))).catch(() => {});
  }, [scope?.clientId]);

  const rows = useMemo(() => {
    const byLead = new Map<string, Outcome[]>();
    for (const o of outcomes) if (o.lead_id) (byLead.get(o.lead_id) || byLead.set(o.lead_id, []).get(o.lead_id)!).push(o);
    return leads.filter((l) => !l.closed_out_at && !l.released_at).map((l) => {
      const os = byLead.get(l.id) || [];
      const day = os.filter((o) => o.logged_at && now.getTime() - Date.parse(o.logged_at) < 86_400_000).length;
      const phone = String(l.phone || l.owner_direct_phone || l.front_desk_phone || "").replace(/\D/g, "").slice(-10);
      const isDnc = !!phone && dnc.has(phone);
      const medicareCold = /medicare/i.test(String(l.intake?.product_line || l.niche || "")) && !l.intake?.permission_to_contact && !/form|inbound|request/i.test(String(l.lead_source || ""));
      const mailOnly = l.contact_basis === "mail_only";
      const contact = canContact({ channel: "call", state: l.state, now, attempts24h: day, dnc: isDnc, medicareCold, firmStart: win.start, firmEnd: win.end, mode: "enforce" });
      const score: ScoreResult = scoreLead(l as any, firmType, { now, attempts: os.length, lastOutcome: os[0]?.outcome, lastOutcomeAt: os[0]?.logged_at, dnc: isDnc, medicareCold, mailOnly });
      const inbound = /form|inbound|webhook|vendor|website|referral|campaign/i.test(`${l.lead_source || ""} ${l.source_type || ""}`) || l.contact_basis === "inquiry" || l.contact_basis === "consented";
      let lane: Lane = laneOf({ score, createdAt: l.created_at, callbackAt: l.callback_at, callable: contact.level !== "block" && !mailOnly, inbound, touched: os.length > 0 }, now, speed);
      const raisedAt = raisedHandAt(l, booked.get(l.id) ? [{ created_at: booked.get(l.id)! }] : []);
      const raised = isHandRaised(raisedAt, os[0]?.logged_at, now) && lane !== "blocked" && lane !== "later";
      if (raised) lane = "now";
      // Dec 26 2026 (cold calling): a lead waiting for its next try, or resting 90 days, isn't callable yet.
      if (!raised && lane !== "blocked" && lane !== "callback" && (notYet(l, now) || isResting(l, now))) lane = "later";
      const promise = l.callback_at && lane !== "blocked" ? promiseStatus(l.callback_at, now) : null;
      return { lead: l, contact, score, lane, attempts: os.length, createdAt: l.created_at, callbackAt: l.callback_at, lastOutcome: os[0]?.outcome as string | undefined, raisedAt: raised ? raisedAt : null, promise };
    });
  }, [leads, outcomes, dnc, win, now, firmType, speed, booked]);

  const counts = useMemo(() => { const c: Record<Lane, number> = { now: 0, callback: 0, ready: 0, later: 0, blocked: 0 }; for (const r of rows) c[r.lane]++; return c; }, [rows]);
  const shown = useMemo(() => (stateF ? rows.filter((r) => String(r.lead.state || "").toUpperCase() === stateF) : rows), [rows, stateF]);
  const top = useMemo(() => todaysTen(shown), [shown]);
  const byState = useMemo(() => stateCounts(rows.filter((r) => r.lane !== "blocked").map((r) => r.lead as { state?: string | null })), [rows]);
  const maxState = Math.max(1, ...Object.values(byState));
  // Power session: walk Today's 10 one at a time; logging an outcome moves to the next callable lead.
  const [sess, setSess] = useState<{ queue: string[]; idx: number; startCount: number } | null>(null);
  const countFor = (id: string) => outcomes.filter((o) => o.lead_id === id).length;
  const callableId = (id: string) => rows.find((r) => r.lead.id === id)?.contact.level !== "block";
  const startSession = () => { const q = top.map((r) => r.lead.id); const i = nextInSession(q, -1, callableId); if (i >= 0) setSess({ queue: q, idx: i, startCount: countFor(q[i]) }); };
  const advance = () => setSess((s) => { if (!s) return s; const i = nextInSession(s.queue, s.idx, callableId); return i < 0 ? null : { ...s, idx: i, startCount: countFor(s.queue[i]) }; });
  const curId = sess ? sess.queue[sess.idx] : null;
  const curCount = curId ? countFor(curId) : 0;
  useEffect(() => { if (sess && curId && outcomeLoggedSince(curCount, sess.startCount)) advance(); }, [curCount]);
  const cur = curId ? rows.find((r) => r.lead.id === curId) : null;
  const why = (r: (typeof rows)[number]) => (isResting(r.lead, now) ? `Resting until ${new Date(r.lead.intake.rest_until).toLocaleDateString()}` : notYet(r.lead, now) ? `Next try ${new Date(r.lead.intake.next_try_at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}` : r.raisedAt ? `Raised hand ${minutesAgo(r.raisedAt, now)}` : r.promise && r.lane === "callback" ? r.promise.label : r.promise?.due ? r.promise.label : whyToday(r));
  const facts = (l: AnyLead) => rowFacts(l, firmType).map((f) => f.value).join(" · ");
  const wins = useMemo(() => weekWins(outcomes, now), [outcomes, now]);
  const missed = useMemo(() => rows.filter((r) => r.promise?.missed), [rows]);
  const giveTo = async (leadId: string, userId: string) => {
    if (!scope?.clientId || !userId) return;
    const { error } = await db.rpc("firm_reassign_leads", { _lead_ids: [leadId], _new_user: userId, p_client_id: scope.clientId });
    if (error) toast.error(error.message); else toast.success("Handed to the backup rep");
  };
  const existingNames = useMemo(() => new Set(leads.map((l) => String(l.owner_name || l.business_name || "").toLowerCase())), [leads]);
  const b = brief ? rows.find((r) => r.lead.id === brief.id) : null;
  const briefing = b ? buildBriefing(b.lead, firmType, { score: b.score, contact: b.contact.reasons }) : null;

  const card = "rounded-xl border border-white/10 bg-white/[0.03]";
  return (
    <section className={`${card} p-3`} data-tour="todays-ten">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/60"><Sparkles className="h-3.5 w-3.5 text-[hsl(197,100%,65%)]" /> Today's 10</p>
        <div className="ml-auto flex flex-wrap gap-1.5 text-[11px]">
          {(Object.keys(LANE_LABEL) as Lane[]).map((k) => (
            <span key={k} className={`rounded-full border px-2 py-0.5 ${k === "now" && counts.now ? "border-[hsla(0,85%,60%,.5)] text-[hsl(0,85%,72%)]" : "border-white/10 text-white/55"}`}>{LANE_LABEL[k]} · <b className="text-white/85">{counts[k]}</b></span>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          <FirmDialReady leadCount={leads.length} />
          {session.canManageTeam && <button type="button" onClick={() => setView(view === "insights" ? "list" : "insights")} className={`rounded-md border px-2 py-0.5 text-[11px] ${view === "insights" ? "border-white/30 text-white" : "border-white/10 text-white/55"}`}><BarChart3 className="mr-1 inline h-3 w-3" />Insights</button>}
          {dset.practice_bot && <button type="button" onClick={() => setView(view === "practice" ? "list" : "practice")} className={`rounded-md border px-2 py-0.5 text-[11px] ${view === "practice" ? "border-white/30 text-white" : "border-white/10 text-white/55"}`}><Mic className="mr-1 inline h-3 w-3" />Practice</button>}
          <button type="button" onClick={() => setView(view === "book" ? "list" : "book")} className={`rounded-md border px-2 py-0.5 text-[11px] ${view === "book" ? "border-white/30 text-white" : "border-white/10 text-white/55"}`}><BookOpen className="mr-1 inline h-3 w-3" />Scan client book</button>
          <button type="button" onClick={() => setView(view === "map" ? "list" : "map")} className={`rounded-md border px-2 py-0.5 text-[11px] ${view === "map" ? "border-white/30 text-white" : "border-white/10 text-white/55"}`}><MapIcon className="mr-1 inline h-3 w-3" />Map</button>
          {session.canManageTeam && <button type="button" onClick={() => setView(view === "team" ? "list" : "team")} className={`rounded-md border px-2 py-0.5 text-[11px] ${view === "team" ? "border-white/30 text-white" : "border-white/10 text-white/55"}`}><Gauge className="mr-1 inline h-3 w-3" />Team speed</button>}
        </div>
      </div>
      {view === "map" && (
        <div className="mb-3">
          <div className="grid gap-[3px]" style={{ gridTemplateColumns: "repeat(11, minmax(0, 1fr))" }}>
            {Array.from({ length: 8 * 11 }, (_, i) => {
              const t = STATE_TILES.find(([, r, c]) => r * 11 + c === i);
              if (!t) return <span key={i} />;
              const n = byState[t[0]] || 0;
              const on = stateF === t[0];
              return (
                <button key={i} type="button" disabled={!n} onClick={() => setStateF(on ? null : t[0])} title={`${t[0]}: ${n} leads`}
                  className={`aspect-square rounded-[4px] text-[9px] font-semibold leading-tight ${on ? "ring-2 ring-white" : ""} ${n ? "text-white" : "text-white/25"}`}
                  style={{ background: n ? `hsla(197,100%,55%,${0.18 + 0.7 * (n / maxState)})` : "rgba(255,255,255,.03)" }}>
                  {t[0]}{n ? <span className="block text-[8px] font-normal opacity-80">{n}</span> : null}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[10.5px] text-white/40">{stateF ? <>Showing {stateF} only · <button type="button" className="underline" onClick={() => setStateF(null)}>show all</button></> : "Tap a state to see only its leads."}</p>
        </div>
      )}
      {view === "book" && <FirmBookScan existingLeadNames={existingNames} />}
      {view === "insights" && <FirmDialerInsights leads={leads} lastOutcome={(id) => rows.find((r) => r.lead.id === id)?.lastOutcome} firm={extras.firm} />}
      {view === "practice" && <FirmPractice cap={Number(dset.practice_daily_cap) || 20} canManage={session.canManageTeam} />}
      {view === "list" && (
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-white/60">
          <span className="flex items-center gap-1 font-semibold text-white/80"><Trophy className="h-3.5 w-3.5 text-[hsl(45,95%,60%)]" />Today</span>
          <span>{wins.today.calls} calls · {wins.today.talked} talked · {wins.today.booked} booked</span>
          {wins.today.personalBest && wins.today.calls >= 5 && <span className="text-[hsl(45,95%,65%)]">Personal best</span>}
          {wins.streakDays > 1 && <span><Flame className="mr-0.5 inline h-3 w-3 text-[hsl(20,95%,60%)]" />{wins.streakDays}-day streak</span>}
          <span className="ml-auto">This week: {wins.week.booked} booked{wins.lastWeek.booked || wins.week.booked ? ` (${wins.week.booked - wins.lastWeek.booked >= 0 ? "+" : ""}${wins.week.booked - wins.lastWeek.booked} vs last week)` : ""}{wins.week.rescued ? ` · ${wins.week.rescued} no-show rescued` : ""}</span>
        </div>
      )}
      {view === "list" && session.canManageTeam && missed.length > 0 && (
        <div className="mb-2 rounded-lg border border-[hsla(0,85%,60%,.35)] bg-[hsla(0,85%,60%,.06)] p-2">
          <p className="text-[11px] font-semibold text-[hsl(0,85%,72%)]">{missed.length} missed callback promise{missed.length === 1 ? "" : "s"}</p>
          <ul className="mt-1 space-y-1">
            {missed.slice(0, 5).map((r) => (
              <li key={r.lead.id} className="flex items-center gap-2 text-[12px] text-white/80">
                <span className="min-w-0 flex-1 truncate">{r.lead.owner_name || r.lead.business_name} · <span className="text-white/50">{r.promise!.label}</span></span>
                <select defaultValue="" onChange={(e) => giveTo(r.lead.id, e.target.value)} className="rounded border border-white/15 bg-transparent px-1 py-0.5 text-[11px] text-white/80">
                  <option value="" disabled>Give to backup…</option>
                  {backups(team, r.lead, r.lead.user_id).map((m) => <option key={m.user_id} value={m.user_id} className="bg-[hsl(220,35%,9%)]">{m.full_name}</option>)}
                </select>
              </li>
            ))}
          </ul>
        </div>
      )}
      {view === "list" && top.length > 0 && !sess && (
        <button type="button" onClick={startSession} className="mb-2 w-full rounded-md border border-[hsla(142,72%,50%,.4)] bg-[hsla(142,72%,50%,.08)] py-1.5 text-[12px] font-semibold text-[hsl(142,72%,65%)]"><Phone className="mr-1 inline h-3.5 w-3.5" /> Start calling Today's 10</button>
      )}
      {sess && cur && (
        <div className="mb-3 rounded-lg border border-[hsla(142,72%,50%,.4)] bg-[hsla(142,72%,50%,.06)] p-2.5">
          <div className="flex items-center justify-between text-[11px] text-white/55"><span>Call {sess.idx + 1} of {sess.queue.length}</span><button type="button" onClick={() => setSess(null)} className="underline">End session</button></div>
          <p className="mt-1 text-sm font-semibold text-white">{cur.lead.owner_name || cur.lead.business_name}</p>
          <p className="text-[12px] text-white/55">{why(cur)}</p>
          {facts(cur.lead) && <p className="text-[11px] text-white/45">{facts(cur.lead)}</p>}
          <p className="mt-0.5 text-[11px]" style={{ color: chipTone[cur.contact.level] }}>{cur.contact.level === "ok" ? (cur.lane === "callback" ? "Call back" : "OK to call") : cur.contact.reasons.map(shortReason).join(" · ")}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {onCall && cur.contact.level !== "block" && <button type="button" onClick={() => onCall(cur.lead)} className="rounded-md bg-[hsl(142,72%,40%)] px-3 py-1.5 text-[12px] font-semibold text-white"><Phone className="mr-1 inline h-3.5 w-3.5" />Call</button>}
            <button type="button" onClick={() => setBrief(cur.lead)} className="rounded-md border border-white/15 px-3 py-1.5 text-[12px] text-white/85">Briefing</button>
            <button type="button" onClick={() => onOpen(cur.lead)} className="rounded-md border border-white/15 px-3 py-1.5 text-[12px] text-white/85">Log outcome</button>
            <button type="button" onClick={advance} className="rounded-md px-3 py-1.5 text-[12px] text-white/55">Skip</button>
          </div>
          <p className="mt-1 text-[10.5px] text-white/40">Logging an outcome moves you to the next lead. One line at a time; leads outside calling hours are skipped.</p>
        </div>
      )}
      {view === "book" || view === "insights" || view === "practice" ? null : view === "team" && scope?.clientId ? <FirmSpeedBoard clientId={scope.clientId} goalMinutes={speed} /> : top.length === 0 ? (
        <p className="py-3 text-center text-xs text-white/45">Nothing to call right now. New leads, due callbacks and your best leads show here first.</p>
      ) : (
        <ol className="divide-y divide-white/[0.06]">
          {top.map((r, i) => (
            <li key={r.lead.id} className="flex items-center gap-2 py-1.5">
              <span className="w-5 text-right text-[11px] tabular-nums text-white/35">{i + 1}</span>
              <button type="button" onClick={() => onOpen(r.lead)} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[13px] font-semibold text-white">{r.lead.owner_name || r.lead.business_name}</span>
                <span className={`block truncate text-[11px] ${r.raisedAt ? "text-[hsl(20,95%,65%)]" : r.promise?.missed ? "text-[hsl(0,85%,70%)]" : "text-white/50"}`}>{r.raisedAt && <Flame className="mr-0.5 inline h-3 w-3" />}{why(r)}</span>
                {facts(r.lead) && <span className="block truncate text-[10.5px] text-white/40">{facts(r.lead)}</span>}
              </button>
              <span className="hidden sm:inline rounded-md px-1.5 py-0.5 text-[10px] font-semibold" style={{ color: chipTone[r.contact.level], background: "rgba(255,255,255,.04)" }} title={r.contact.reasons.join(" · ")}>
                {r.contact.level === "ok" ? (r.lane === "callback" ? "Call back" : "Call now") : shortReason(r.contact.reasons[0])}
              </span>
              <span className="w-8 text-right text-[12px] font-bold tabular-nums text-[hsl(197,100%,70%)]">{r.score.score}</span>
              <button type="button" onClick={() => setBrief(r.lead)} className="rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/75 hover:text-white" aria-label="Open briefing"><FileText className="h-3.5 w-3.5" /></button>
              {onCall && r.contact.level !== "block" && (
                <button type="button" onClick={() => onCall(r.lead)} className="rounded-md bg-[hsl(142,72%,40%)] px-2 py-1 text-[11px] font-semibold text-white" aria-label="Call"><Phone className="h-3.5 w-3.5" /></button>
              )}
            </li>
          ))}
        </ol>
      )}

      <Sheet open={!!brief} onOpenChange={(o) => !o && setBrief(null)}>
        <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto border-white/10 bg-[hsl(220,35%,9%)] text-white">
          {briefing && b && (
            <>
              <SheetHeader><SheetTitle className="text-white">Pre-call briefing</SheetTitle></SheetHeader>
              <p className="mt-2 text-sm font-semibold text-white">{briefing.header}</p>
              {b.score.reasons.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{b.score.reasons.map((x) => <span key={x} className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] text-white/75">{x}</span>)}</div>}
              {briefing.theirWords && <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] p-2.5"><p className="text-[10px] font-bold uppercase tracking-wider text-white/45">In their words</p><p className="mt-1 text-[13px] text-white/85">{briefing.theirWords}</p></div>}
              {openerFrom(b.lead, firmType) && <div className="mt-3 rounded-lg border border-[hsla(197,100%,60%,.3)] bg-[hsla(197,100%,60%,.06)] p-2.5"><p className="text-[10px] font-bold uppercase tracking-wider text-[hsl(197,100%,70%)]">Open with</p><p className="mt-1 text-[13px] text-white/85">{openerFrom(b.lead, firmType)}</p></div>}
              {b.promise && <p className="mt-2 text-[12px] text-white/60">{b.promise.label}</p>}
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[13px]">
                {briefing.facts.map((f) => <Fragment key={f.label}><dt className="text-white/45">{f.label}</dt><dd className="text-white/90">{f.value}</dd></Fragment>)}
              </dl>
              <div className="mt-4"><p className="text-[10px] font-bold uppercase tracking-wider text-[hsl(142,72%,60%)]">Ask</p><ul className="mt-1 space-y-1 text-[13px] text-white/85">{briefing.ask.map((x) => <li key={x}>• {x}</li>)}</ul></div>
              <div className="mt-3"><p className="text-[10px] font-bold uppercase tracking-wider text-[hsl(0,85%,70%)]">Avoid</p><ul className="mt-1 space-y-1 text-[13px] text-white/75">{briefing.avoid.map((x) => <li key={x}>• {x}</li>)}</ul></div>
              <div className="mt-4 rounded-lg border border-white/10 p-2.5 text-[12px] text-white/70">
                <p className="flex items-center gap-1 font-semibold text-white/80"><ShieldCheck className="h-3.5 w-3.5" /> Before you dial</p>
                <p className="mt-1">{b.contact.level === "ok" ? (b.lane === "callback" ? "Call back" : "OK to call") : b.contact.reasons.map(shortReason).join(" · ")}</p>
                <p className="mt-1">Attempts so far: {b.attempts}. Calls are capped at 3 per 24 hours.</p>
              </div>
              <FirmColdKit key={b.lead.id} lead={b.lead} lastOutcome={b.lastOutcome} me={team.find((m) => m.user_id === myId) || null} textingApproved={dset?.texting?.status === "approved"} firm={extras.firm} />
              <FirmLeadExtras lead={b.lead} lastOutcome={b.lastOutcome} data={extras} />
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => { onOpen(b.lead); setBrief(null); }} className="flex-1 rounded-md border border-white/15 py-2 text-sm text-white/85">Full history</button>
                {onCall && b.contact.level !== "block" && <button type="button" onClick={() => { onCall(b.lead); }} className="flex-1 rounded-md bg-[hsl(142,72%,40%)] py-2 text-sm font-semibold text-white">Call</button>}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}

/** Dec 23 2026 (Niko): their local time + whether now is inside 8am–8pm their time and under 3 attempts a day.
 *  NewLight's own Dialer (business calls) only warns; firm accounts show the same chip in red. Never blocks the tel: link. */
export function CallWindowChip({ state, attempts24h, firm, recruiter }: { state?: string | null; attempts24h?: number; firm?: boolean; recruiter?: boolean }) {
  const c = canContact({ channel: "call", state, attempts24h, mode: firm ? "enforce" : "warn", recruiter });
  if (!state) return null;
  const tone = c.level === "ok" ? "text-white/40" : c.level === "warn" ? "text-[hsl(38,95%,62%)]" : "text-[hsl(0,85%,70%)]";
  // Dec 24 2026 (Niko): no clock times on the list; only say something when they can't be called.
  if (c.level === "ok") return null;
  return <span className={`block text-[10.5px] font-normal ${tone}`} title={c.reasons.join(" · ")}>{shortReason(c.reasons[0])}</span>;
}

export default FirmDialerBoard;

/** Reasons without clock times ("Outside calling hours (9:00 AM–8:00 PM their time)" → "Outside calling hours"). */
export const shortReason = (r?: string) => String(r || "").replace(/\s*\([^)]*\)\s*$/, "");
