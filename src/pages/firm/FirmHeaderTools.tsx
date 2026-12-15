import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Search, AlertTriangle, ShieldCheck, CalendarClock, BellRing, User } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { db } from "./firmUi";
import { firmNav } from "./FirmSidebar";
import type { Firm } from "./FirmLayout";
import type { firmWords } from "@/lib/firmWorkspace";

/**
 * Firm header tools (Dec 15 2026), like NewLight's AdminBell + GlobalModuleSearch:
 * a bell with what needs attention (overdue meeting outcomes, compliance items waiting, reviews and tasks past due)
 * and a ⌘K search over the firm's pages and its clients.
 */
interface Alert { k: string; icon: any; color: string; title: string; body: string; to: string }

export function FirmBell({ firm, steps }: { firm: Firm; steps: number[] }) {
  const navigate = useNavigate();
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [open, setOpen] = useState(false);
  const has3 = steps.includes(3);
  useEffect(() => {
    let live = true;
    const load = async () => {
      const now = new Date().toISOString(); const today = now.slice(0, 10);
      const [m, a, t] = await Promise.all([
        has3 ? db.from("firm_meetings").select("id", { count: "exact", head: true }).eq("client_id", firm.id).is("outcome", null).lt("starts_at", now) : Promise.resolve({ count: 0 }),
        db.from("firm_marketing_approvals").select("id", { count: "exact", head: true }).eq("client_id", firm.id).in("status", ["in_review", "changes_requested"]),
        db.from("firm_monitor_items").select("id", { count: "exact", head: true }).eq("client_id", firm.id).eq("status", "open").lt("due_at", today),
      ]);
      if (!live) return;
      const out: Alert[] = [];
      if (m.count) out.push({ k: "m", icon: CalendarClock, color: "hsl(0,85%,66%)", title: `${m.count} meeting outcome${m.count > 1 ? "s" : ""} overdue`, body: "Log them so the pipeline and statistics stay right.", to: "/firm/meetings" });
      if (a.count) out.push({ k: "a", icon: ShieldCheck, color: "hsl(38,95%,58%)", title: `${a.count} item${a.count > 1 ? "s" : ""} waiting on compliance`, body: "Posts, ads or pages in review or sent back for changes.", to: "/firm/compliance" });
      if (t.count) out.push({ k: "t", icon: BellRing, color: "hsl(197,92%,68%)", title: `${t.count} task${t.count > 1 ? "s" : ""} past due`, body: "Reviews, follow-ups and client touches.", to: "/firm/monitoring" });
      setAlerts(out);
    };
    load(); const i = setInterval(() => { if (!document.hidden) load(); }, 300_000);
    return () => { live = false; clearInterval(i); };
  }, [firm.id, has3]);
  const n = alerts?.length || 0;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Alerts" className="relative grid h-9 w-9 place-items-center rounded-lg text-white/60 hover:bg-white/[0.06] hover:text-white">
          <Bell className="h-4 w-4" />
          {n > 0 && <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-[hsl(0,85%,60%)] px-1 text-[9px] font-bold text-white">{n}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 border-white/10 bg-[hsl(220,35%,10%)] p-2 text-white">
        <p className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/45">Needs attention</p>
        {alerts === null ? <p className="px-2 py-3 text-sm text-white/40">Loading…</p> : !n ? (
          <p className="flex items-center gap-2 px-2 py-3 text-sm text-white/55"><AlertTriangle className="h-4 w-4 text-emerald-300" /> All caught up.</p>
        ) : alerts.map((x) => (
          <button key={x.k} onClick={() => { setOpen(false); navigate(x.to); }} className="flex w-full items-start gap-3 rounded-lg px-2 py-2 text-left hover:bg-white/[0.06]">
            <x.icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: x.color }} />
            <span><span className="block text-sm font-semibold">{x.title}</span><span className="block text-[11px] text-white/50">{x.body}</span></span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function FirmSearch({ firm, steps, words }: { firm: Firm; steps: number[]; words: ReturnType<typeof firmWords> }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<{ id: string; name: string; status: string; city: string | null }[]>([]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!open || !steps.includes(3)) return;
    db.from("firm_households").select("id, name, status, city").eq("client_id", firm.id).order("name").limit(2000).then(({ data }: any) => setPeople(data || []));
  }, [open, firm.id, steps]);
  const pages = useMemo(() => firmNav(firm, steps, words).flatMap((g) => g.items.map((i) => ({ ...i, group: g.label }))), [firm, steps, words]);
  const go = (to: string) => { setOpen(false); setQ(""); navigate(to); };
  // Plain substring match (cmdk's fuzzy match let "harp" hit "…Family · prospect").
  const has = (t: string) => !q.trim() || t.toLowerCase().includes(q.trim().toLowerCase());
  const pageHits = pages.filter((p) => has(`${p.title} ${p.group}`));
  const peopleHits = people.filter((h) => has(`${h.name} ${h.city || ""}`)).slice(0, 50);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="hidden md:flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white/50 hover:text-white">
        <Search className="h-3.5 w-3.5" /> Search <kbd className="rounded border border-white/15 px-1 text-[10px]">⌘K</kbd>
      </button>
      <button type="button" onClick={() => setOpen(true)} aria-label="Search" className="md:hidden grid h-9 w-9 place-items-center rounded-lg text-white/60 hover:text-white"><Search className="h-4 w-4" /></button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="overflow-hidden p-0 shadow-lg">
        <Command shouldFilter={false} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]]:px-2 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-2.5">
        <CommandInput value={q} onValueChange={setQ} placeholder={`Search pages${steps.includes(3) ? ` and ${words.clients.toLowerCase()}` : ""}…`} />
        <CommandList>
          <CommandEmpty>Nothing found.</CommandEmpty>
          {!!pageHits.length && <CommandGroup heading="Pages">
            {pageHits.map((p) => (
              <CommandItem key={p.url + p.title} value={p.url + p.title} onSelect={() => go(p.url)}>
                <p.icon className="mr-2 h-4 w-4 opacity-70" /><span>{p.title}</span><span className="ml-auto text-[10px] opacity-50">{p.group}</span>
              </CommandItem>
            ))}
          </CommandGroup>}
          {!!peopleHits.length && (
            <CommandGroup heading={words.clients}>
              {peopleHits.map((h) => (
                <CommandItem key={h.id} value={h.id} onSelect={() => go(`/firm/clients?open=${h.id}`)}>
                  <User className="mr-2 h-4 w-4 opacity-70" /><span>{h.name}</span><span className="ml-auto text-[10px] opacity-50">{h.status === "client" ? words.client : h.status}{h.city ? ` · ${h.city}` : ""}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
        </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
