import { ExampleRows } from "@/components/ui/ExampleRows";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { CheckSquare, Plus, Square, Trash2, Timer, Pencil, Check, X, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { NEWLIGHT_INTERNAL_CLIENT_ID, clientScope, ownerClientId } from "@/lib/newlightInternal";

/**
 * Admin Dashboard task box (Dec 8 2026): tasks in NewLight's own workspace (crm_tasks, client = NewLight
 * Internal, category "dashboard"). Add / edit, tick off, delete. Each task counts down to its due time.
 *
 * Dec 9 2026 (Niko):
 * - Today (default): today's tasks plus anything still open from earlier days; a task is just a due time.
 * - Any other period (range + control from the Dashboard): tasks due in that day, week, month, quarter,
 *   year or all time — old ones included. A task there has a start date/time and a due date/time
 *   (crm_tasks.start_date, added Dec 9); the countdown still runs to the due time.
 * - Newest first (open before done), a search box, 5 per page with ‹ › arrows.
 */
const db = supabase as any;
const PAGE = 5;
interface Task { id: string; title: string; start_date: string | null; due_date: string | null; status: string; assigned_user: string | null; created_at: string }
type Range = { start: Date; end: Date; label: string; grain?: string };

const toLocalTime = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(11, 16); };
/** ISO → value for <input type="datetime-local"> in the viewer's time zone. */
const toLocalDT = (iso: string | Date) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const fromLocalDT = (v: string) => (v ? new Date(v).toISOString() : null);
function atToday(hhmm: string) { const [h, m] = hhmm.split(":").map(Number); const d = new Date(); d.setHours(h || 0, m || 0, 0, 0); return d.toISOString(); }
const endOfToday = () => { const d = new Date(); d.setHours(23, 59, 0, 0); return d.toISOString(); };

