import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useFirm } from "./FirmLayout";
import { useActingUser } from "@/pages/rep/repContext";
import { PageHeader, db, NotReady } from "./firmUi";

/** Firm Calendars (Dec 15 2026), like NewLight's Calendars: every meeting on a week view, by salesman. */
const HUES = [211, 152, 38, 280, 12, 180, 330, 95];
const startOfWeek = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const OUT: Record<string, string> = { attended: "Held", no_show: "No-show", rescheduled: "Moved", cancelled: "Cancelled" };

export default function FirmCalendar() {
  const { firm } = useFirm();
  const acting = useActingUser();
  const [week, setWeek] = useState(() => startOfWeek(new Date()));
  const [rows, setRows] = useState<any[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const [hh, setHh] = useState<Record<string, string>>({});
  const [rep, setRep] = useState("");
  const end = useMemo(() => { const e = new Date(week); e.setDate(e.getDate() + 7); return e; }, [week]);

  useEffect(() => {
    (async () => {
      const [m, lr] = await Promise.all([
        (acting.rep ? db.from("firm_meetings").select("id, rep_id, household_id, lead_id, kind, starts_at, outcome").eq("client_id", firm.id).eq("rep_id", acting.id) : db.from("firm_meetings").select("id, rep_id, household_id, lead_id, kind, starts_at, outcome").eq("client_id", firm.id)).gte("starts_at", week.toISOString()).lt("starts_at", end.toISOString()).order("starts_at"),
        db.from("firm_lead_rules").select("rep_user_id, rep_name").eq("client_id", firm.id),
      ]);
      if (m.error && /does not exist|schema cache/i.test(m.error.message || "")) { setMissing(true); return; }
      setRows(m.data || []);
      setNames(Object.fromEntries((lr.data || []).filter((r: any) => r.rep_user_id).map((r: any) => [r.rep_user_id, r.rep_name])));
      const ids = [...new Set((m.data || []).map((x: any) => x.household_id).filter(Boolean))];
      if (ids.length) { const { data } = await db.from("firm_households").select("id, name").in("id", ids); setHh(Object.fromEntries((data || []).map((x: any) => [x.id, x.name]))); }
    })();
  }, [firm.id, week, end, acting.id, acting.rep]);

  if (missing) return <><PageHeader title="Calendars" /><NotReady /></>;
  const repIds = [...new Set([...(rows || []).map((r) => r.rep_id || ""), ...Object.keys(names)])];
  const hue = (id: string) => HUES[Math.max(0, repIds.indexOf(id)) % HUES.length];
  const list = (rows || []).filter((r) => !rep || r.rep_id === rep);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(week); d.setDate(d.getDate() + i); return d; });
  const today = new Date().toDateString();
  const step = (n: number) => setWeek((w) => { const x = new Date(w); x.setDate(x.getDate() + 7 * n); return x; });

  return (
    <div className="space-y-5">
      <PageHeader title={acting.rep ? "My Calendar" : "Calendars"} sub={acting.rep ? "Your meetings this week. Log outcomes in My Meetings." : "Every meeting your team has this week, by salesman. Log outcomes in the Meeting Vault."}>
        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] p-0.5">
          <button onClick={() => step(-1)} className="rounded-md p-1.5 text-white/60 hover:text-white" aria-label="Previous week"><ChevronLeft className="h-4 w-4" /></button>
          <button onClick={() => setWeek(startOfWeek(new Date()))} className="rounded-md px-2.5 py-1 text-xs font-semibold text-white/80 hover:text-white">This week</button>
          <button onClick={() => step(1)} className="rounded-md p-1.5 text-white/60 hover:text-white" aria-label="Next week"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-2 text-sm font-semibold text-white">{week.toLocaleDateString([], { month: "short", day: "numeric" })} – {days[6].toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}</p>
        <button onClick={() => setRep("")} className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${!rep ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-white/55"}`}>Everyone · {(rows || []).length}</button>
        {repIds.filter(Boolean).map((id) => (
          <button key={id} onClick={() => setRep(rep === id ? "" : id)} className="flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold text-white/80"
            style={{ borderColor: rep === id ? `hsl(${hue(id)},85%,62%)` : "hsla(0,0%,100%,.1)", background: rep === id ? `hsla(${hue(id)},85%,62%,.15)` : undefined }}>
            <span className="h-2 w-2 rounded-full" style={{ background: `hsl(${hue(id)},85%,62%)` }} />{names[id] || "Salesman"} · {(rows || []).filter((r) => r.rep_id === id).length}
          </button>
        ))}
      </div>

      <div className="grid gap-2 md:grid-cols-7">
        {days.map((d) => {
          const items = list.filter((r) => new Date(r.starts_at).toDateString() === d.toDateString());
          const isToday = d.toDateString() === today;
          return (
            <div key={d.toISOString()} className="min-h-[64px] rounded-2xl border md:min-h-[180px] bg-[hsla(222,44%,7%,.88)] p-2 backdrop-blur-xl" style={{ borderColor: isToday ? "hsla(197,92%,68%,.5)" : "hsla(0,0%,100%,.1)" }}>
              <p className={`mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider ${isToday ? "text-[hsl(197,92%,68%)]" : "text-white/50"}`}>{d.toLocaleDateString([], { weekday: "short" })} <span className="text-white/80">{d.getDate()}</span></p>
              <div className="space-y-1.5">
                {rows === null ? <p className="px-1 text-[11px] text-white/30">…</p> : items.map((r) => {
                  const h = hue(r.rep_id || "");
                  const late = !r.outcome && new Date(r.starts_at) < new Date();
                  return (
                    <Link key={r.id} to={acting.rep ? "/rep/meetings" : "/firm/meetings"} className="block rounded-lg border-l-[3px] px-2 py-1.5 hover:bg-white/[0.06]" style={{ borderColor: `hsl(${h},85%,62%)`, background: `hsla(${h},85%,62%,.08)` }}>
                      <p className="text-[10px] font-bold tabular-nums text-white/70">{new Date(r.starts_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p>
                      <p className="truncate text-xs font-semibold text-white">{hh[r.household_id] || "Prospect"}</p>
                      <p className="truncate text-[10px] text-white/50">{r.kind}</p>
                      {(r.outcome || late) && <p className={`text-[10px] font-semibold ${late ? "text-rose-300" : "text-white/55"}`}>{late ? "Log outcome" : OUT[r.outcome]}</p>}
                    </Link>
                  );
                })}
                {rows !== null && !items.length && <p className="px-1 text-[11px] text-white/25">—</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
