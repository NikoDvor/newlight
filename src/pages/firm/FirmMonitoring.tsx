import { useCallback, useEffect, useState } from "react";
import { BellRing, Cake, CalendarClock, PhoneOff, RefreshCw, Landmark, HeartPulse, Plus, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useFirm } from "./FirmLayout";
import { useFirmData, PageHeader, card, db, inputCls, NotReady, Stat } from "./firmUi";
import { monitorAlerts } from "@/lib/firmWorkspace";

const ICON: Record<string, any> = { review_due: CalendarClock, no_contact: PhoneOff, birthday: Cake, rmd_age: Landmark, medicare: HeartPulse, renewal: RefreshCw };
interface Item { id: string; household_id: string | null; title: string; due_at: string | null; status: string; note: string | null }

export default function FirmMonitoring() {
  const { firm, words } = useFirm();
  const { user } = useWorkspace();
  const d = useFirmData(firm.id);
  const [items, setItems] = useState<Item[]>([]);
  const [n, setN] = useState({ title: "", household_id: "", due_at: "" });
  const loadItems = useCallback(async () => {
    const { data } = await db.from("firm_monitor_items").select("*").eq("client_id", firm.id).eq("status", "open").order("due_at");
    setItems(data || []);
  }, [firm.id]);
  useEffect(() => { loadItems(); }, [loadItems]);

  if (d.missing) return <><PageHeader title="Monitoring" /><NotReady /></>;
  const alerts = monitorAlerts(d.households, d.members, d.holdings);
  const name = (id: string | null) => d.households.find((h) => h.id === id)?.name || "Firm";

  const log = async (householdId: string, kind: string) => {
    const now = new Date().toISOString();
    const patch = kind === "review_due" ? { last_review_at: now, last_contact_at: now } : { last_contact_at: now };
    const { error } = await db.from("firm_households").update(patch).eq("id", householdId);
    if (error) return toast.error(error.message);
    toast.success(kind === "review_due" ? "Review logged" : "Contact logged"); d.reload();
  };
  const add = async () => {
    if (!n.title.trim()) return;
    const { error } = await db.from("firm_monitor_items").insert({ client_id: firm.id, kind: "custom", title: n.title.trim(), household_id: n.household_id || null, due_at: n.due_at || null });
    if (error) return toast.error(error.message);
    setN({ title: "", household_id: "", due_at: "" }); loadItems();
  };
  const done = async (id: string) => {
    const { error } = await db.from("firm_monitor_items").update({ status: "done", done_at: new Date().toISOString(), done_by: user?.id }).eq("id", id);
    if (error) toast.error(error.message); else loadItems();
  };
  const count = (k: string) => alerts.filter((a) => a.kind === k).length;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Monitoring" sub={`Every ${words.client.toLowerCase()} who needs a touch: reviews, quiet clients, birthdays, milestones and renewals.`} />
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-6">
        <Stat label="Reviews due" value={count("review_due")} />
        <Stat label="Quiet 90+ days" value={count("no_contact")} />
        <Stat label="Milestones" value={count("birthday") + count("rmd_age") + count("medicare")} />
        <Stat label="Renewals" value={count("renewal")} />
      </div>
      <div className={`${card} divide-y divide-white/5`}>
        {alerts.length === 0 && items.length === 0 && <p className="p-5 text-sm text-white/45">Nothing needs attention right now.</p>}
        {alerts.map((a) => {
          const Icon = ICON[a.kind] || BellRing;
          return (
            <div key={a.key} className="flex items-center gap-3 px-4 py-3">
              <Icon className={`h-4 w-4 shrink-0 ${a.tone === "red" ? "text-red-300" : a.tone === "amber" ? "text-amber-300" : "text-sky-300"}`} />
              <div className="min-w-0 flex-1"><p className="text-sm text-white">{a.title}</p><p className="text-[11px] text-white/45">{a.household} · {a.due}</p></div>
              {(a.kind === "review_due" || a.kind === "no_contact") && (
                <Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white h-7 text-xs" onClick={() => log(a.household_id, a.kind)}>
                  {a.kind === "review_due" ? "Log review" : "Log contact"}
                </Button>
              )}
            </div>
          );
        })}
        {items.map((it) => (
          <div key={it.id} className="flex items-center gap-3 px-4 py-3">
            <BellRing className="h-4 w-4 shrink-0 text-white/50" />
            <div className="min-w-0 flex-1"><p className="text-sm text-white">{it.title}</p><p className="text-[11px] text-white/45">{name(it.household_id)}{it.due_at ? ` · ${it.due_at}` : ""}</p></div>
            <button onClick={() => done(it.id)} className="text-white/40 hover:text-emerald-300" title="Done"><Check className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
      <div className={`${card} p-4 mt-4`}>
        <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-3">Add a reminder</p>
        <div className="grid gap-2 sm:grid-cols-4">
          <Input className={`${inputCls} sm:col-span-2`} placeholder="e.g. Check beneficiary designations" value={n.title} onChange={(e) => setN({ ...n, title: e.target.value })} />
          <select value={n.household_id} onChange={(e) => setN({ ...n, household_id: e.target.value })} className="rounded-md border border-white/10 bg-white/[0.06] px-3 text-sm text-white">
            <option value="" className="bg-[hsl(220,35%,12%)]">Whole firm</option>
            {d.households.map((h) => <option key={h.id} value={h.id} className="bg-[hsl(220,35%,12%)]">{h.name}</option>)}
          </select>
          <Input className={inputCls} type="date" value={n.due_at} onChange={(e) => setN({ ...n, due_at: e.target.value })} />
        </div>
        <Button size="sm" onClick={add} disabled={!n.title.trim()} className="mt-3 bg-[hsl(211,96%,55%)]"><Plus className="h-3.5 w-3.5 mr-1" /> Add</Button>
      </div>
    </div>
  );
}
