import type React from "react";
import { ExampleRows } from "@/components/ui/ExampleRows";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowUpRight, CalendarClock, CalendarX, Check, Globe, Linkedin, Megaphone, RefreshCw, Search, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { syncGrowthRules } from "@/lib/growthRules";
import { fixFor } from "@/lib/actionFixes";
import { SERVICES, growthLink, loadServiceClients, serviceForModule, type ServiceClient, type ServiceKey } from "@/lib/clientServices";
import TaskBox from "@/components/pipeline/TaskBox";
import { isSingleDay, pacificDay, rangeBounds, rangePhrase, type DayRange } from "@/lib/dayRange";
import { loadClientTiers } from "@/lib/clientTiers";

/**
 * Dashboard → Service tab (Dec 8 2026, Jordan): what the service side has to do.
 *  - Today / This week / This month.
 *  - One card per service (Website · SEO / AI Visibility · Ads · LinkedIn): clients on it, open actions,
 *    clients needing attention → opens admin Growth Systems on that service.
 *  - Priority actions across every client: each check in the app runs for every client's paid services
 *    when this tab opens; each action links straight to where it's fixed, with how to fix it.
 *  - My meetings (from the signed-in person's calendar) and today's service tasks.
 * Scanning runs in the browser (fine for a handful of clients; move to a nightly job past ~20–30).
 */
type Period = "today" | "week" | "month";
const db = supabase as any;
const ICON: Record<ServiceKey, any> = { website: Globe, seo_ai: Search, ads: Megaphone, linkedin: Linkedin };
const PRIO: Record<string, number> = { high: 0, medium: 1, low: 2 };

function bounds(p: Period): [Date, Date] {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (p === "today") return [d, new Date(d.getTime() + 86400_000)];
  if (p === "week") { const s = new Date(d); s.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return [s, new Date(s.getTime() + 7 * 86400_000)]; }
  return [new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 1)];
}

interface Action { id: string; client_id: string; module: string; title: string; why: string | null; priority: string; rule_key: string | null; source: string; created_at: string; status: string; done_at: string | null }

/** hideServiceCards: inside the AI Growth Advisor, which has its own per-service overview (Dec 17 2026). */
/** Dec 18 2026: inside the AI Growth Advisor, `underPriority` adds Issues & approvals under Priority actions and
 *  `tasksSlot` replaces "Today's service tasks" with the person's to-do list. */
