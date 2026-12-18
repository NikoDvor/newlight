import type React from "react";
// AI Growth Advisor → Today (Dec 17 2026): the service team's daily hub across all eight growth modules.
// What's late, due today and this week (mine or everyone's), client check-ins, Activation Meeting (4) forms waiting,
// run sheets in progress and clients flagged red. Opening a task opens the same work sheet as Outreach.
import { ExampleRows } from "@/components/ui/ExampleRows";
import { useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardCheck, Clock, Flame, Rocket, Send, User, Users } from "lucide-react";
import { OUTREACH_MODULES } from "@/lib/outreachModules";
import { awaitingClient, isLate, isOpen, moduleTitle, type Flag, type WorkItem } from "@/lib/serviceOps";
import type { SvcPlan } from "@/lib/serviceData";
import type { QueueRow } from "@/lib/firmGoLive";
import { inRange, rangePhrase, type DayRange } from "@/lib/dayRange";

const card = "rounded-2xl border border-white/10 bg-white/[0.035]";
const short = (iso?: string | null) => (iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) : "No date");
const addDays = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

export interface HubRow { c: { id: string; name: string }; flag: Flag; reasons: { flag: "red" | "yellow"; text: string }[] }
interface GoLiveRow { client_id: string; name: string; finished: boolean; ticked: number; updated_at: string }

/** Which bucket a task belongs in on the Today list. Pure; tested in src/test/todayHub.test.ts. */
export function dayBucket(i: WorkItem, today: string): "late" | "today" | "week" | "later" | "none" {
  if (!isOpen(i)) return "none";
  if (isLate(i, today)) return "late";
  if (!i.due_on) return "later";
  if (i.due_on === today) return "today";
  return i.due_on <= addDays(today, 7) ? "week" : "later";
}
export const isMine = (i: WorkItem, me?: string) => !!me && (i.assigned_to ? i.assigned_to === me : i.created_by === me);

