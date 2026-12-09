import { useEffect, useState } from "react";
import { CalendarPlus, Loader2 } from "lucide-react";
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

function hoursSummary(a: Template["availability"]): string {
  if (!a) return "No hours set";
  const on = DAYS.filter((d) => a[d]?.enabled);
  if (!on.length) return "No hours set";
  return on.map((d) => `${DAY_LABEL[d]} ${a[d]?.start}–${a[d]?.end}`).join(" · ");
}

/** Unassigned calendar templates (one per position type). "Assign to" gives a person their own copy. */
export function CalendarTemplates({ onAssigned }: { onAssigned?: () => void }) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [owned, setOwned] = useState<Record<string, Set<string>>>({}); // calendar_type -> user ids that already have one
  const [pick, setPick] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
              </div>
              <div className="flex items-center gap-2">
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
