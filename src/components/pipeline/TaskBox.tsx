import { useCallback, useEffect, useState } from "react";
import { CheckSquare, Plus, Square, Trash2, Timer, Pencil, Check, X } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { NEWLIGHT_INTERNAL_CLIENT_ID, clientScope, ownerClientId } from "@/lib/newlightInternal";

/**
 * Admin Dashboard task box (Dec 8 2026): everyone's tasks for today in NewLight's own workspace
 * (crm_tasks, client = NewLight Internal, category "dashboard"), plus anything still open from
 * earlier days. Add / edit the title and time, tick off, delete. Each task counts down to its time.
 * Sits next to the Meetings widget so the day's tasks and calendar read together.
 */
const db = supabase as any;
interface Task { id: string; title: string; due_date: string | null; status: string; assigned_user: string | null }

const toLocalInput = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(11, 16); };
function atToday(hhmm: string) { const [h, m] = hhmm.split(":").map(Number); const d = new Date(); d.setHours(h || 0, m || 0, 0, 0); return d.toISOString(); }

function countdown(iso: string | null, now: number) {
  if (!iso) return { text: "No time", late: false };
  const ms = new Date(iso).getTime() - now;
  const abs = Math.abs(ms);
  const h = Math.floor(abs / 3600_000), m = Math.floor((abs % 3600_000) / 60_000), d = Math.floor(abs / 86400_000);
  const t = d >= 1 ? `${d}d ${h % 24}h` : h ? `${h}h ${m}m` : `${m}m`;
  return ms >= 0 ? { text: `in ${t}`, late: false } : { text: `${t} late`, late: true };
}

export default function TaskBox({ repNames, category = "dashboard", title: heading = "Today's tasks" }: { repNames: Record<string, string>; category?: string; title?: string }) {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [assignee, setAssignee] = useState("");
  const [edit, setEdit] = useState<{ id: string; title: string; time: string } | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  const load = useCallback(async () => {
    const s = new Date(); s.setHours(0, 0, 0, 0);
    const e = new Date(s.getTime() + 86400_000);
    const [{ data: todays }, { data: carried }] = await Promise.all([
      db.from("crm_tasks").select("id, title, due_date, status, assigned_user").or(clientScope(NEWLIGHT_INTERNAL_CLIENT_ID))
        .eq("task_category", category).gte("due_date", s.toISOString()).lt("due_date", e.toISOString()),
      db.from("crm_tasks").select("id, title, due_date, status, assigned_user").or(clientScope(NEWLIGHT_INTERNAL_CLIENT_ID))
        .eq("task_category", category).eq("status", "open").lt("due_date", s.toISOString()).limit(50),
    ]);
    const all: Task[] = [...(carried || []), ...(todays || [])];
    all.sort((a, b) => (a.status === "completed" ? 1 : 0) - (b.status === "completed" ? 1 : 0) || (a.due_date || "").localeCompare(b.due_date || ""));
    setTasks(all);
  }, [category]);
  useEffect(() => { load(); }, [load]);

  const add = async () => {
    if (!title.trim()) return;
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await db.from("crm_tasks").insert({
      client_id: ownerClientId(NEWLIGHT_INTERNAL_CLIENT_ID), title: title.trim(), status: "open", priority: "medium", task_category: category,
      due_date: time ? atToday(time) : (() => { const d = new Date(); d.setHours(23, 59, 0, 0); return d.toISOString(); })(),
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
    if (edit.time) { const d = new Date(due || Date.now()); const [h, m] = edit.time.split(":").map(Number); d.setHours(h, m, 0, 0); due = d.toISOString(); }
    await db.from("crm_tasks").update({ title: edit.title.trim(), due_date: due }).eq("id", edit.id);
    setEdit(null); load();
  };

  const open = (tasks || []).filter((t) => t.status !== "completed").length;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] flex flex-col min-h-[320px]">
      <div className="p-4 pb-3 flex items-center gap-2 border-b border-white/10">
        <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-[hsl(45,95%,60%)]">
          <CheckSquare className="h-3.5 w-3.5" /> {heading}
        </span>
        <span className="text-[11px] text-white/40 ml-auto">{tasks ? `${open} open` : "…"}</span>
      </div>

      <div className="flex-1 overflow-y-auto max-h-[300px] px-2 py-2">
        {tasks === null ? <p className="text-center text-xs text-white/40 py-8">Loading…</p>
          : tasks.length === 0 ? <p className="text-center text-xs text-white/40 py-8">Nothing for today yet. Add the first task below.</p>
          : tasks.map((t) => {
            const done = t.status === "completed";
            const c = countdown(t.due_date, now);
            const carried = t.due_date && new Date(t.due_date) < new Date(new Date().setHours(0, 0, 0, 0));
            return (
              <div key={t.id} className="group flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.04]">
                <button type="button" onClick={() => toggle(t)} className="text-white/60 hover:text-white shrink-0" aria-label={done ? "Mark not done" : "Mark done"}>
                  {done ? <CheckSquare className="h-4 w-4 text-emerald-400" /> : <Square className="h-4 w-4" />}
                </button>
                {edit?.id === t.id ? (
                  <div className="flex-1 flex items-center gap-1.5">
                    <input autoFocus value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && saveEdit()}
                      className="flex-1 bg-white/5 border border-white/10 rounded px-2 py-1 text-xs text-white" />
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
                        {t.due_date ? new Date(t.due_date).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "No time"}
                        {carried && " · from an earlier day"}
                        {t.assigned_user && repNames[t.assigned_user] && ` · ${repNames[t.assigned_user]}`}
                      </div>
                    </div>
                    {!done && (
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold tabular-nums shrink-0 flex items-center gap-1 ${c.late ? "bg-red-500/15 text-red-300" : "bg-white/10 text-white/70"}`}>
                        <Timer className="h-3 w-3" />{c.text}
                      </span>
                    )}
                    <button type="button" onClick={() => setEdit({ id: t.id, title: t.title, time: t.due_date ? toLocalInput(t.due_date) : "" })}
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
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} title="Due time today (countdown)"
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
