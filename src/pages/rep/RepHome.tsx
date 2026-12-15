import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Phone, CalendarClock, AlertTriangle, ArrowRight, Sparkles, Target, PhoneCall } from "lucide-react";
import { toast } from "sonner";
import { useFirm } from "@/pages/firm/FirmLayout";
import { PageHeader } from "@/pages/firm/firmUi";
import { useFirmTemplate } from "@/pages/firm/firmTemplateHook";
import { usePlaybook } from "@/pages/firm/firmPlaybookHook";
import { findPlay, fill } from "@/lib/firmPlaybook";
import { FirmLiveBelt, ZONE, RED, type BeltStep } from "@/components/firm/FirmLiveBelt";
import { CONVERSATION } from "@/lib/firmOutcomeStats";
import { PeriodBar } from "@/components/pipeline/SalesmanTrackingTable";
import { periodAt, type Period } from "@/lib/periods";
import { useActingUser } from "./repContext";
import { useRepWork, claimLeads } from "./repData";

/**
 * Salesman "My Pipeline" (Dec 15 2026), like NewLight's salesman home: today's belt (my list → won), what to do now
 * (callbacks due, meetings needing an outcome, today's meetings), my pace vs targets, and a coaching card built from
 * the firm's own objection answers.
 */
const PANEL = "rounded-2xl border border-white/[0.12] bg-[hsla(222,44%,7%,.88)] backdrop-blur-xl";
const within = (iso: string | null | undefined, p: Period) => !!iso && new Date(iso) >= p.start && new Date(iso) < p.end;
const t = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const d = (iso: string) => new Date(iso).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });

