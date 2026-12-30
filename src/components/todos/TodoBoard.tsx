import { useCallback, useEffect, useMemo, useState } from "react";
import { AI_NAME, aiWords } from "@/lib/aiName";
import { AlertTriangle, Bell, BellOff, CalendarDays, Check, Pencil, Plus, Repeat, Sparkles, StopCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { addDays, dayView, localToday, missingInstances, nextRemindAt, recurLabel, scheduleView, type Recur, type Row, type Todo } from "@/lib/todos";
import { isSingleDay, rangeAt, type DayRange } from "@/lib/dayRange";
import { RangePicker } from "@/components/service/RangePicker";

/**
 * A login's to-do list (Dec 18 2026). Owner sees their own; admins pick anyone's from "Whose list". Claude's items
 * are highlighted; unticked items carry over; repeating items (daily / weekly / monthly) appear on their days.
 * Rules in src/lib/todos.ts. Used on /admin/todos, /employee/todos and the AI Growth Advisor Today view (compact).
 */
const db = supabase as any;
const fmtDay = (day: string, today: string) => {
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  if (day === addDays(today, -1)) return "Yesterday";
  return new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
};
// datetime-local <-> ISO (the browser's own time zone)
const toLocalInput = (isoStr?: string | null) => { if (!isoStr) return ""; const x = new Date(isoStr); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);
const fmtWhen = (isoStr: string) => new Date(isoStr).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const fmtTime = (isoStr: string) => new Date(isoStr).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
type Kind = "claude" | "manual" | "repeat";
/** Dec 18 2026 (Niko): purple = NewLight's AI (source 'claude'), blue = repeating, yellow = manual, red = urgent (must happen today). */
const TONE: Record<Kind | "urgent", { row: string; chip: string; on: string }> = {
  claude: { row: "bg-violet-500/[0.08] shadow-[inset_3px_0_0_0_rgba(167,139,250,.85)]", chip: "bg-violet-400/20 text-violet-200", on: "border-violet-300/60 bg-violet-400/20 text-violet-100" },
  repeat: { row: "bg-sky-500/[0.08] shadow-[inset_3px_0_0_0_rgba(56,189,248,.85)]", chip: "bg-sky-400/20 text-sky-200", on: "border-sky-300/60 bg-sky-400/20 text-sky-100" },
  manual: { row: "bg-amber-400/[0.07] shadow-[inset_3px_0_0_0_rgba(251,191,36,.85)]", chip: "bg-amber-400/20 text-amber-200", on: "border-amber-300/60 bg-amber-400/20 text-amber-100" },
  urgent: { row: "bg-red-500/[0.12] shadow-[inset_3px_0_0_0_rgba(248,113,113,.95)]", chip: "bg-red-500/25 text-red-200", on: "border-red-300/60 bg-red-500/25 text-red-100" },
};
const short = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

/** Dec 18 2026: pass `range` to follow a page's time picker (AI Growth Advisor); without it the list shows its own.
 *  One day = that day's checklist; a longer range = a schedule grouped by day. */
/** Does nl_todos have the `list` column yet? (Dec 18 2026: added with the sales list; until then everything is the service list.) */
let listColumn: Promise<boolean> | null = null;
const hasListColumn = () => (listColumn ??= db.from("nl_todos").select("list").limit(1).then(({ error }: any) => !error, () => false));

export function TodoBoard({ range, list: which = "service" }: { compact?: boolean; range?: DayRange; list?: "service" | "sales" } = {}) {
  const today = localToday();
  const [listReady, setListReady] = useState<boolean | null>(null);
  useEffect(() => { hasListColumn().then(setListReady); }, []);
  const [ownRange, setOwnRange] = useState<DayRange>(() => rangeAt("day", today));
  const r = range ?? ownRange;
  const single = isSingleDay(r);
  const day = r.from;
  const [me, setMe] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [people, setPeople] = useState<{ user_id: string; name: string }[]>([]);
  const [owner, setOwner] = useState<string | null>(null);
  const [items, setItems] = useState<Todo[] | null>(null);
  const [title, setTitle] = useState("");
  const [addDay, setAddDay] = useState(today);
  const [recur, setRecur] = useState<"" | Recur>("");
  const [open, setOpen] = useState<string | null>(null);
  const [showRepeat, setShowRepeat] = useState(false);
  const [kind, setKind] = useState<"all" | "urgent" | Kind>("all");
  const [urgent, setUrgent] = useState(false);
  const [remindAt, setRemindAt] = useState("");
  const [showRemind, setShowRemind] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id || null;
      setMe(uid); setOwner(uid);
      if (!uid) return;
      const { data: roles } = await db.from("user_roles").select("role").eq("user_id", uid);
      const admin = ((roles || []) as any[]).some((r) => r.role === "admin");
      setIsAdmin(admin);
      if (admin) {
        const { data: ps } = await db.from("employee_profiles").select("user_id, full_name").not("user_id", "is", null).order("full_name").limit(300);
        setPeople(((ps || []) as any[]).filter((p) => p.user_id).map((p) => ({ user_id: p.user_id, name: p.full_name || "Unnamed" })));
      }
    })();
  }, []);

  const load = useCallback(async () => {
    if (!owner || listReady === null) return;
    if (!listReady && which === "sales") { setItems([]); return; }
    const since = r.from < addDays(today, -60) ? r.from : addDays(today, -60);
    let q = db.from("nl_todos").select("*").eq("user_id", owner);
    if (listReady) q = which === "sales" ? q.eq("list", "sales") : q.or("list.is.null,list.eq.service");
    const { data, error } = await q.or(`is_template.eq.true,done_at.is.null,due_on.gte.${since}`).order("created_at").limit(2000);
    if (error) { setItems([]); return; }
    let list = (data || []) as Todo[];
    // Today's repeating items are created when the owner opens their list (never for someone else's view).
    if (owner === me) {
      const miss = missingInstances(list, today);
      if (miss.length) {
        const { data: ins } = await db.from("nl_todos").insert(miss.map((t) => ({ user_id: owner, title: t.title, notes: t.notes || null, due_on: today, source: t.source === "claude" ? "claude" : "recurring", template_id: t.id, created_by: t.created_by || owner, ...(listReady ? { list: which } : {}) })))
          .select("*");
        list = [...list, ...((ins || []) as Todo[])];
      }
    }
    setItems(list);
  }, [owner, me, today, r.from, listReady, which]);
  useEffect(() => { load(); }, [load]);
  // New items default to the first day of the range when it's in the future.
  useEffect(() => { setAddDay(r.from > today ? r.from : today); }, [r.from, today]);

  const groups = useMemo(() => (!items ? [] : single ? [{ day, rows: dayView(items, day, today) }] : scheduleView(items, r.from, r.to, today)), [items, single, day, r.from, r.to, today]);
  const allRows = useMemo(() => groups.flatMap((g) => g.rows), [groups]);
  // Dec 18 2026: filter by type. Claude = app / client work Claude added; Manual = typed in; Repeating = daily/weekly/monthly; Urgent = must happen today.
  const kindOf = (r: (typeof allRows)[number]): Kind => (r.item.source === "claude" ? "claude" : r.item.template_id || r.preview || r.item.source === "recurring" ? "repeat" : "manual");
  const isUrgent = (r: (typeof allRows)[number]) => !!r.item.urgent && !r.item.done_at;
  const counts = { all: allRows.length, urgent: allRows.filter(isUrgent).length, claude: allRows.filter((r) => kindOf(r) === "claude").length, manual: allRows.filter((r) => kindOf(r) === "manual").length, repeat: allRows.filter((r) => kindOf(r) === "repeat").length };
  const pick = (rows: Row[]) => (kind === "all" ? rows : kind === "urgent" ? rows.filter(isUrgent) : rows.filter((x) => kindOf(x) === kind))
    .map((x, n) => ({ x, n })).sort((a, b) => Number(isUrgent(b.x)) - Number(isUrgent(a.x)) || a.n - b.n).map((y) => y.x);
  const shownGroups = groups.map((g) => ({ day: g.day, rows: pick(g.rows) })).filter((g) => g.rows.length > 0);
  const templateOf = (i: Todo) => (i.template_id ? (items || []).find((t) => t.id === i.template_id) : undefined);
  const templates = (items || []).filter((i) => i.is_template && !i.ended_on);
  const viewingOther = owner !== me;

  const add = async () => {
    const t = title.trim();
    if (!t || !owner) return;
    const row: any = { user_id: owner, title: t, due_on: addDay, source: "manual", created_by: me, ...(listReady ? { list: which } : {}) };
    if (recur) Object.assign(row, { is_template: true, recur });
    else if (urgent) row.urgent = true;
    if (remindAt) {
      const at = nextRemindAt(fromLocalInput(remindAt)!, recur || null, new Date());
      if (!at) return toast.error("That reminder time has already passed");
      row.remind_at = at;
    }
    const { error } = await db.from("nl_todos").insert(row);
    if (error) return toast.error(error.message);
    setTitle(""); setRecur(""); setUrgent(false); setRemindAt(""); setShowRemind(false);
    toast.success(`${recur ? `${recurLabel(recur)} from ${short(addDay)}` : addDay === today ? "Added for today" : `Scheduled for ${short(addDay)}`}${row.remind_at ? ` · reminder ${fmtWhen(row.remind_at)}` : ""}`);
    load();
  };
  const toggle = async (i: Todo) => {
    const done_at = i.done_at ? null : new Date().toISOString();
    setItems((xs) => (xs || []).map((x) => (x.id === i.id ? { ...x, done_at } : x)));
    const { error } = await db.from("nl_todos").update({ done_at }).eq("id", i.id);
    if (error) { toast.error(error.message); load(); }
  };
  const remove = async (i: Todo) => {
    const { error } = await db.from("nl_todos").delete().eq("id", i.id);
    if (error) return toast.error(error.message);
    load();
  };
  const stopRepeat = async (t: Todo) => {
    const { error } = await db.from("nl_todos").update({ ended_on: today }).eq("id", t.id);
    if (error) return toast.error(error.message);
    toast.success(`"${aiWords(t.title)}" won't repeat after today`); load();
  };
  const setUrgentFor = async (i: Todo, on: boolean) => {
    setItems((xs) => (xs || []).map((x) => (x.id === i.id ? { ...x, urgent: on } : x)));
    const { error } = await db.from("nl_todos").update({ urgent: on }).eq("id", i.id);
    if (error) { toast.error(error.message); load(); }
  };
  /** A repeating item's reminder is kept on its template so it fires every day the item falls on. */
  const setReminder = async (i: Todo, v: string) => {
    const tpl = templateOf(i);
    const target = tpl || i;
    let at: string | null = null;
    if (v) {
      at = nextRemindAt(fromLocalInput(v)!, tpl ? tpl.recur : null, new Date());
      if (!at) return toast.error("That time has already passed");
    }
    const { error } = await db.from("nl_todos").update({ remind_at: at, reminded_at: null }).eq("id", target.id);
    if (error) return toast.error(error.message);
    toast.success(at ? `Reminder ${tpl ? `${recurLabel(tpl.recur)} at ${fmtTime(at)}` : fmtWhen(at)} · shows at the top of AI Growth Advisor` : "Reminder removed");
    load();
  };
  const saveNotes = async (i: Todo, notes: string) => {
    if ((i.notes || "") === notes) return;
    await db.from("nl_todos").update({ notes: notes || null }).eq("id", i.id);
    setItems((xs) => (xs || []).map((x) => (x.id === i.id ? { ...x, notes } : x)));
  };

  const openCount = allRows.filter((r) => !r.item.done_at && !r.preview).length;
  const doneCount = allRows.filter((r) => r.item.done_at).length;

  return (
    <div className="space-y-3 min-w-0">
      {which === "sales" && listReady === false && <p className="rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">The sales to-do list switches on with the next database update. Until then your items are on the AI Growth Advisor list.</p>}
      {!range && <RangePicker value={ownRange} onChange={setOwnRange} today={today} />}
      <div className="flex flex-wrap items-center gap-2">
        {isAdmin && people.length > 0 && (
          <select value={owner || ""} onChange={(e) => setOwner(e.target.value)} className="rounded-lg border border-white/10 bg-[#0b1220] px-2 py-1.5 text-xs text-white" aria-label="Whose list">
            <option value={me || ""}>My list</option>
            {people.filter((p) => p.user_id !== me).map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
          </select>
        )}
        {!single && <span className="text-xs text-white/50">Schedule · {r.label}</span>}
        <span className="ml-auto text-xs text-white/50">{openCount} open · {doneCount} done</span>
      </div>

      {!viewingOther || isAdmin ? (
        <form onSubmit={(e) => { e.preventDefault(); add(); }} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={viewingOther ? "Add a to-do to their list…" : "Add a to-do…"} className="min-w-[200px] flex-1 bg-transparent px-2 py-1.5 text-sm text-white placeholder:text-white/35 focus:outline-none" />
          <input type="date" value={addDay} min={today} onChange={(e) => setAddDay(e.target.value || today)} className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white" aria-label="For day" />
          <select value={recur} onChange={(e) => setRecur(e.target.value as any)} className="rounded-md border border-white/10 bg-[#0b1220] px-2 py-1 text-xs text-white" aria-label="Repeat">
            <option value="">Doesn't repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option><option value="monthly">Every month</option>
          </select>
          {!recur && (
            <button type="button" onClick={() => setUrgent(!urgent)} title="Very important: must be done today"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold ${urgent ? TONE.urgent.on : "border-white/10 text-white/55 hover:text-white"}`}>
              <AlertTriangle className="h-3.5 w-3.5" />Urgent
            </button>
          )}
          {showRemind || remindAt ? (
            <input type="datetime-local" value={remindAt} onChange={(e) => setRemindAt(e.target.value)} className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white" aria-label="Remind me at" />
          ) : (
            <button type="button" onClick={() => setShowRemind(true)} className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-xs text-white/55 hover:text-white"><Bell className="h-3.5 w-3.5" />Remind me</button>
          )}
          <button type="submit" disabled={!title.trim()} className="inline-flex items-center gap-1 rounded-md bg-[hsl(211,96%,55%)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"><Plus className="h-3.5 w-3.5" />Add</button>
        </form>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        {([["all", "All"], ["urgent", "Urgent"], ["claude", AI_NAME], ["manual", "Manual"], ["repeat", "Repeating"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setKind(k)}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${kind === k ? (k === "all" ? "border-white/40 bg-white/10 text-white" : TONE[k].on) : "border-white/10 text-white/55 hover:text-white"}`}>
            {k === "urgent" && <AlertTriangle className="h-3 w-3 text-red-300" />}{k === "claude" && <Sparkles className="h-3 w-3 text-violet-300" />}{k === "manual" && <Pencil className="h-3 w-3 text-amber-300" />}{k === "repeat" && <Repeat className="h-3 w-3 text-sky-300" />}{l} <span className="text-white/45">{counts[k]}</span>
          </button>
        ))}
      </div>

      <div className={`rounded-xl border border-white/10 bg-white/[0.02] ${single ? "" : "max-h-[560px] overflow-y-auto"}`}>
        {items === null ? <p className="p-4 text-sm text-white/45">Loading…</p> : shownGroups.length === 0
          ? <p className="p-4 text-sm text-white/45">{kind !== "all" && allRows.length ? `Nothing of this kind ${single ? "on this day" : "in this range"}.` : !single ? "Nothing scheduled in this range." : day < today ? "Nothing was on this day." : "Nothing on this day yet."}</p>
          : shownGroups.map((g) => (<div key={g.day}>
            {!single && (
              <div className={`sticky top-0 z-[1] flex items-center gap-2 border-t border-white/10 bg-[#0d1626]/95 px-3 py-1.5 text-[11px] font-semibold first:border-t-0 ${g.day === today ? "text-emerald-300" : g.day < today ? "text-white/45" : "text-white/70"}`}>
                <CalendarDays className="h-3 w-3" />{fmtDay(g.day, today)}
                <span className="font-normal text-white/40">{g.rows.filter((x) => !x.item.done_at && !x.preview).length} open</span>
              </div>
            )}
            {g.rows.map((row) => {
            const r = row;
            const { item: i, carriedFrom, preview } = r;
            const k = kindOf(r);
            const hot = isUrgent(r);
            const tpl = templateOf(i);
            const reminder = (tpl?.remind_at || i.remind_at) && !i.done_at ? (tpl?.remind_at || i.remind_at)! : null;
            return (
              <div key={`${i.id}-${preview ? "p" : ""}`} className={`border-t border-white/[0.06] first:border-t-0 ${!i.done_at ? TONE[hot ? "urgent" : k].row : ""}`}>
                <div className="flex items-start gap-2.5 px-3 py-2">
                  <button type="button" disabled={preview || (viewingOther && !isAdmin)} onClick={() => toggle(i)} aria-label={i.done_at ? "Mark not done" : "Mark done"}
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${i.done_at ? "border-emerald-400 bg-emerald-500/80" : hot ? "border-red-300/80 hover:border-red-200" : "border-white/30 hover:border-white/60"} disabled:opacity-40`}>
                    {i.done_at && <Check className="h-3.5 w-3.5 text-white" />}
                  </button>
                  <button type="button" onClick={() => setOpen(open === i.id ? null : i.id)} className="min-w-0 flex-1 text-left">
                    <p className={`text-sm ${i.done_at ? "text-white/40 line-through" : hot ? "font-semibold text-red-100" : "text-white"}`}>{aiWords(i.title)}</p>
                    <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-2 text-[10.5px] text-white/45">
                      {hot && <span className={`inline-flex items-center gap-1 rounded-full px-1.5 font-semibold ${TONE.urgent.chip}`}><AlertTriangle className="h-2.5 w-2.5" />Urgent · today</span>}
                      {k === "claude" && <span className={`inline-flex items-center gap-1 rounded-full px-1.5 ${TONE.claude.chip}`}><Sparkles className="h-2.5 w-2.5" />{AI_NAME}</span>}
                      {k === "repeat" && <span className={`inline-flex items-center gap-1 rounded-full px-1.5 ${TONE.repeat.chip}`}><Repeat className="h-2.5 w-2.5" />{tpl ? (tpl.ended_on && tpl.ended_on <= today ? "Stopped repeating" : recurLabel(tpl.recur)) : "Repeats"}</span>}
                      {k === "manual" && <span className={`inline-flex items-center gap-1 rounded-full px-1.5 ${TONE.manual.chip}`}><Pencil className="h-2.5 w-2.5" />Manual</span>}
                      {reminder && <span className="inline-flex items-center gap-1 text-white/70"><Bell className="h-2.5 w-2.5" />{tpl ? fmtTime(reminder) : fmtWhen(reminder)}</span>}
                      {carriedFrom && !i.done_at && <span className="text-amber-200">from {short(carriedFrom)}</span>}
                      {i.notes && <span className="min-w-0 max-w-full truncate">{aiWords(i.notes.split("\n")[0])}</span>}
                      {preview && <span>will appear that day</span>}
                      {!carriedFrom && !i.done_at && !preview && i.due_on < today && <span className="text-red-300">not done</span>}
                    </p>
                  </button>
                  {!preview && (!viewingOther || isAdmin) && <button type="button" onClick={() => remove(i)} className="mt-0.5 text-white/25 hover:text-red-300" aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
                {open === i.id && !preview && (
                  <div className="px-3 pb-3 pl-10">
                    <textarea defaultValue={aiWords(i.notes || "")} onBlur={(e) => saveNotes(i, e.target.value.trim())} rows={3} placeholder="Notes" className="w-full rounded-md border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white placeholder:text-white/30" />
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-white/50">
                      {k === "manual" && (!viewingOther || isAdmin) && (
                        <button type="button" onClick={() => setUrgentFor(i, !i.urgent)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${i.urgent ? TONE.urgent.on : "border-white/10 text-white/60 hover:text-white"}`}>
                          <AlertTriangle className="h-3 w-3" />{i.urgent ? "Urgent today · on" : "Mark urgent today"}
                        </button>
                      )}
                      <Bell className="h-3 w-3" />{tpl ? `Remind (${recurLabel(tpl.recur).toLowerCase()})` : "Remind me"}
                      <input type="datetime-local" key={(tpl || i).remind_at || "none"} defaultValue={toLocalInput((tpl || i).remind_at)} onBlur={(e) => { if (e.target.value !== toLocalInput((tpl || i).remind_at)) setReminder(i, e.target.value); }}
                        className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-white" aria-label="Reminder" />
                      {(tpl || i).remind_at && <button type="button" onClick={() => setReminder(i, "")} className="inline-flex items-center gap-1 text-white/50 hover:text-red-300"><BellOff className="h-3 w-3" />Remove</button>}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-white/50">
                      <CalendarDays className="h-3 w-3" />Move to
                      <input type="date" defaultValue={i.due_on} onChange={async (e) => { if (!e.target.value) return; await db.from("nl_todos").update({ due_on: e.target.value }).eq("id", i.id); load(); }} className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-white" />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          </div>))}
      </div>

      {(
        <div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <button type="button" onClick={() => setShowRepeat(!showRepeat)} className="mb-2 flex w-full items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/50"><Repeat className="h-3 w-3" />Repeating ({templates.length})</button>
            {templates.length === 0 ? <p className="text-xs text-white/40">Pick "Every day / week / month" when adding a to-do.</p>
              : (showRepeat ? templates : templates.slice(0, 3)).map((t) => (
                <div key={t.id} className="flex items-center gap-2 py-1 text-xs">
                  <span className="flex-1 truncate text-white/80">{aiWords(t.title)}</span>
                  <span className="text-sky-200/70">{recurLabel(t.recur)}{t.remind_at ? ` · ${fmtTime(t.remind_at)}` : ""}</span>
                  {(!viewingOther || isAdmin) && <button type="button" onClick={() => stopRepeat(t)} className="text-white/30 hover:text-amber-200" title="Stop repeating"><StopCircle className="h-3.5 w-3.5" /></button>}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
