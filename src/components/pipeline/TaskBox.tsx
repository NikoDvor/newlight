import { useCallback, useEffect, useState, type ReactNode } from "react";
import { CheckSquare, Plus, Square, Trash2, Timer, Pencil, Check, X } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { NEWLIGHT_INTERNAL_CLIENT_ID, clientScope, ownerClientId } from "@/lib/newlightInternal";

/**
 * Admin Dashboard task box (Dec 8 2026): everyone's tasks for today in NewLight's own workspace
 * (crm_tasks, client = NewLight Internal, category "dashboard"), plus anything still open from
 * earlier days. Add / edit the title and time, tick off, delete. Each task counts down to its time.
 * Sits next to the Meetings widget so the day's tasks and calendar read together.
 * Dec 9 2026: optional range/control — the Dashboard can show tasks due in any week, month, quarter, year or all time;
 * then each task carries a due date as well as a time, and the countdown runs the same way.
 */
const db = supabase as any;
interface Task { id: string; title: string; due_date: string | null; status: string; assigned_user: string | null }

const toLocalInput = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(11, 16); };
function atToday(hhmm: string) { const [h, m] = hhmm.split(":").map(Number); const d = new Date(); d.setHours(h || 0, m || 0, 0, 0); return d.toISOString(); }
const ymd = (d: Date) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
/** Local date (yyyy-mm-dd) + optional time → ISO; no time = end of that day. */
function atDate(date: string, hhmm: string) {
  const [y, mo, da] = date.split("-").map(Number); const d = new Date(y, (mo || 1) - 1, da || 1);
  if (hhmm) { const [h, m] = hhmm.split(":").map(Number); d.setHours(h || 0, m || 0, 0, 0); } else d.setHours(23, 59, 0, 0);
  return d.toISOString();
}
type Range = { start: Date; end: Date; label: string; grain?: string };

function countdown(iso: string | null, now: number) {
  if (!iso) return { text: "No time", late: false };
  const ms = new Date(iso).getTime() - now;
  const abs = Math.abs(ms);
  const h = Math.floor(abs / 3600_000), m = Math.floor((abs % 3600_000) / 60_000), d = Math.floor(abs / 86400_000);
  const t = d >= 1 ? `${d}d ${h % 24}h` : h ? `${h}h ${m}m` : `${m}m`;
  return ms >= 0 ? { text: `in ${t}`, late: false } : { text: `${t} late`, late: true };
}