function countdown(iso: string | null, now: number) {
  if (!iso) return { text: "No time", late: false };
  const ms = new Date(iso).getTime() - now;
  const abs = Math.abs(ms);
  const h = Math.floor(abs / 3600_000), m = Math.floor((abs % 3600_000) / 60_000), d = Math.floor(abs / 86400_000);
  const t = d >= 1 ? `${d}d ${h % 24}h` : h ? `${h}h ${m}m` : `${m}m`;
  return ms >= 0 ? { text: `in ${t}`, late: false } : { text: `${t} late`, late: true };
}
const fmtDT = (iso: string) => `${new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} ${new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
const fmtT = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export default function TaskBox({ repNames, category = "dashboard", title: dayHeading = "Today's tasks", range, control, tick = 0 }: { repNames: Record<string, string>; category?: string; title?: string; range?: Range; control?: ReactNode; tick?: number }) {
  const todayStart = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const isToday = !range || (range.grain === "day" && range.start.getTime() <= Date.now() && Date.now() < range.end.getTime());
  const allTime = range?.grain === "all";
  const winStart = isToday ? todayStart : allTime ? null : range!.start;
  const winEnd = isToday ? new Date(todayStart.getTime() + 86400_000) : allTime ? null : range!.end;
  const includesNow = isToday || allTime || (range!.start.getTime() <= Date.now() && Date.now() < range!.end.getTime());
  const heading = isToday ? dayHeading : "Tasks";
  // Search, newest-first and paging are for the admin Dashboard (it passes range). Other boxes (Service tab) keep the old list.
  const full = range !== undefined;
  const perPage = full ? PAGE : 1000;
  const winKey = `${winStart?.getTime() ?? "a"}-${winEnd?.getTime() ?? "a"}`;
  const carryFrom = winStart && winStart < todayStart ? winStart : todayStart;

  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [startDT, setStartDT] = useState("");
  const [dueDT, setDueDT] = useState("");
  const [assignee, setAssignee] = useState("");
  const [edit, setEdit] = useState<{ id: string; title: string; time: string; start: string; due: string } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  useEffect(() => { setPage(0); }, [winKey, q]);

  const load = useCallback(async () => {
    const base = () => db.from("crm_tasks").select("id, title, start_date, due_date, status, assigned_user, created_at").or(clientScope(NEWLIGHT_INTERNAL_CLIENT_ID)).eq("task_category", category);
    let inWin = base();
    if (winStart) inWin = inWin.gte("due_date", winStart.toISOString());
    if (winEnd) inWin = inWin.lt("due_date", winEnd.toISOString());
    const [{ data: inside }, { data: carried }] = await Promise.all([
      inWin.order("created_at", { ascending: false }).limit(1000),
      includesNow && !allTime ? base().eq("status", "open").lt("due_date", carryFrom.toISOString()).limit(100) : Promise.resolve({ data: [] }),
    ]);
    const seen = new Set<string>();
    const all: Task[] = [...(carried || []), ...(inside || [])].filter((t: Task) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
    // Open first, then newest first (Dashboard) or by due time (other boxes, as before).
    all.sort((a, b) => (a.status === "completed" ? 1 : 0) - (b.status === "completed" ? 1 : 0)
      || (full ? (b.created_at || "").localeCompare(a.created_at || "") : (a.due_date || "").localeCompare(b.due_date || "")));
    setTasks(all);
  }, [category, winKey, includesNow, allTime, full]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (tick) load(); }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = async () => {
    if (!title.trim()) return;
    let start: string | null = null, due: string;
    if (isToday) due = time ? atToday(time) : endOfToday();
    else {
      start = fromLocalDT(startDT);
      due = fromLocalDT(dueDT) || (start ? new Date(new Date(start).setHours(23, 59, 0, 0)).toISOString() : endOfToday());
      if (start && new Date(start) > new Date(due)) { toast({ title: "Start is after the due time", description: "Pick a due date and time after the start.", variant: "destructive" }); return; }
    }
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await db.from("crm_tasks").insert({
      client_id: ownerClientId(NEWLIGHT_INTERNAL_CLIENT_ID), title: title.trim(), status: "open", priority: "medium", task_category: category,
      start_date: start, due_date: due, assigned_user: assignee || null, created_by: user?.id ?? null,
    });
    if (error) { toast({ title: "Task not added", description: error.message, variant: "destructive" }); return; }
    setTitle(""); setTime(""); setStartDT(""); setDueDT(""); setPage(0); load();
  };
  const toggle = async (t: Task) => {
    await db.from("crm_tasks").update({ status: t.status === "completed" ? "open" : "completed" }).eq("id", t.id); load();
  };
  const remove = async (t: Task) => { await db.from("crm_tasks").delete().eq("id", t.id); load(); };
  const saveEdit = async () => {
    if (!edit || !edit.title.trim()) return;
    const t = tasks?.find((x) => x.id === edit.id);
    let due = t?.due_date || null, start = t?.start_date || null;
    if (isToday) {
      if (edit.time) { const d = new Date(due || Date.now()); const [h, m] = edit.time.split(":").map(Number); d.setHours(h, m, 0, 0); due = d.toISOString(); }
    } else {
      start = fromLocalDT(edit.start); due = fromLocalDT(edit.due) || due;
      if (start && due && new Date(start) > new Date(due)) { toast({ title: "Start is after the due time", variant: "destructive" }); return; }
    }
    await db.from("crm_tasks").update({ title: edit.title.trim(), due_date: due, start_date: start }).eq("id", edit.id);
    setEdit(null); load();
  };

  const needle = q.trim().toLowerCase();
  const shown = useMemo(() => (tasks || []).filter((t) => !needle || t.title.toLowerCase().includes(needle)
    || (t.assigned_user && (repNames[t.assigned_user] || "").toLowerCase().includes(needle))), [tasks, needle, repNames]);
  const pages = Math.max(1, Math.ceil(shown.length / perPage));
  const slice = shown.slice(page * perPage, page * perPage + perPage);
  const open = (tasks || []).filter((t) => t.status !== "completed").length;
  const inp = "bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white";

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] flex flex-col">
      <div className="p-4 pb-3 flex flex-wrap items-center gap-2 border-b border-white/10">
        <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-[hsl(45,95%,60%)]">
          <CheckSquare className="h-3.5 w-3.5" /> {heading}
        </span>
        <span className="text-[11px] text-white/40">{tasks ? `${open} open` : "…"}</span>
        {control && <div className="ml-auto">{control}</div>}
      </div>

      {full && <div className="px-3 pt-2">
        <div className="relative">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/35" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks or person"
            className="w-full bg-white/5 border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-white/30" />
        </div>
      </div>}

      <div className={`flex-1 px-2 py-2 ${full ? "" : "overflow-y-auto max-h-[300px]"}`}>
        {tasks === null ? <p className="text-center text-xs text-white/40 py-8">Loading…</p>
          : shown.length === 0 ? (needle ? <p className="text-center text-xs text-white/40 py-3">No tasks match.</p> : <div className="px-1 py-1"><ExampleRows note={isToday ? "Nothing for today yet. Add one below — it shows like this:" : "No tasks due in this period. Add one below — it shows like this:"} rows={[
            { primary: "Call back Harbor Financial about pricing", secondary: "3:00 PM · Niko Dvortcsak", meta: "in 2h 15m" },
            { primary: "Send Q1 report to Summit Wealth", secondary: "Due Fri · Jordan Sunia", meta: "in 2d 4h" },
          ]} /></div>)
          : slice.map((t) => {
            const done = t.status === "completed";
            const c = countdown(t.due_date, now);
            const carried = !done && !!t.due_date && new Date(t.due_date) < carryFrom;
            const when = !t.due_date ? "No time"
              : isToday && !t.start_date ? fmtT(t.due_date)
              : t.start_date ? `${fmtDT(t.start_date)} → ${fmtDT(t.due_date)}` : `Due ${fmtDT(t.due_date)}`;
            return (
              <div key={t.id} className="group flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.04]">
                <button type="button" onClick={() => toggle(t)} className="text-white/60 hover:text-white shrink-0" aria-label={done ? "Mark not done" : "Mark done"}>
                  {done ? <CheckSquare className="h-4 w-4 text-emerald-400" /> : <Square className="h-4 w-4" />}
                </button>
                {edit?.id === t.id ? (
                  <div className="flex-1 flex flex-wrap items-center gap-1.5">
                    <input autoFocus value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && saveEdit()}
                      className="flex-1 min-w-[120px] bg-white/5 border border-white/10 rounded px-2 py-1 text-xs text-white" />
                    {isToday ? (
                      <input type="time" value={edit.time} onChange={(e) => setEdit({ ...edit, time: e.target.value })}
                        className="bg-white/5 border border-white/10 rounded px-1.5 py-1 text-xs text-white" />
                    ) : <>
                      <input type="datetime-local" value={edit.start} onChange={(e) => setEdit({ ...edit, start: e.target.value })} title="Start"
                        className="bg-white/5 border border-white/10 rounded px-1.5 py-1 text-xs text-white" />
                      <span className="text-white/40 text-xs">→</span>
                      <input type="datetime-local" value={edit.due} onChange={(e) => setEdit({ ...edit, due: e.target.value })} title="Due"
                        className="bg-white/5 border border-white/10 rounded px-1.5 py-1 text-xs text-white" />
                    </>}
                    <button type="button" onClick={saveEdit} className="text-emerald-300" aria-label="Save"><Check className="h-4 w-4" /></button>
                    <button type="button" onClick={() => setEdit(null)} className="text-white/50" aria-label="Cancel"><X className="h-4 w-4" /></button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs truncate ${done ? "line-through text-white/35" : "text-white"}`}>{t.title}</div>
                      <div className="text-[10px] text-white/40 truncate">
                        {when}
                        {carried && " · from an earlier day"}
                        {t.assigned_user && repNames[t.assigned_user] && ` · ${repNames[t.assigned_user]}`}
                      </div>
                    </div>
                    {!done && (
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold tabular-nums shrink-0 flex items-center gap-1 ${c.late ? "bg-red-500/15 text-red-300" : "bg-white/10 text-white/70"}`}>
                        <Timer className="h-3 w-3" />{c.text}
                      </span>
                    )}
                    <button type="button" onClick={() => setEdit({ id: t.id, title: t.title, time: t.due_date ? toLocalTime(t.due_date) : "", start: t.start_date ? toLocalDT(t.start_date) : "", due: t.due_date ? toLocalDT(t.due_date) : "" })}
                      className="opacity-0 group-hover:opacity-100 text-white/50 hover:text-white" aria-label="Edit"><Pencil className="h-3.5 w-3.5" /></button>
                    <button type="button" onClick={() => remove(t)} className="opacity-0 group-hover:opacity-100 text-white/50 hover:text-red-300" aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                  </>
                )}
              </div>
            );
          })}
      </div>

      {shown.length > perPage && (
        <div className="px-4 pb-2 flex items-center justify-end gap-2 text-[11px] text-white/50">
          <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="h-6 w-6 grid place-items-center rounded-md bg-white/5 hover:bg-white/10 disabled:opacity-30" aria-label="Previous page"><ChevronLeft className="h-3.5 w-3.5" /></button>
          <span className="tabular-nums">{page + 1} / {pages}</span>
          <button type="button" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} className="h-6 w-6 grid place-items-center rounded-md bg-white/5 hover:bg-white/10 disabled:opacity-30" aria-label="Next page"><ChevronRight className="h-3.5 w-3.5" /></button>
        </div>
      )}

      <div className="p-3 border-t border-white/10 flex flex-wrap items-center gap-1.5">
        <input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="New task"
          className={`flex-1 min-w-[140px] ${inp} px-2.5 placeholder:text-white/30`} />
        {isToday ? (
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} title="Due time today (countdown)" className={inp} />
        ) : <>
          <input type="datetime-local" value={startDT} onChange={(e) => setStartDT(e.target.value)} title="Start date and time" aria-label="Start" className={inp} />
          <span className="text-white/40 text-xs">→</span>
          <input type="datetime-local" value={dueDT} onChange={(e) => setDueDT(e.target.value)} title="Due date and time (countdown)" aria-label="Due" className={inp} />
        </>}
        <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className={inp}>
          <option value="" className="bg-[hsl(215,35%,12%)]">Anyone</option>
          {Object.entries(repNames).map(([id, n]) => <option key={id} value={id} className="bg-[hsl(215,35%,12%)]">{n}</option>)}
        </select>
        <button type="button" onClick={add} className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white flex items-center gap-1"><Plus className="h-3.5 w-3.5" /> Add</button>
      </div>
    </div>
  );
}
