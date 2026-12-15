import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Download, Phone } from "lucide-react";
import { useFirm } from "@/pages/firm/FirmLayout";
import { PageHeader, card } from "@/pages/firm/firmUi";
import { useActingUser } from "./repContext";
import { useRepWork } from "./repData";

/** Salesman "My Leads" (Dec 15 2026): every lead in my list by status, searchable, with my attempts and next callback. */
const TABS = [
  { k: "all", l: "All" }, { k: "new", l: "New" }, { k: "working", l: "Working" }, { k: "callback", l: "Callback" },
  { k: "booked", l: "Booked" }, { k: "not_interested", l: "Not interested" }, { k: "closed", l: "Dead / DNC" },
];
const COLOR: Record<string, string> = { new: "text-sky-300", working: "text-amber-300", callback: "text-orange-300", booked: "text-emerald-300", not_interested: "text-rose-300", dead: "text-white/40", dnc: "text-white/40" };

export default function RepLeads() {
  const { firm } = useFirm();
  const acting = useActingUser();
  const w = useRepWork(firm.id, acting.id);
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const cities = useMemo(() => [...new Set(w.leads.map((l) => l.city).filter(Boolean))].sort() as string[], [w.leads]);
  const list = w.leads.filter((l) => (tab === "all" || (tab === "closed" ? ["dead", "dnc"].includes(l.status) : l.status === tab))
    && (!city || l.city === city) && (!q || `${l.business_name} ${l.contact_name || ""} ${l.title || ""}`.toLowerCase().includes(q.toLowerCase())));
  const count = (k: string) => (k === "all" ? w.leads.length : k === "closed" ? w.leads.filter((l) => ["dead", "dnc"].includes(l.status)).length : w.leads.filter((l) => l.status === k).length);
  const csv = () => {
    const rows = [["Business", "Contact", "Title", "Phone", "City", "State", "Status", "Attempts", "Last called", "Callback"], ...list.map((l) => [l.business_name, l.contact_name || "", l.title || "", l.phone || "", l.city || "", l.state || "", l.status, String(l.attempts), l.last_called_at || "", l.callback_at || ""])];
    const blob = new Blob([rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "my-leads.csv"; a.click();
  };
  const dt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" }) : "—");
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="My Leads" sub="Every lead in your list. Claim more in Lead Organization or pull new ones in Lead Sourcing.">
        <Link to="/rep/dialer" className="inline-flex items-center gap-2 rounded-lg bg-[hsl(152,62%,42%)] px-3 py-2 text-xs font-semibold text-white"><Phone className="h-3.5 w-3.5" /> Dial my list</Link>
      </PageHeader>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {TABS.map((t) => <button key={t.k} onClick={() => setTab(t.k)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${tab === t.k ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-white/55 hover:text-white"}`}>{t.l} · {count(t.k)}</button>)}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs"><Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/35" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, contact, title" className="w-full rounded-lg border border-white/10 bg-white/5 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-white/30" /></div>
        <select value={city} onChange={(e) => setCity(e.target.value)} className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-white"><option value="" className="bg-[hsl(220,35%,12%)]">All cities</option>{cities.map((c) => <option key={c} value={c} className="bg-[hsl(220,35%,12%)]">{c}</option>)}</select>
        <button onClick={csv} className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/80"><Download className="h-3.5 w-3.5" /> CSV</button>
      </div>
      <div className="space-y-2 md:hidden">
        {!w.loaded ? <p className="text-sm text-white/40">Loading…</p> : !list.length ? <p className={`${card} p-4 text-sm text-white/45`}>No leads here.</p> : list.slice(0, 200).map((l) => (
          <div key={l.id} className={`${card} p-3`}>
            <div className="flex items-start justify-between gap-2">
              <span className="min-w-0"><span className="block truncate text-sm font-semibold text-white">{l.business_name}</span><span className="block truncate text-[11px] text-white/45">{[l.contact_name, l.title].filter(Boolean).join(" · ") || l.source}</span></span>
              <span className={`shrink-0 text-[11px] font-semibold ${COLOR[l.status] || "text-white/60"}`}>{l.status.replace(/_/g, " ")}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/55">
              {l.phone && <span className="tabular-nums text-white/75">{l.phone}</span>}
              <span>{[l.city, l.state].filter(Boolean).join(", ")}</span>
              <span>{l.attempts} tries</span>
              {l.callback_at && <span className={new Date(l.callback_at) <= new Date() ? "text-rose-300" : ""}>Callback {new Date(l.callback_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>}
            </div>
          </div>
        ))}
      </div>
      <div className={`${card} hidden overflow-x-auto md:block`}>
        <table className="w-full min-w-[760px] text-xs">
          <thead><tr className="text-left text-[10px] uppercase tracking-wider text-white/40">{["Business", "Contact", "Phone", "City", "Status", "Attempts", "Last called", "Callback"].map((h) => <th key={h} className="px-4 py-2 font-semibold">{h}</th>)}</tr></thead>
          <tbody>
            {!w.loaded ? <tr><td colSpan={8} className="px-4 py-6 text-center text-white/40">Loading…</td></tr> : list.slice(0, 500).map((l) => (
              <tr key={l.id} className="border-t border-white/[0.06] hover:bg-white/[0.03]">
                <td className="px-4 py-2"><span className="block text-white">{l.business_name}</span><span className="text-[10px] text-white/40">{l.title || l.source}</span></td>
                <td className="px-4 py-2 text-white/70">{l.contact_name || "—"}</td>
                <td className="px-4 py-2 tabular-nums text-white/70">{l.phone || "—"}</td>
                <td className="px-4 py-2 text-white/70">{[l.city, l.state].filter(Boolean).join(", ") || "—"}</td>
                <td className={`px-4 py-2 font-semibold ${COLOR[l.status] || "text-white/60"}`}>{l.status.replace(/_/g, " ")}</td>
                <td className="px-4 py-2 tabular-nums text-white/70">{l.attempts}</td>
                <td className="px-4 py-2 text-white/60">{dt(l.last_called_at)}</td>
                <td className={`px-4 py-2 ${l.callback_at && new Date(l.callback_at) <= new Date() ? "text-rose-300" : "text-white/60"}`}>{l.callback_at ? new Date(l.callback_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—"}</td>
              </tr>
            ))}
            {w.loaded && !list.length && <tr><td colSpan={8} className="px-4 py-6 text-center text-white/40">No leads here.</td></tr>}
          </tbody>
        </table>
        {list.length > 500 && <p className="px-4 py-2 text-[11px] text-white/40">Showing 500 of {list.length}. Narrow it or download the CSV.</p>}
      </div>
    </div>
  );
}