/** Dec 18 2026: `range` (from the page's time picker) replaces the Today / This week / This month toggles. */
export default function ServiceDashboard({ hideServiceCards = false, underPriority, tasksSlot, range }: { hideServiceCards?: boolean; underPriority?: React.ReactNode; tasksSlot?: React.ReactNode; range?: DayRange } = {}) {
  const { user } = useWorkspace();
  const [period, setPeriod] = useState<Period>("today");
  // Dec 17 2026: "My meetings" has its own Today / This week / This month dropdown.
  const [mPeriod, setMPeriod] = useState<Period>("today");
  const todayDay = pacificDay(new Date());
  const doneBounds = (): [Date, Date] => (range ? rangeBounds(range) : bounds(period));
  const meetBounds = (): [Date, Date] => (range ? rangeBounds(range) : bounds(mPeriod));
  const phrase = range ? rangePhrase(range, todayDay) : period === "today" ? "today" : period === "week" ? "this week" : "this month";
  const mPhrase = range ? phrase : mPeriod === "today" ? "today" : mPeriod === "week" ? "this week" : "this month";
  const multiDay = range ? !isSingleDay(range) : mPeriod !== "today";
  const rangeKey = range ? `${range.from}|${range.to}` : "";
  const [clients, setClients] = useState<ServiceClient[] | null>(null);
  const [actions, setActions] = useState<Action[] | null>(null);
  const [doneInPeriod, setDoneInPeriod] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [scannedAt, setScannedAt] = useState<Date | null>(null);
  const [filter, setFilter] = useState<ServiceKey | null>(null);
  const [meetings, setMeetings] = useState<any[] | null>(null);
  const [hasCalendar, setHasCalendar] = useState<boolean | null>(null);
  const [staff, setStaff] = useState<Record<string, string>>({});

  const loadActions = useCallback(async (list: ServiceClient[]) => {
    const ids = list.map((c) => c.id);
    if (!ids.length) { setActions([]); return; }
    const { data } = await db.from("growth_actions").select("id, client_id, module, title, why, priority, rule_key, source, created_at, status, done_at")
      .in("client_id", ids).eq("status", "open").limit(1000);
    // Only actions for services the client pays for.
    const allowed = new Map(list.map((c) => [c.id, c.services]));
    const rows = ((data || []) as Action[]).filter((a) => {
      const svc = serviceForModule(a.module);
      return a.module === "tracking" ? (allowed.get(a.client_id) || []).length > 0 : !!svc && (allowed.get(a.client_id) || []).includes(svc);
    });
    rows.sort((a, z) => (PRIO[a.priority] ?? 3) - (PRIO[z.priority] ?? 3) || z.created_at.localeCompare(a.created_at));
    setActions(rows);
  }, []);

  const scan = useCallback(async (list: ServiceClient[]) => {
    setScanning(true);
    for (const c of list) {
      const mods = SERVICES.filter((s) => c.services.includes(s.key)).flatMap((s) => s.modules);
      if (mods.length) mods.push("tracking");
      await Promise.all(mods.map((m) => syncGrowthRules(c.id, m as any).catch(() => false)));
    }
    await loadActions(list);
    setScanning(false); setScannedAt(new Date());
  }, [loadActions]);

  useEffect(() => {
    (async () => {
      let list = await loadServiceClients();
      // Inside the AI Growth Advisor: only live clients (paid, signed, activated), not demos or prospects.
      if (hideServiceCards) { const { live } = await loadClientTiers(); const ids = new Set(live.filter((c) => c.stage === "live").map((c) => c.id)); list = list.filter((c) => ids.has(c.id)); }
      setClients(list);
      await loadActions(list);   // show what's known right away
      scan(list);                 // then re-check every client
    })();
    db.from("employee_profiles").select("user_id, full_name").eq("status", "active").then(({ data }: any) =>
      setStaff(Object.fromEntries((data || []).filter((e: any) => e.full_name).map((e: any) => [e.user_id, e.full_name]))));
  }, [loadActions, scan, hideServiceCards]);

  // Period-dependent: actions completed.
  useEffect(() => {
    if (!clients) return;
    const [s, e] = doneBounds();
    db.from("growth_actions").select("id", { count: "exact", head: true }).in("client_id", clients.map((c) => c.id))
      .eq("status", "done").gte("done_at", s.toISOString()).lt("done_at", e.toISOString())
      .then((done: any) => setDoneInPeriod(done.count ?? 0));
  }, [period, clients, rangeKey]);
  // My meetings: their own period.
  useEffect(() => {
    if (!user?.id) return;
    const [s, e] = meetBounds();
    setMeetings(null);
    (async () => {
      const [{ data: cal }, { data: evs }] = await Promise.all([
        db.from("bdr_calendars").select("id").eq("user_id", user.id).limit(1),
        db.from("bdr_calendar_events").select("id, title, starts_at, ends_at, meeting_kind, client_id, zoom_join_url")
          .eq("user_id", user.id).gte("starts_at", s.toISOString()).lt("starts_at", e.toISOString())
          .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled)").order("starts_at").limit(200),
      ]);
      setHasCalendar((cal || []).length > 0);
      setMeetings(evs || []);
    })();
  }, [mPeriod, user?.id, rangeKey]);

  const name = (id: string) => { const c = clients?.find((x) => x.id === id); return c ? `${c.business_name}${c.paused ? " (paused)" : ""}` : "Client"; };
  const dismiss = async (a: Action) => {
    await db.from("growth_actions").update({ status: "dismissed" }).eq("id", a.id);
    setActions((prev) => (prev || []).filter((x) => x.id !== a.id));
  };
  const markDone = async (a: Action) => {
    await db.from("growth_actions").update({ status: "done", done_at: new Date().toISOString() }).eq("id", a.id);
    setActions((prev) => (prev || []).filter((x) => x.id !== a.id));
  };

  const perService = useMemo(() => SERVICES.map((s) => {
    const onIt = (clients || []).filter((c) => c.services.includes(s.key));
    const acts = (actions || []).filter((a) => serviceForModule(a.module) === s.key);
    const flagged = new Set(acts.map((a) => a.client_id));
    return { ...s, clients: onIt, open: acts.length, high: acts.filter((a) => a.priority === "high").length, flagged };
  }), [clients, actions]);

  const [ps] = doneBounds();
  const shown = (actions || []).filter((a) => !filter || serviceForModule(a.module) === filter);

  const slotted = !!(underPriority || tasksSlot);
  // Priority actions
  const priorityCard = (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] flex flex-col min-w-0">
          <div className="p-4 pb-3 flex items-center gap-2 border-b border-white/10">
            <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-[hsl(0,72%,70%)]"><AlertTriangle className="h-3.5 w-3.5" /> Priority actions</span>
            {filter && <button type="button" onClick={() => setFilter(null)} className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-white/70">{SERVICES.find((s) => s.key === filter)?.label} ×</button>}
            <span className="text-[11px] text-white/40 ml-auto">{doneInPeriod} done {phrase}</span>
          </div>
          <div className={`${slotted ? "max-h-[340px]" : "max-h-[520px]"} overflow-y-auto flex-1 divide-y divide-white/[0.06]`}>
            {actions === null ? <p className="text-center text-xs text-white/40 py-10">Loading…</p>
              : shown.length === 0 ? (scanning ? <p className="text-center text-xs text-white/40 py-10">Checking…</p> : <ExampleRows className="py-2" note="Nothing flagged. Every client system looks fine. Problems show like this:" rows={[{ primary: "Booking page not loading", secondary: "Cedar Point Wealth · Website", meta: "Red" }, { primary: "Google listing missing hours", secondary: "Summit Shield Insurance · GBP", meta: "Yellow" }]} />)
              : shown.map((a) => {
                const f = fixFor(a.rule_key, a.module);
                const isNew = new Date(a.created_at) >= ps;
                return (
                  <div key={a.id} className="p-3 sm:px-4 group">
                    <div className="flex items-start gap-2">
                      <span className={`mt-0.5 text-[9px] px-1.5 py-0.5 rounded font-bold uppercase shrink-0 ${a.priority === "high" ? "bg-red-500/20 text-red-300" : a.priority === "medium" ? "bg-amber-500/15 text-amber-300" : "bg-white/10 text-white/55"}`}>{a.priority}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-white">
                          <span className="font-semibold">{name(a.client_id)}</span> · {a.title}
                          {isNew && <span className="ml-1.5 text-[9px] px-1 py-0.5 rounded bg-[hsl(211,96%,60%)]/20 text-[hsl(211,96%,75%)] font-semibold">NEW</span>}
                        </div>
                        <div className="text-[11px] text-white/50 mt-0.5"><span className="text-white/70">How to fix:</span> {f.how}</div>
                        <Link to={growthLink(a.client_id, f.tab, f.sub)} className="mt-1 inline-flex items-center gap-1 text-[11px] text-[hsl(211,96%,70%)] hover:underline">
                          Go to {f.where} <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </div>
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 shrink-0">
                        {a.source !== "rule" && <button type="button" onClick={() => markDone(a)} title="Done" className="p-1 rounded hover:bg-white/10 text-emerald-300"><Check className="h-3.5 w-3.5" /></button>}
                        <button type="button" onClick={() => dismiss(a)} title="Dismiss" className="p-1 rounded hover:bg-white/10 text-white/50"><X className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
          <p className="px-4 py-2 border-t border-white/10 text-[10px] text-white/35">Automatic actions close by themselves once the problem is fixed and the client is checked again.</p>
        </div>
  );
  // My meetings
  const meetingsCard = (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] flex flex-col min-w-0">
            <div className="p-4 pb-3 flex items-center gap-2 border-b border-white/10">
              <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-[hsl(199,90%,62%)]"><CalendarClock className="h-3.5 w-3.5" /> My meetings</span>
              {!range && <select value={mPeriod} onChange={(e) => setMPeriod(e.target.value as Period)} aria-label="Meetings period"
                className="ml-auto rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-white">
                <option value="today">Today</option><option value="week">This week</option><option value="month">This month</option>
              </select>}
              <span className={`text-[11px] text-white/40 ${range ? "ml-auto" : ""}`}>{meetings ? meetings.length : "…"}</span>
            </div>
            {hasCalendar === false && (
              <div className="m-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-200 flex gap-2">
                <CalendarX className="h-4 w-4 shrink-0" />
                <span><b>Your calendar isn't connected yet.</b> Client meetings will show here once your calendar is set up in the app — to do.</span>
              </div>
            )}
            <div className={`${slotted ? "max-h-[340px]" : "max-h-[260px]"} overflow-y-auto p-2 flex-1`}>
              {meetings === null ? <p className="text-center text-xs text-white/40 py-6">Loading…</p>
                : meetings.length === 0 ? <ExampleRows className="py-2" note={`No meetings ${mPhrase}. They show like this:`} rows={[{ primary: "Monthly results review", secondary: "Cedar Point Wealth · Jordan", meta: "Tue 10:00" }]} />
                : meetings.map((m) => (
                  <div key={m.id} className="flex items-center gap-3 px-2 py-1.5 rounded-lg hover:bg-white/[0.04]">
                    <div className="w-20 shrink-0 text-right">
                      {multiDay && <div className="text-[10px] text-white/40">{new Date(m.starts_at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</div>}
                      <div className="text-xs font-semibold tabular-nums text-white">{new Date(m.starts_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-white truncate">{m.title || "Meeting"}</div>
                      {m.client_id && <div className="text-[10px] text-white/45 truncate">{name(m.client_id)}</div>}
                    </div>
                    {m.zoom_join_url && <a href={m.zoom_join_url} target="_blank" rel="noreferrer" className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-white/70 hover:text-white">Join</a>}
                  </div>
                ))}
            </div>
          </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {!range && <div className="inline-flex rounded-lg p-0.5 bg-white/[0.04] border border-white/10">
          {(["today", "week", "month"] as Period[]).map((p) => (
            <button key={p} type="button" onClick={() => setPeriod(p)}
              className={`px-3 py-1 rounded-md text-xs font-semibold ${period === p ? "bg-white/15 text-white" : "text-white/50 hover:text-white"}`}>
              {p === "today" ? "Today" : p === "week" ? "This week" : "This month"}
            </button>
          ))}
        </div>}
        <span className="text-[11px] text-white/45 ml-auto flex items-center gap-1.5">
          <RefreshCw className={`h-3 w-3 ${scanning ? "animate-spin" : ""}`} />
          {scanning ? `Checking ${clients?.length ?? ""} client systems…` : scannedAt ? `All client systems checked ${scannedAt.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : ""}
          {!scanning && clients && <button type="button" onClick={() => scan(clients)} className="underline hover:text-white">Check again</button>}
        </span>
      </div>

      {/* Service cards */}
      {!hideServiceCards && <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {perService.map((s) => {
          const I = ICON[s.key];
          const active = filter === s.key;
          return (
            <div key={s.key} className={`rounded-2xl border p-4 transition-colors ${active ? "border-[hsl(211,96%,60%)] bg-white/[0.07]" : "border-white/10 bg-white/[0.03]"}`}>
              <button type="button" onClick={() => setFilter(active ? null : s.key)} className="w-full text-left">
                <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-[hsl(199,90%,62%)]"><I className="h-3.5 w-3.5" /> {s.label}</span>
                <div className="flex items-baseline gap-1.5 mt-2">
                  <span className={`text-3xl font-bold tabular-nums ${s.high ? "text-red-300" : "text-white"}`}>{s.open}</span>
                  <span className="text-[11px] text-white/45">open action{s.open === 1 ? "" : "s"}</span>
                </div>
                <div className="text-[11px] text-white/45">{s.clients.length} client{s.clients.length === 1 ? "" : "s"} · {s.flagged.size} need{s.flagged.size === 1 ? "s" : ""} attention</div>
              </button>
              {s.clients.length > 0 && (
                <Link to={growthLink(s.clients.find((c) => s.flagged.has(c.id))?.id || s.clients[0].id, s.key)}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] text-[hsl(211,96%,70%)] hover:underline">Open in Outreach <ArrowUpRight className="h-3 w-3" /></Link>
              )}
            </div>
          );
        })}
      </div>}

      {slotted ? (<>
        {/* Dec 18 2026: three even cards across (what's broken · issues & approvals · meetings), then the to-do list full width. */}
        <div className="grid gap-4 lg:grid-cols-3">
          {priorityCard}
          <div className="min-w-0 [&>*]:h-full">{underPriority}</div>
          {meetingsCard}
        </div>
        {tasksSlot}
      </>) : (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {priorityCard}
        <div className="space-y-4 min-w-0">
          {meetingsCard}
          <TaskBox repNames={staff} category="service" title="Today's service tasks" />
        </div>
      </div>)}
    </div>
  );
}