export default function TaskBox({ repNames, category = "dashboard", title: dayHeading = "Today's tasks", range, control }: { repNames: Record<string, string>; category?: string; title?: string; range?: Range; control?: ReactNode }) {
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const isToday = !range || (range.grain === "day" && range.start.getTime() <= Date.now() && Date.now() < range.end.getTime());
  const allTime = range?.grain === "all";
  // Window shown: today by default, else the picked period. Open tasks from before it carry in whenever the window includes now.
  const winStart = isToday ? todayStart : allTime ? null : range!.start;
  const winEnd = isToday ? new Date(todayStart.getTime() + 86400_000) : allTime ? null : range!.end;
  const includesNow = isToday || allTime || (range!.start.getTime() <= Date.now() && Date.now() < range!.end.getTime());
  const heading = isToday ? dayHeading : `Tasks · ${allTime ? "All time" : range!.label}`;
  const defaultDate = () => ymd(includesNow || !winStart ? new Date() : winStart);
  const winKey = `${winStart?.getTime() ?? "a"}-${winEnd?.getTime() ?? "a"}`;
  const carryFrom = winStart && winStart < todayStart ? winStart : todayStart;
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [date, setDate] = useState(defaultDate);
  useEffect(() => { setDate(defaultDate()); }, [winKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [assignee, setAssignee] = useState("");
  const [edit, setEdit] = useState<{ id: string; title: string; time: string; date: string } | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  const load = useCallback(async () => {
    const base = () => db.from("crm_tasks").select("id, title, due_date, status, assigned_user").or(clientScope(NEWLIGHT_INTERNAL_CLIENT_ID)).eq("task_category", category);
    let inWin = base();
    if (winStart) inWin = inWin.gte("due_date", winStart.toISOString());
    if (winEnd) inWin = inWin.lt("due_date", winEnd.toISOString());
    const [{ data: inside }, { data: carried }] = await Promise.all([
      inWin.order("due_date", { ascending: true }).limit(1000),
      includesNow && !allTime ? base().eq("status", "open").lt("due_date", carryFrom.toISOString()).limit(50) : Promise.resolve({ data: [] }),
    ]);
    const seen = new Set<string>();
    const all: Task[] = [...(carried || []), ...(inside || [])].filter((t: Task) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
    all.sort((a, b) => (a.status === "completed" ? 1 : 0) - (b.status === "completed" ? 1 : 0) || (a.due_date || "").localeCompare(b.due_date || ""));
    setTasks(all);
  }, [category, winKey, includesNow, allTime]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  const add = async () => {
    if (!title.trim()) return;
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await db.from("crm_tasks").insert({
      client_id: ownerClientId(NEWLIGHT_INTERNAL_CLIENT_ID), title: title.trim(), status: "open", priority: "medium", task_category: category,
      due_date: !isToday ? atDate(date || defaultDate(), time) : time ? atToday(time) : (() => { const d = new Date(); d.setHours(23, 59, 0, 0); return d.toISOString(); })(),
      assigned_user: assignee || null, created_by: user?.id ?? null,
    });
    if (error) { toast({ title: "Task not added", description: error.message, variant: "destructive" }); return; }
    setTitle(""); setTime(""); load();
  };
  const toggle = async (t: Task) => {
    await db.from("crm_tasks").update({ status: t.status === "completed" ? "open" : "completed" }).eq("id", t.id); load();
  };
  const remove = async (t: Task) => { await db.from("crm_tasks").delete().eq("id", t.id); load(); };
  const saveEdit = async () => {
    if (!edit || !edit.title.trim()) return;
    const t = tasks?.find((x) => x.id === edit.id);
    let due = t?.due_date || null;
    if (edit.date) due = atDate(edit.date, edit.time);
    else if (edit.time) { const d = new Date(due || Date.now()); const [h, m] = edit.time.split(":").map(Number); d.setHours(h, m, 0, 0); due = d.toISOString(); }
    await db.from("crm_tasks").update({ title: edit.title.trim(), due_date: due }).eq("id", edit.id);
    setEdit(null); load();
  };

  const open = (tasks || []).filter((t) => t.status !== "completed").length;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] flex flex-col">
      <div className="p-4 pb-3 flex flex-wrap items-center gap-2 border-b border-white/10">
        <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-[hsl(45,95%,60%)]">
          <CheckSquare className="h-3.5 w-3.5" /> {heading}
        </span>
        {control && <div className="ml-auto">{control}</div>}
        <span className={`text-[11px] text-white/40 ${control ? "" : "ml-auto"}`}>{tasks ? `${open} open` : "…"}</span>
      </div>

      <div className="flex-1 overflow-y-auto max-h-[300px] px-2 py-2">
        {tasks === null ? <p className="text-center text-xs text-white/40 py-8">Loading…</p>
          : tasks.length === 0 ? <p className="text-center text-xs text-white/40 py-3">{isToday ? "Nothing for today yet. Add the first task below." : "No tasks due in this period. Add one below."}</p>
          : tasks.map((t) => {
            const done = t.status === "completed";
            const c = countdown(t.due_date, now);
            const carried = !done && !!t.due_date && new Date(t.due_date) < carryFrom;
            return (
              <div key={t.id} className="group flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.04]">
                <button type="button" onClick={() => toggle(t)} className="text-white/60 hover:text-white shrink-0" aria-label={done ? "Mark not done" : "Mark done"}>
                  {done ? <CheckSquare className="h-4 w-4 text-emerald-400" /> : <Square className="h-4 w-4" />}
                </button>
                {edit?.id === t.id ? (
                  <div className="flex-1 flex items-center gap-1.5">
                    <input autoFocus value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && saveEdit()}
                      className="flex-1 bg-white/5 border border-white/10 rounded px-2 py-1 text-xs text-white" />
                    {!isToday && <input type="date" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })}
                      className="bg-white/5 border border-white/10 rounded px-1.5 py-1 text-xs text-white" />}
                    <input type="time" value={edit.time} onChange={(e) => setEdit({ ...edit, time: e.target.value })}
                      className="bg-white/5 border border-white/10 rounded px-1.5 py-1 text-xs text-white" />
                    <button type="button" onClick={saveEdit} className="text-emerald-300" aria-label="Save"><Check className="h-4 w-4" /></button>
                    <button type="button" onClick={() => setEdit(null)} className="text-white/50" aria-label="Cancel"><X className="h-4 w-4" /></button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs truncate ${done ? "line-through text-white/35" : "text-white"}`}>{t.title}</div>
                      <div className="text-[10px] text-white/40 truncate">
                        {t.due_date ? (isToday ? "" : new Date(t.due_date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) + " · ") + new Date(t.due_date).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "No time"}
                        {carried && " · from an earlier day"}
                        {t.assigned_user && repNames[t.assigned_user] && ` · ${repNames[t.assigned_user]}`}
                      </div>
                    </div>
                    {!done && (
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold tabular-nums shrink-0 flex items-center gap-1 ${c.late ? "bg-red-500/15 text-red-300" : "bg-white/10 text-white/70"}`}>
                        <Timer className="h-3 w-3" />{c.text}
                      </span>
                    )}
                    <button type="button" onClick={() => setEdit({ id: t.id, title: t.title, time: t.due_date ? toLocalInput(t.due_date) : "", date: !isToday && t.due_date ? ymd(new Date(t.due_date)) : "" })}
                      className="opacity-0 group-hover:opacity-100 text-white/50 hover:text-white" aria-label="Edit"><Pencil className="h-3.5 w-3.5" /></button>
                    <button type="button" onClick={() => remove(t)} className="opacity-0 group-hover:opacity-100 text-white/50 hover:text-red-300" aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                  </>
                )}
              </div>
            );
          })}
      </div>

      <div className="p-3 border-t border-white/10 flex flex-wrap gap-1.5">
        <input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="New task"
          className="flex-1 min-w-[140px] bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-white/30" />
        {!isToday && <input type="date" value={date} onChange={(e) => setDate(e.target.value)} title="Due date"
          className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white" />}
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} title={isToday ? "Due time today (countdown)" : "Due time (countdown)"}
          className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white" />
        <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white">
          <option value="" className="bg-[hsl(215,35%,12%)]">Anyone</option>
          {Object.entries(repNames).map(([id, n]) => <option key={id} value={id} className="bg-[hsl(215,35%,12%)]">{n}</option>)}
        </select>
        <button type="button" onClick={add} className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white flex items-center gap-1"><Plus className="h-3.5 w-3.5" /> Add</button>
      </div>
    </div>
  );
}