export default function RepHome() {
  const { firm, words } = useFirm();
  const acting = useActingUser();
  const w = useRepWork(firm.id, acting.id);
  const stages = useFirmTemplate(firm.id, firm.firm_type, "pipeline_stages").items;
  const { pb } = usePlaybook(firm.id, firm.firm_type);
  const [today, setToday] = useState(true);
  const [period, setPeriod] = useState<Period>(() => periodAt("week"));
  const [claiming, setClaiming] = useState(false);
  const won = stages[stages.length - 1];
  const now = new Date();
  const R = today ? periodAt("day") : period;

  const callRow = (c: (typeof w.calls)[number]) => ({ primary: w.leads.find((l) => l.id === c.lead_id)?.business_name || "Lead", secondary: c.outcome.replace(/_/g, " "), when: `${d(c.called_at)} ${t(c.called_at)}` });
  const meetRow = (m: (typeof w.meetings)[number]) => ({ primary: w.meetingName(m), secondary: m.kind, when: `${d(m.starts_at)} ${t(m.starts_at)}`, late: !m.outcome && new Date(m.starts_at) < now });
  const fresh = w.leads.filter((l) => l.status === "new");
  const dueCb = w.leads.filter((l) => l.status === "callback" && l.callback_at && new Date(l.callback_at) <= now);
  const calls = w.calls.filter((c) => within(c.called_at, R));
  const talks = calls.filter((c) => CONVERSATION.includes(c.outcome));
  const booked = calls.filter((c) => c.outcome === "booked");
  const meets = w.meetings.filter((m) => within(m.starts_at, R));
  const set = meets.filter((m) => !m.outcome);
  const held = meets.filter((m) => m.outcome === "attended");
  const wins = held.filter((m) => m.next_stage === won);
  const unlogged = w.meetings.filter((m) => !m.outcome && new Date(m.starts_at) < now);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

  const belt: BeltStep[] = [
    { id: "list", z: "cold", t: "My list", small: "not called yet", n: fresh.length, sub: "fresh leads", rows: fresh.map((l) => ({ primary: l.business_name, secondary: [l.city, l.state].filter(Boolean).join(", "), when: l.title || "" })) },
    { id: "cb", z: "cold", t: "Callbacks due", small: "promised a call", n: dueCb.length, sub: "due now", late: dueCb.length, lateLabel: "due", rows: dueCb.map((l) => ({ primary: l.business_name, secondary: l.contact_name || "", when: l.callback_at ? `${d(l.callback_at)} ${t(l.callback_at)}` : "", late: true })) },
    { id: "dials", z: "cold", t: "Dials", small: "calls made", n: calls.length, sub: today ? "today" : period.label, rows: calls.map(callRow) },
    { id: "talks", z: "cold", t: "Conversations", small: "reached a person", n: talks.length, sub: `${pct(talks.length, calls.length)}% of dials`, rows: talks.map(callRow) },
    { id: "booked", z: "warm", t: "Booked", small: "meeting set on a call", n: booked.length, sub: `${pct(booked.length, talks.length)}% of conversations`, rows: booked.map(callRow) },
    { id: "set", z: "warm", t: "Meetings", small: "waiting to happen", n: set.length, sub: "no outcome yet", late: set.filter((m) => new Date(m.starts_at) < now).length, lateLabel: "outcome late", rows: set.map(meetRow) },
    { id: "held", z: "hot", t: "Held", small: "meetings attended", n: held.length, sub: today ? "today" : period.label, rows: held.map(meetRow) },
    { id: "won", z: "won", t: `${words.clients} won`, small: `moved to ${won || "won"}`, n: wins.length, sub: today ? "today" : period.label, rows: wins.map(meetRow) },
  ];

  // Pace: this week against the salesman's targets.
  const wk = periodAt("week");
  const wkCalls = w.calls.filter((c) => within(c.called_at, wk));
  const wkBooked = wkCalls.filter((c) => c.outcome === "booked").length;
  const workdays = (() => { let n = 0; for (let x = new Date(wk.start); x <= now && x < wk.end; x.setDate(x.getDate() + 1)) { const g = x.getDay(); if (g > 0 && g < 6) n++; } return Math.max(1, n); })();
  const todayCalls = w.calls.filter((c) => within(c.called_at, periodAt("day"))).length;
  const pace = [
    { l: "Dials today", have: todayCalls, want: w.rules?.daily_dials || null, c: ZONE.cold },
    { l: "Dials this week", have: wkCalls.length, want: w.rules?.daily_dials ? w.rules.daily_dials * workdays : null, c: ZONE.cold },
    { l: "Meetings booked this week", have: wkBooked, want: w.rules?.weekly_meetings || null, c: ZONE.warm },
  ];

  // Coaching: the objection you heard most in 30 days, with the firm's answer.
  const coach = useMemo(() => {
    const since = Date.now() - 30 * 864e5;
    const m = new Map<string, { n: number; saved: number }>();
    for (const c of w.calls) if (c.objection && new Date(c.called_at).getTime() >= since) { const r = m.get(c.objection) || { n: 0, saved: 0 }; r.n++; if (c.outcome === "booked" || c.outcome === "callback") r.saved++; m.set(c.objection, r); }
    const top = [...m.entries()].sort((a, b) => b[1].n - a[1].n)[0];
    if (!top) return null;
    const play = findPlay(pb, top[0]);
    return { objection: top[0], n: top[1].n, save: pct(top[1].saved, top[1].n), response: play ? fill(play.response, { ...pb.profile, "Your name": acting.rep?.name?.split(" ")[0] || "" }) : null };
  }, [w.calls, pb, acting.rep?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const todaysMeetings = w.meetings.filter((m) => within(m.starts_at, periodAt("day"))).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const pull = async () => {
    if (acting.readOnly) return toast.info("Preview only.");
    setClaiming(true);
    try { const n = await claimLeads(firm.id, acting.id, w.rules, w.rules?.pull_size || 50); toast[n ? "success" : "info"](n ? `${n} leads added to your list` : "No unclaimed leads match your rules. Try Lead Sourcing."); w.reload(); }
    catch (e: any) { toast.error(e.message || "Couldn't claim leads"); } finally { setClaiming(false); }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader title={`Hi ${(acting.rep?.name || "").split(" ")[0] || "there"}`} sub="Your day: who to call, what's booked, what needs logging and how you're pacing." />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Link to="/rep/dialer" className="inline-flex items-center gap-2 rounded-xl bg-[hsl(152,62%,42%)] px-4 py-2 text-sm font-semibold text-white hover:bg-[hsl(152,62%,38%)]"><Phone className="h-4 w-4" /> Start dialing</Link>
          <button onClick={pull} disabled={claiming} className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2 text-sm font-semibold text-white/85 hover:bg-white/[0.1] disabled:opacity-50"><PhoneCall className="h-4 w-4" /> {claiming ? "Claiming…" : `Claim ${w.rules?.pull_size || 50} leads`}</button>
        </div>
        <button type="button" role="switch" aria-checked={today} onClick={() => setToday((v) => !v)} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold text-white ${today ? "border-[hsla(197,100%,60%,.5)] bg-[hsla(197,100%,55%,.15)]" : "border-white/10 bg-white/5"}`}>
          <span className={`relative h-3.5 w-6 rounded-full ${today ? "bg-[hsl(197,100%,45%)]" : "bg-white/20"}`}><span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white transition-all ${today ? "left-[12px]" : "left-0.5"}`} /></span> Today
        </button>
      </div>

      <FirmLiveBelt steps={belt} loading={!w.loaded} title={today ? "My day · live" : `My pipeline · ${period.label}`} control={today ? undefined : <PeriodBar value={period} onChange={setPeriod} />} />

      {unlogged.length > 0 && (
        <Link to="/rep/meetings" className="flex items-center gap-3 rounded-2xl border p-3.5 text-sm" style={{ borderColor: "hsla(0,85%,60%,.35)", background: "hsla(0,85%,60%,.08)", color: RED }}>
          <AlertTriangle className="h-4 w-4" /><span className="flex-1"><b>{unlogged.length} meeting outcome{unlogged.length > 1 ? "s" : ""} to log.</b> <span className="text-white/60">Your stats and the firm's pipeline count on it.</span></span><ArrowRight className="h-4 w-4" />
        </Link>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className={`${PANEL} p-4 lg:col-span-2`}>
          <p className="mb-3 flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70"><CalendarClock className="h-3.5 w-3.5 text-[hsl(197,92%,68%)]" /> Today</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-white/50">Callbacks due · {dueCb.length}</p>
              {dueCb.length ? dueCb.slice(0, 6).map((l) => (
                <div key={l.id} className="mb-1.5 flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-sm"><span className="truncate text-white/85">{l.business_name}</span><span className="text-[11px] text-rose-300">{l.callback_at ? t(l.callback_at) : ""}</span></div>
              )) : <p className="text-sm text-white/40">None due.</p>}
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-white/50">Meetings today · {todaysMeetings.length}</p>
              {todaysMeetings.length ? todaysMeetings.map((m) => (
                <div key={m.id} className="mb-1.5 flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-sm"><span className="truncate text-white/85">{w.meetingName(m)} <span className="text-white/40">· {m.kind}</span></span><span className="text-[11px] text-white/55">{t(m.starts_at)}</span></div>
              )) : <p className="text-sm text-white/40">No meetings today.</p>}
            </div>
          </div>
        </section>
        <section className={`${PANEL} p-4`}>
          <p className="mb-3 flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70"><Target className="h-3.5 w-3.5 text-[hsl(38,95%,58%)]" /> My pace</p>
          {pace.map((p) => { const f = p.want ? Math.min(1, p.have / p.want) : 0; return (
            <div key={p.l} className="mb-3">
              <div className="flex justify-between text-[12px] text-white/70"><span>{p.l}</span><span className="tabular-nums">{p.have}{p.want ? ` / ${p.want}` : ""}</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-white/[0.06]"><div className="h-full rounded-full" style={{ width: `${p.want ? f * 100 : 0}%`, background: f >= 1 ? ZONE.won : p.c }} /></div>
            </div>
          ); })}
          {!w.rules && <p className="text-[11px] text-white/40">Your firm hasn't set your targets yet.</p>}
        </section>
      </div>

      <section className={`${PANEL} p-4`}>
        <p className="mb-2 flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70"><Sparkles className="h-3.5 w-3.5 text-[hsl(280,85%,72%)]" /> Coaching</p>
        {coach ? (
          <>
            <p className="text-sm text-white/85">You heard <b>"{coach.objection}"</b> {coach.n} time{coach.n > 1 ? "s" : ""} in 30 days and kept {coach.save}% of those calls alive.</p>
            {coach.response ? <p className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-white/75">The firm's answer: {coach.response}</p> : <p className="mt-1 text-sm text-white/50">Your firm hasn't written an answer for this one yet.</p>}
            <Link to="/rep/playbook" className="mt-2 inline-block text-xs text-[hsl(197,100%,68%)] hover:underline">Practice objections</Link>
          </>
        ) : <p className="text-sm text-white/50">Log the objection on each call and your coaching tips show up here.</p>}
      </section>
    </div>
  );
}