export default function TodayHub({ rows, items, queue, golive, plans, today, userId, name, onItem, onActivate, onOpenView, middle, range }: {
  rows: HubRow[]; items: WorkItem[]; queue: QueueRow[] | null; golive: GoLiveRow[]; plans: SvcPlan[]; today: string; userId?: string;
  name: (id: string) => string; onItem: (i: WorkItem) => void; onActivate: (clientId: string) => void; onOpenView: (v: any, slug?: string) => void;
  middle?: React.ReactNode; range?: DayRange;
}) {
  const [who, setWho] = useState<"mine" | "all">("all");
  const [mod, setMod] = useState<string>("all");
  const pool = useMemo(() => items.filter((i) => (who === "all" || isMine(i, userId)) && (mod === "all" || i.module === mod)), [items, who, mod, userId]);
  const buckets = useMemo(() => {
    const b = { late: [] as WorkItem[], today: [] as WorkItem[], week: [] as WorkItem[] };
    for (const i of pool) { const k = dayBucket(i, today); if (k === "late" || k === "today" || k === "week") b[k].push(i); }
    for (const k of ["late", "today", "week"] as const) b[k].sort((a, c) => String(a.due_on).localeCompare(String(c.due_on)));
    return b;
  }, [pool, today]);
  // Dec 18 2026: with the page's time picker on anything but today, "Client tasks due" lists late work plus what's due in that range.
  const ranged = !!range && !(range.from === today && range.to === today);
  const dueIn = useMemo(() => (!range ? [] : pool.filter((i) => isOpen(i) && !isLate(i, today) && inRange(i.due_on, range)).sort((a, c) => String(a.due_on).localeCompare(String(c.due_on)))), [pool, range, today]);
  const waiting = pool.filter(awaitingClient);
  const checkins = plans.filter((p) => p.next_checkin && p.next_checkin <= addDays(today, 7)).sort((a, b) => String(a.next_checkin).localeCompare(String(b.next_checkin)));
  const red = rows.filter((r) => r.flag === "red");
  const running = golive.filter((g) => !g.finished);
  const perModule = OUTREACH_MODULES.map((m) => ({ m, late: items.filter((i) => i.module === m.slug && isLate(i, today)).length, today: items.filter((i) => i.module === m.slug && dayBucket(i, today) === "today").length }));

  const Task = ({ i, tone }: { i: WorkItem; tone: string }) => (
    <button onClick={() => onItem(i)} className="flex w-full items-center gap-2 border-t border-white/[0.06] py-2 text-left hover:bg-white/[0.03]">
      <span className={`w-24 shrink-0 text-[11px] ${tone}`}>{short(i.due_on)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] text-white">{i.title}</span>
        <span className="block truncate text-[11px] text-white/45">{name(i.client_id)} · {moduleTitle(i.module)}{i.status === "doing" ? " · in progress" : ""}{i.needs_approval && !i.approval_status ? " · needs client approval" : ""}</span>
      </span>
    </button>
  );

  return (
    <div className="space-y-4">
      {/* the day in numbers */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { l: "Late", v: buckets.late.length, I: AlertTriangle, tone: buckets.late.length ? "text-red-300" : "text-white" },
          { l: "Due today", v: buckets.today.length, I: Flame, tone: buckets.today.length ? "text-amber-300" : "text-white" },
          { l: "This week", v: buckets.week.length, I: Clock, tone: "text-white" },
          { l: "With clients", v: waiting.length, I: Send, tone: "text-sky-200" },
          { l: "Check-ins", v: checkins.length, I: CalendarClock, tone: "text-white" },
          { l: "Activations ready", v: queue?.length ?? "…", I: Rocket, tone: (queue?.length || 0) ? "text-emerald-300" : "text-white" },
        ].map((k) => (
          <div key={k.l} className={`${card} p-3`}>
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-white/50"><k.I className="h-3 w-3" />{k.l}</p>
            <p className={`mt-1 text-2xl font-bold ${k.tone}`}>{k.v}</p>
          </div>
        ))}
      </div>

      {/* Dec 18 2026: needs attention + my day (priority actions, issues & approvals, meetings, my to-do list) */}
      {middle}
      {/* client work: every client's service tasks (separate from the personal to-do list above) */}
      <p className="pt-2 text-xs font-bold uppercase tracking-wider text-white/60">Client work</p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-white/10 p-0.5">
          {([["all", "Everyone", Users], ["mine", "Mine", User]] as const).map(([k, l, I]) => (
            <button key={k} onClick={() => setWho(k)} className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ${who === k ? "bg-white/10 text-white" : "text-white/50"}`}><I className="h-3 w-3" />{l}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          <button onClick={() => setMod("all")} className={`rounded-full border px-2.5 py-1 text-[11px] ${mod === "all" ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-white/55"}`}>All services</button>
          {perModule.map(({ m, late, today: t }) => (
            <button key={m.slug} onClick={() => setMod(m.slug)} className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] ${mod === m.slug ? "text-white" : "border-white/10 text-white/55"}`}
              style={mod === m.slug ? { borderColor: `hsla(${m.hue},90%,62%,.6)`, background: `hsla(${m.hue},90%,62%,.12)` } : undefined}>
              <m.icon className="h-3 w-3" />{m.title}{late ? <span className="text-red-300">·{late}</span> : t ? <span className="text-amber-200">·{t}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {/* tasks full width, then four even cards in a row: no stretched or empty boxes */}
      <div className={`${card} p-4`}>
          <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70"><ClipboardCheck className="h-3.5 w-3.5 text-sky-300" />Client tasks due{who === "mine" ? " · mine" : ""}</p>
          {(ranged ? buckets.late.length + dueIn.length : buckets.late.length + buckets.today.length + buckets.week.length) === 0 ? (
            <ExampleRows className="py-2" note={`Nothing late or due ${ranged ? rangePhrase(range!, today) : "this week"}${mod !== "all" ? ` in ${moduleTitle(mod)}` : ""}. Work shows like this:`} rows={[{ primary: "Keyword research for 3 new city pages", secondary: "Cedar Point Wealth · SEO", meta: "Due today" }, { primary: "Draft December ad variations", secondary: "Bluewater Advisors · Ads", meta: "Due Thu" }]} />
          ) : (
            <div className="space-y-3">
              {buckets.late.length > 0 && <div><p className="mt-2 text-[11px] font-semibold text-red-300">Late · {buckets.late.length}</p>{buckets.late.slice(0, 30).map((i) => <Task key={i.id} i={i} tone="text-red-300" />)}</div>}
              {ranged && dueIn.length > 0 && <div><p className="mt-2 text-[11px] font-semibold text-white/60">Due {rangePhrase(range!, today)} · {dueIn.length}</p>{dueIn.slice(0, 80).map((i) => <Task key={i.id} i={i} tone="text-white/55" />)}</div>}
              {!ranged && buckets.today.length > 0 && <div><p className="mt-2 text-[11px] font-semibold text-amber-200">Today · {buckets.today.length}</p>{buckets.today.map((i) => <Task key={i.id} i={i} tone="text-amber-200" />)}</div>}
              {!ranged && buckets.week.length > 0 && <div><p className="mt-2 text-[11px] font-semibold text-white/60">This week · {buckets.week.length}</p>{buckets.week.slice(0, 40).map((i) => <Task key={i.id} i={i} tone="text-white/55" />)}</div>}
            </div>
          )}
      </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* activations */}
          <div className={`${card} p-4`}>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300/90"><Rocket className="h-3.5 w-3.5" />Activation Meeting (4)</p>
            {queue === null ? <p className="text-xs text-white/40">Loading…</p> : queue.length + running.length === 0 ? <ExampleRows note="No activation forms due:" rows={[{ primary: "Northgate Financial", secondary: "Activation Meeting (4) · book it", meta: "Paid Dec 12" }]} /> : (
              <div className="space-y-1.5">
                {queue.map((x) => (
                  <button key={x.clientId} onClick={() => onActivate(x.clientId)} className="flex w-full items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/[0.05] px-2.5 py-1.5 text-left">
                    <span className="min-w-0 flex-1 truncate text-[12px] text-white">{x.name}</span><span className="text-[10px] font-semibold text-emerald-200">Run it</span>
                  </button>
                ))}
                {running.map((g) => (
                  <button key={g.client_id} onClick={() => onActivate(g.client_id)} className="flex w-full items-center gap-2 rounded-lg border border-white/10 px-2.5 py-1.5 text-left">
                    <span className="min-w-0 flex-1 truncate text-[12px] text-white">{g.name}</span><span className="text-[10px] text-amber-200">{g.ticked} ticked · finish</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {/* check-ins */}
          <div className={`${card} p-4`}>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70"><CalendarClock className="h-3.5 w-3.5 text-violet-300" />Client check-ins</p>
            {checkins.length === 0 ? <ExampleRows note="None in the next 7 days. Set a client's check-in from Clients:" rows={[{ primary: "Cedar Point Wealth", secondary: "Monthly results review", meta: "Tue 10:00" }]} /> : checkins.map((p) => (
              <div key={p.client_id} className="flex items-center gap-2 border-t border-white/[0.06] py-1.5 text-[12px]">
                <span className={`w-24 shrink-0 ${p.next_checkin! < today ? "text-red-300" : p.next_checkin === today ? "text-amber-200" : "text-white/55"}`}>{short(p.next_checkin)}</span>
                <span className="min-w-0 flex-1 truncate text-white">{name(p.client_id)}</span>
              </div>
            ))}
          </div>
          {/* waiting on clients */}
          <div className={`${card} p-4`}>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300/90"><Send className="h-3.5 w-3.5" />Waiting on clients · {waiting.length}</p>
            {waiting.length === 0 ? <ExampleRows note="Nothing waiting on a client:" rows={[{ primary: "Approve 3 Google posts", secondary: "Summit Shield Insurance", meta: "2 days" }]} /> : waiting.slice(0, 8).map((i) => (
              <button key={i.id} onClick={() => onItem(i)} className="block w-full truncate border-t border-white/[0.06] py-1.5 text-left text-[12px] text-white hover:bg-white/[0.03]">{i.title}<span className="text-white/45"> · {name(i.client_id)}</span></button>
            ))}
          </div>
          {/* red flags */}
          <div className={`${card} p-4`}>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-300/90"><AlertTriangle className="h-3.5 w-3.5" />Clients flagged red · {red.length}</p>
            {red.length === 0 ? <ExampleRows note="No client is red. A client in trouble shows like this:" rows={[{ primary: "Bluewater Advisors", secondary: "No results this month · payment failed", meta: "Red" }]} /> : red.slice(0, 8).map((r) => (
              <button key={r.c.id} onClick={() => onOpenView("clients")} className="block w-full border-t border-white/[0.06] py-1.5 text-left hover:bg-white/[0.03]">
                <span className="block text-[12px] text-white">{r.c.name}</span><span className="block truncate text-[11px] text-red-300">{r.reasons.filter((x) => x.flag === "red").map((x) => x.text).join(" · ")}</span>
              </button>
            ))}
          </div>
        </div>
    </div>
  );
}
