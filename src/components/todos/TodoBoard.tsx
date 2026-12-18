import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Plus, Repeat, Sparkles, StopCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { addDays, dayView, localToday, missingInstances, recurLabel, upcoming, type Recur, type Todo } from "@/lib/todos";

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
const short = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

export function TodoBoard(_props: { compact?: boolean } = {}) {
  const today = localToday();
  const [me, setMe] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [people, setPeople] = useState<{ user_id: string; name: string }[]>([]);
  const [owner, setOwner] = useState<string | null>(null);
  const [items, setItems] = useState<Todo[] | null>(null);
  const [day, setDay] = useState(today);
  const [title, setTitle] = useState("");
  const [addDay, setAddDay] = useState(today);
  const [recur, setRecur] = useState<"" | Recur>("");
  const [open, setOpen] = useState<string | null>(null);
  const [showRepeat, setShowRepeat] = useState(false);
  const [kind, setKind] = useState<"all" | "claude" | "manual" | "repeat">("all");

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
    if (!owner) return;
    const since = addDays(today, -60);
    const { data, error } = await db.from("nl_todos").select("*").eq("user_id", owner)
      .or(`is_template.eq.true,done_at.is.null,due_on.gte.${since}`).order("created_at").limit(2000);
    if (error) { setItems([]); return; }
    let list = (data || []) as Todo[];
    // Today's repeating items are created when the owner opens their list (never for someone else's view).
    if (owner === me) {
      const miss = missingInstances(list, today);
      if (miss.length) {
        const { data: ins } = await db.from("nl_todos").insert(miss.map((t) => ({ user_id: owner, title: t.title, notes: t.notes || null, due_on: today, source: t.source === "claude" ? "claude" : "recurring", template_id: t.id, created_by: t.created_by || owner })))
          .select("*");
        list = [...list, ...((ins || []) as Todo[])];
      }
    }
    setItems(list);
  }, [owner, me, today]);
  useEffect(() => { load(); }, [load]);

  const allRows = useMemo(() => (items ? dayView(items, day, today) : []), [items, day, today]);
  // Dec 18 2026: filter by who made it. Claude = Claude's app / client work; Manual = typed in; Repeating = daily/weekly/monthly.
  const kindOf = (r: (typeof allRows)[number]) => (r.item.template_id || r.preview ? "repeat" : r.item.source === "claude" ? "claude" : "manual");
  const counts = { all: allRows.length, claude: allRows.filter((r) => r.item.source === "claude").length, manual: allRows.filter((r) => kindOf(r) === "manual").length, repeat: allRows.filter((r) => kindOf(r) === "repeat").length };
  const rows = kind === "all" ? allRows : kind === "claude" ? allRows.filter((r) => r.item.source === "claude") : allRows.filter((r) => kindOf(r) === kind);
  const next = useMemo(() => (items ? upcoming(items, today) : []), [items, today]);
  const templates = (items || []).filter((i) => i.is_template && !i.ended_on);
  const viewingOther = owner !== me;

  const add = async () => {
    const t = title.trim();
    if (!t || !owner) return;
    const row: any = { user_id: owner, title: t, due_on: addDay, source: "manual", created_by: me };
    if (recur) Object.assign(row, { is_template: true, recur });
    const { error } = await db.from("nl_todos").insert(row);
    if (error) return toast.error(error.message);
    setTitle(""); setRecur("");
    toast.success(recur ? `${recurLabel(recur)} from ${short(addDay)}` : addDay === today ? "Added for today" : `Scheduled for ${short(addDay)}`);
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
    toast.success(`"${t.title}" won't repeat after today`); load();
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
      <div className="flex flex-wrap items-center gap-2">
        {isAdmin && people.length > 0 && (
          <select value={owner || ""} onChange={(e) => { setOwner(e.target.value); setDay(today); }} className="rounded-lg border border-white/10 bg-[#0b1220] px-2 py-1.5 text-xs text-white" aria-label="Whose list">
            <option value={me || ""}>My list</option>
            {people.filter((p) => p.user_id !== me).map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
          </select>
        )}
        <div className="flex items-center gap-1 rounded-lg border border-white/10 p-0.5">
          <button type="button" onClick={() => setDay(addDays(day, -1))} className="rounded-md p-1 text-white/60 hover:text-white" aria-label="Previous day"><ChevronLeft className="h-4 w-4" /></button>
          <span className="min-w-[110px] text-center text-xs font-semibold text-white">{fmtDay(day, today)}</span>
          <button type="button" onClick={() => setDay(addDays(day, 1))} className="rounded-md p-1 text-white/60 hover:text-white" aria-label="Next day"><ChevronRight className="h-4 w-4" /></button>
        </div>
        {day !== today && <button type="button" onClick={() => setDay(today)} className="text-xs text-sky-300 hover:underline">Back to today</button>}
        <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white" aria-label="Go to day" />
        <span className="ml-auto text-xs text-white/50">{openCount} open · {doneCount} done</span>
      </div>

      {!viewingOther || isAdmin ? (
        <form onSubmit={(e) => { e.preventDefault(); add(); }} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={viewingOther ? "Add a to-do to their list…" : "Add a to-do…"} className="min-w-[200px] flex-1 bg-transparent px-2 py-1.5 text-sm text-white placeholder:text-white/35 focus:outline-none" />
          <input type="date" value={addDay} min={today} onChange={(e) => setAddDay(e.target.value || today)} className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white" aria-label="For day" />
          <select value={recur} onChange={(e) => setRecur(e.target.value as any)} className="rounded-md border border-white/10 bg-[#0b1220] px-2 py-1 text-xs text-white" aria-label="Repeat">
            <option value="">Doesn't repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option><option value="monthly">Every month</option>
          </select>
          <button type="submit" disabled={!title.trim()} className="inline-flex items-center gap-1 rounded-md bg-[hsl(211,96%,55%)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"><Plus className="h-3.5 w-3.5" />Add</button>
        </form>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        {([["all", "All"], ["claude", "Claude"], ["manual", "Manual"], ["repeat", "Repeating"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setKind(k)}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${kind === k ? (k === "claude" ? "border-violet-300/60 bg-violet-400/20 text-violet-100" : "border-white/40 bg-white/10 text-white") : "border-white/10 text-white/55 hover:text-white"}`}>
            {k === "claude" && <Sparkles className="h-3 w-3" />}{k === "repeat" && <Repeat className="h-3 w-3" />}{l} <span className="text-white/45">{counts[k]}</span>
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-white/10 bg-white/[0.02]">
        {items === null ? <p className="p-4 text-sm text-white/45">Loading…</p> : rows.length === 0
          ? <p className="p-4 text-sm text-white/45">{kind !== "all" && allRows.length ? "Nothing of this kind on this day." : day < today ? "Nothing was on this day." : "Nothing on this day yet."}</p>
          : rows.map(({ item: i, carriedFrom, preview }) => {
            const claude = i.source === "claude";
            return (
              <div key={`${i.id}-${preview ? "p" : ""}`} className={`border-t border-white/[0.06] first:border-t-0 ${claude && !i.done_at ? "bg-violet-500/[0.07] shadow-[inset_3px_0_0_0_rgba(167,139,250,.8)]" : ""}`}>
                <div className="flex items-start gap-2.5 px-3 py-2">
                  <button type="button" disabled={preview || (viewingOther && !isAdmin)} onClick={() => toggle(i)} aria-label={i.done_at ? "Mark not done" : "Mark done"}
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${i.done_at ? "border-emerald-400 bg-emerald-500/80" : "border-white/30 hover:border-white/60"} disabled:opacity-40`}>
                    {i.done_at && <Check className="h-3.5 w-3.5 text-white" />}
                  </button>
                  <button type="button" onClick={() => setOpen(open === i.id ? null : i.id)} className="min-w-0 flex-1 text-left">
                    <p className={`text-sm ${i.done_at ? "text-white/40 line-through" : "text-white"}`}>{i.title}</p>
                    <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-2 text-[10.5px] text-white/45">
                      {claude && <span className="inline-flex items-center gap-1 rounded-full bg-violet-400/20 px-1.5 text-violet-200"><Sparkles className="h-2.5 w-2.5" />Claude</span>}
                      {(i.template_id || preview) && <span className="inline-flex items-center gap-1"><Repeat className="h-2.5 w-2.5" />repeats</span>}
                      {carriedFrom && !i.done_at && <span className="text-amber-200">from {short(carriedFrom)}</span>}
                      {i.notes && <span className="min-w-0 max-w-full truncate">{i.notes.split("\n")[0]}</span>}
                      {preview && <span>will appear that day</span>}
                    </p>
                  </button>
                  {!preview && (!viewingOther || isAdmin) && <button type="button" onClick={() => remove(i)} className="mt-0.5 text-white/25 hover:text-red-300" aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
                {open === i.id && !preview && (
                  <div className="px-3 pb-3 pl-10">
                    <textarea defaultValue={i.notes || ""} onBlur={(e) => saveNotes(i, e.target.value.trim())} rows={3} placeholder="Notes" className="w-full rounded-md border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white placeholder:text-white/30" />
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-white/50">
                      <CalendarDays className="h-3 w-3" />Move to
                      <input type="date" defaultValue={i.due_on} onChange={async (e) => { if (!e.target.value) return; await db.from("nl_todos").update({ due_on: e.target.value }).eq("id", i.id); load(); }} className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-white" />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
      </div>

      {(
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/50">Coming up</p>
            <div className="grid grid-cols-7 gap-1">
              {next.map((n) => (
                <button key={n.day} type="button" onClick={() => setDay(n.day)} className={`rounded-lg py-1.5 text-center ${day === n.day ? "bg-white/10" : "bg-white/[0.03] hover:bg-white/[0.06]"}`}>
                  <p className="text-[10px] text-white/45">{new Date(`${n.day}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" })}</p>
                  <p className={`text-sm font-bold ${n.open ? "text-white" : "text-white/25"}`}>{n.open}</p>
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <button type="button" onClick={() => setShowRepeat(!showRepeat)} className="mb-2 flex w-full items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/50"><Repeat className="h-3 w-3" />Repeating ({templates.length})</button>
            {templates.length === 0 ? <p className="text-xs text-white/40">Pick "Every day / week / month" when adding a to-do.</p>
              : (showRepeat ? templates : templates.slice(0, 3)).map((t) => (
                <div key={t.id} className="flex items-center gap-2 py-1 text-xs">
                  <span className="flex-1 truncate text-white/80">{t.title}</span>
                  <span className="text-white/40">{recurLabel(t.recur)}</span>
                  {(!viewingOther || isAdmin) && <button type="button" onClick={() => stopRepeat(t)} className="text-white/30 hover:text-amber-200" title="Stop repeating"><StopCircle className="h-3.5 w-3.5" /></button>}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
