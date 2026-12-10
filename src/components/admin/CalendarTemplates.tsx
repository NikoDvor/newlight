import { useEffect, useState } from "react";
import { CalendarPlus, Clock, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Template {
  id: string;
  name: string;
  calendar_type: string;
  timezone: string | null;
  availability: Record<string, { enabled?: boolean; start?: string; end?: string }> | null;
}
interface Person { user_id: string; full_name: string; email: string | null }

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const DAY_LABEL: Record<string, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };

/** "Mon–Fri 09:00–17:00 · Sat 10:00–14:00": days with the same hours are grouped. */
export function hoursSummary(a: Template["availability"]): string {
  if (!a) return "No hours set";
  const on = DAYS.filter((d) => a[d]?.enabled);
  if (!on.length) return "No hours set";
  const groups: { days: string[]; hrs: string }[] = [];
  on.forEach((d) => {
    const hrs = `${a[d]?.start}–${a[d]?.end}`;
    const last = groups[groups.length - 1];
    const prev = last ? last.days[last.days.length - 1] : null;
    if (last && last.hrs === hrs && prev && DAYS.indexOf(d) === DAYS.indexOf(prev as any) + 1) last.days.push(d);
    else groups.push({ days: [d], hrs });
  });
  return groups.map((g) => `${DAY_LABEL[g.days[0]]}${g.days.length > 1 ? `–${DAY_LABEL[g.days[g.days.length - 1]]}` : ""} ${g.hrs}`).join(" · ");
}

/** Unassigned calendar templates (one per position type). "Assign to" gives a person their own copy. */
export function CalendarTemplates({ onAssigned }: { onAssigned?: () => void }) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [owned, setOwned] = useState<Record<string, Set<string>>>({}); // calendar_type -> user ids that already have one
  const [pick, setPick] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // Dec 10 2026 (Niko): template hours can be changed here; new copies get them.
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Template["availability"]>(null);
  const saveHours = async (t: Template) => {
    for (const d of DAYS) {
      const x = draft?.[d];
      if (x?.enabled && (!x.start || !x.end || x.start >= x.end)) return toast.error(`${DAY_LABEL[d]}: the end time must be after the start time`);
    }
    setBusy(t.id);
    const { error } = await (supabase as any).from("bdr_calendars").update({ availability: { ...(t.availability || {}), ...(draft || {}) } }).eq("id", t.id).eq("is_template", true);
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success(`${t.name} hours saved — people already given this calendar keep their own hours`);
    setEditing(null); await load();
  };

  const load = async () => {
    setLoading(true);
    const db = supabase as any;
    const [tRes, pRes, oRes] = await Promise.all([
      db.from("bdr_calendars").select("id, name, calendar_type, timezone, availability").eq("is_template", true).order("calendar_type"),
      db.from("employee_profiles").select("user_id, full_name, email").not("user_id", "is", null).order("full_name"),
      db.from("bdr_calendars").select("user_id, calendar_type").eq("is_template", false).not("user_id", "is", null),
    ]);
    setTemplates((tRes.data as Template[]) || []);
    const seen = new Set<string>();
    setPeople(((pRes.data as Person[]) || []).filter((p) => p.full_name && !seen.has(p.user_id) && seen.add(p.user_id)));
    const map: Record<string, Set<string>> = {};
    ((oRes.data as any[]) || []).forEach((r) => { (map[r.calendar_type] ||= new Set()).add(r.user_id); });
    setOwned(map);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const assign = async (t: Template) => {
    const userId = pick[t.id];
    if (!userId) return;
    const person = people.find((p) => p.user_id === userId);
    if (!window.confirm(`Give ${person?.full_name || "this person"} a ${t.name}? The template stays available for others.`)) return;
    setBusy(t.id);
    const { error } = await (supabase as any).rpc("nl_assign_calendar_template", { _template_id: t.id, _user_id: userId });
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success(`${t.name} assigned to ${person?.full_name || "employee"}`);
    setPick((p) => ({ ...p, [t.id]: "" }));
    await load();
    onAssigned?.();
  };

  if (loading) return <div className="py-4"><Loader2 className="h-4 w-4 animate-spin text-white/40" /></div>;
  if (!templates.length) return null;

  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
      <div>
        <h2 className="text-sm font-semibold flex items-center gap-2"><CalendarPlus className="h-4 w-4" /> Calendar templates</h2>
        <p className="text-xs text-white/50">One per position. Assigning gives that person their own copy with these hours — edit them on their calendar afterwards.</p>
      </div>
      <ul className="divide-y divide-white/5">
        {templates.map((t) => {
          const taken = owned[t.calendar_type] || new Set<string>();
          return (
            <li key={t.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{t.name}</p>
                <p className="text-xs text-white/45 truncate">{hoursSummary(t.availability)} · {t.timezone || "America/Los_Angeles"}</p>
                {editing === t.id && (
                  <div className="mt-2 space-y-1.5">
                    {DAYS.map((d) => {
                      const x = draft?.[d] || { enabled: false, start: "09:00", end: "17:00" };
                      const set = (v: Partial<typeof x>) => setDraft((o) => ({ ...(o || {}), [d]: { ...x, ...v } }));
                      return (
                        <div key={d} className="flex items-center gap-2 text-xs">
                          <label className="w-14 flex items-center gap-1.5"><input type="checkbox" checked={!!x.enabled} onChange={(e) => set({ enabled: e.target.checked })} /> {DAY_LABEL[d]}</label>
                          <input type="time" value={x.start || ""} disabled={!x.enabled} onChange={(e) => set({ start: e.target.value })} className="bg-white/5 border border-white/10 rounded px-1.5 py-1 text-white disabled:opacity-40" />
                          <span className="text-white/40">to</span>
                          <input type="time" value={x.end || ""} disabled={!x.enabled} onChange={(e) => set({ end: e.target.value })} className="bg-white/5 border border-white/10 rounded px-1.5 py-1 text-white disabled:opacity-40" />
                        </div>
                      );
                    })}
                    <div className="flex gap-2 pt-1">
                      <Button size="sm" className="h-7" disabled={busy === t.id} onClick={() => saveHours(t)}>Save hours</Button>
                      <Button size="sm" variant="ghost" className="h-7" onClick={() => setEditing(null)}>Cancel</Button>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 self-start sm:self-center">
                <Button size="sm" variant="outline" className="h-8 gap-1" onClick={() => { setEditing(editing === t.id ? null : t.id); setDraft(JSON.parse(JSON.stringify(t.availability || {}))); }}>
                  <Clock className="h-3.5 w-3.5" /> Hours
                </Button>
                <Select value={pick[t.id] || ""} onValueChange={(v) => setPick((p) => ({ ...p, [t.id]: v }))}>
                  <SelectTrigger className="h-8 w-52 bg-white/[0.04] border-white/10 text-xs"><SelectValue placeholder="Assign to…" /></SelectTrigger>
                  <SelectContent>
                    {people.map((p) => (
                      <SelectItem key={p.user_id} value={p.user_id} disabled={taken.has(p.user_id)}>
                        {p.full_name}{taken.has(p.user_id) ? " (has one)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button size="sm" className="h-8" disabled={!pick[t.id] || busy === t.id} onClick={() => assign(t)}>
                  {busy === t.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Assign"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
