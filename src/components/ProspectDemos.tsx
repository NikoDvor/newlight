// Prospect demo accounts (Dec 17 2026). Discovery Meeting (1) builds each booked prospect an Enterprise demo firm account filled with
// sample clients. Salesmen open their own prospects' demos from Showcase (view-only) to show on the call; admins see
// every one under Firm Workspaces → Prospect demos, where they're sorted by where the deal stands and the ones nobody
// needs can be deleted. Activation Meeting (4) turns a paid prospect's demo into their real account.
// Sorting rules: src/lib/prospectDemos.ts. Data: prospect_demo_list(), leads_needing_demo(), admin_delete_prospect_demos().
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, ChevronDown, Hammer, MonitorPlay, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { FIRM_TYPES } from "@/lib/subAccountPlan";
import { countByStatus, deletable, demoStatus, DEMO_STATUS, organizeDemos, type DemoFilter, type DemoRow, type DemoSort, type DemoStatus } from "@/lib/prospectDemos";

const db = supabase as any;
const typeLabel = (t: string | null) => FIRM_TYPES.find((x) => x.k === t)?.l || "Firm";
const TONE: Record<string, string> = {
  green: "border-emerald-400/40 text-emerald-200", blue: "border-sky-400/40 text-sky-200", white: "border-white/20 text-white/60",
  amber: "border-amber-400/40 text-amber-200", red: "border-red-400/40 text-red-200",
};
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : null);
const FILTERS: DemoFilter[] = ["all", "ready", "upcoming", "met", "quiet", "cleanup"];
const PAGE = 12;

interface NeedsDemo { lead_id: string; business_name: string; rep_id: string | null; rep_name: string | null; next_meeting: string }

export function openFirm(navigate: (to: string) => void, id: string) {
  try { sessionStorage.setItem("nl-firm-last", id); } catch { /* storage off */ }
  navigate("/firm");
}

async function buildDemo(leadId: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke("prospect-demo", { body: { lead_id: leadId } });
  if (error || !data?.client_id) throw new Error((data as any)?.error || error?.message || "Couldn't build the demo");
  return data.client_id as string;
}

/** mode "rep": a salesman's own prospects (the database shows him only those). mode "admin": all, organized, with delete. */
export default function ProspectDemos({ mode }: { mode: "rep" | "admin" }) {
  const navigate = useNavigate();
  const admin = mode === "admin";
  const [rows, setRows] = useState<DemoRow[] | null>(null);
  const [needs, setNeeds] = useState<NeedsDemo[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<DemoFilter>("all");
  const [rep, setRep] = useState<string>("all");
  const [sort, setSort] = useState<DemoSort>(mode === "rep" ? "meeting" : "newest");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState(true);

  const load = useCallback(async () => {
    const [{ data, error }, { data: nd }] = await Promise.all([db.rpc("prospect_demo_list"), db.rpc("leads_needing_demo")]);
    if (error) { setErr(error.message); return; }
    setRows((data || []) as DemoRow[]);
    setNeeds((nd || []) as NeedsDemo[]);
    setPicked(new Set());
  }, []);
  useEffect(() => { load(); }, [load]);

  const counts = useMemo(() => countByStatus(rows || []), [rows]);
  const reps = useMemo(() => {
    const m = new Map<string, string>();
    for (const d of rows || []) m.set(d.rep_id || "none", d.rep_name || "No salesman");
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);
  const shown = useMemo(() => organizeDemos(rows || [], { q, filter, rep, sort }), [rows, q, filter, rep, sort]);
  const visible = showAll ? shown : shown.slice(0, PAGE);
  const cleanup = (rows || []).filter((d) => demoStatus(d) === "cleanup");

  const remove = async (ids: string[], what: string) => {
    const list = (rows || []).filter((d) => ids.includes(d.client_id) && deletable(d));
    if (!list.length) return;
    const names = list.slice(0, 6).map((d) => `• ${d.business_name}`).join("\n") + (list.length > 6 ? `\n…and ${list.length - 6} more` : "");
    if (!window.confirm(`Permanently delete ${what}?\n\n${names}\n\nThe demo accounts and their sample data are deleted for good. The leads, meetings and history stay. This can't be undone.`)) return;
    setBusy("delete");
    try {
      const { data, error } = await db.rpc("admin_delete_prospect_demos", { p_client_ids: list.map((d) => d.client_id) });
      if (error) throw error;
      const paths: string[] = (data?.paths || []).filter(Boolean);
      for (let i = 0; i < paths.length; i += 100) await supabase.storage.from("firm-vault").remove(paths.slice(i, i + 100));
      toast.success(`Deleted ${data?.deleted ?? 0} demo account${data?.deleted === 1 ? "" : "s"}`);
      await load();
    } catch (e: any) { toast.error("Couldn't delete", { description: e?.message }); }
    finally { setBusy(null); }
  };

  const build = async (n: NeedsDemo, thenOpen: boolean) => {
    setBusy(n.lead_id);
    try {
      const id = await buildDemo(n.lead_id);
      toast.success(`Demo built for ${n.business_name}`);
      if (thenOpen) openFirm(navigate, id); else await load();
    } catch (e: any) { toast.error(e?.message || "Couldn't build the demo"); }
    finally { setBusy(null); }
  };

  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const title = admin ? "Prospect demos (not activated)" : "My prospects' demo accounts";
  const sub = admin
    ? "Built at Discovery Meeting (1) for every booked prospect. Paid ones are ready for Activation Meeting (4). Delete the ones nobody needs to keep this tidy."
    : "Built when you book Discovery Meeting (1): their own firm account with sample clients. Open it on the call to show them their system. View-only.";

  return (
    <section className="rounded-2xl border border-white/[0.12] bg-[hsla(222,44%,6%,.62)] p-4 [text-shadow:none]">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 text-left">
        <MonitorPlay className="h-4 w-4 text-[hsl(197,92%,68%)]" />
        <span className="text-sm font-bold text-white">{title}</span>
        {rows && <span className="text-xs text-white/40">· {rows.length}{counts.ready ? ` · ${counts.ready} ready for Activation Meeting (4)` : ""}{admin && counts.cleanup ? ` · ${counts.cleanup} to clean up` : ""}</span>}
        <ChevronDown className={`ml-auto h-4 w-4 text-white/40 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <>
        <p className="mt-1 text-xs text-white/50">{sub}</p>
        {err && <p className="mt-3 text-xs text-red-300">{err}</p>}
        {!rows && !err && <p className="mt-3 text-xs text-white/40">Loading…</p>}

        {/* Booked before demos existed */}
        {needs.length > 0 && (
          <div className="mt-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] p-3">
            <p className="text-xs font-semibold text-amber-100">{needs.length} booked meeting{needs.length === 1 ? "" : "s"} with no demo yet</p>
            <p className="text-[11px] text-white/50">Booked before demos were built automatically. Build one before the call.</p>
            <div className="mt-2 divide-y divide-white/[0.06]">
              {needs.slice(0, showAll ? undefined : 5).map((n) => (
                <div key={n.lead_id} className="flex flex-wrap items-center gap-2 py-1.5">
                  <span className="min-w-[160px] flex-1 truncate text-xs text-white/85">{n.business_name}<span className="text-white/40"> · meeting {when(n.next_meeting)}{admin && n.rep_name ? ` · ${n.rep_name}` : ""}</span></span>
                  <button disabled={!!busy} onClick={() => build(n, mode === "rep")} className="inline-flex items-center gap-1 rounded-lg border border-amber-300/40 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-300/10 disabled:opacity-50">
                    <Hammer className="h-3 w-3" />{busy === n.lead_id ? "Building… (about 10s)" : mode === "rep" ? "Build & open demo" : "Build demo"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {rows && rows.length > 0 && (
          <div className="mt-3 space-y-2">
            {/* organize */}
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.filter((f) => f === "all" || counts[f] > 0).map((f) => (
                <button key={f} onClick={() => { setFilter(f); setShowAll(false); }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${filter === f ? "border-[hsl(211,96%,60%)]/60 bg-[hsl(211,96%,60%)]/10 text-white" : "border-white/10 text-white/55 hover:text-white"}`}>
                  {f === "all" ? "All" : DEMO_STATUS[f].label} · {counts[f]}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={admin ? "Search firm or salesman" : "Search"} className="min-w-[160px] flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-white placeholder:text-white/30 outline-none" />
              {admin && reps.length > 1 && (
                <select value={rep} onChange={(e) => setRep(e.target.value)} className="rounded-lg border border-white/10 bg-[hsl(218,35%,12%)] px-2 py-1.5 text-xs text-white">
                  <option value="all">All salesmen</option>
                  {reps.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
                </select>
              )}
              <select value={sort} onChange={(e) => setSort(e.target.value as DemoSort)} className="rounded-lg border border-white/10 bg-[hsl(218,35%,12%)] px-2 py-1.5 text-xs text-white">
                <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
                <option value="meeting">Next meeting</option><option value="name">Firm name</option>
              </select>
            </div>
            {admin && (cleanup.length > 0 || picked.size > 0) && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {picked.size > 0 && <button disabled={!!busy} onClick={() => remove([...picked], `${picked.size} selected demo${picked.size === 1 ? "" : "s"}`)} className="inline-flex items-center gap-1 rounded-lg bg-red-600/80 px-2.5 py-1.5 font-semibold text-white hover:bg-red-600 disabled:opacity-50"><Trash2 className="h-3 w-3" />Delete selected ({picked.size})</button>}
                {picked.size > 0 && <button onClick={() => setPicked(new Set())} className="text-white/50 hover:text-white">Clear selection</button>}
                {cleanup.length > 0 && <button disabled={!!busy} onClick={() => remove(cleanup.map((d) => d.client_id), `all ${cleanup.length} demos whose lead was lost or released`)} className="inline-flex items-center gap-1 rounded-lg border border-red-400/40 px-2.5 py-1.5 font-semibold text-red-200 hover:bg-red-500/10 disabled:opacity-50"><Trash2 className="h-3 w-3" />Clean up lost leads ({cleanup.length})</button>}
              </div>
            )}

            {/* list */}
            {!shown.length && <p className="text-xs text-white/45">No demos match.</p>}
            <div className="divide-y divide-white/[0.06]">
              {visible.map((d) => {
                const st: DemoStatus = demoStatus(d);
                const meta = DEMO_STATUS[st];
                return (
                  <div key={d.client_id} className="flex flex-wrap items-center gap-2 py-2">
                    {admin && <input type="checkbox" disabled={!deletable(d)} checked={picked.has(d.client_id)} onChange={() => toggle(d.client_id)} title={deletable(d) ? "Select" : "Paid: run Activation Meeting (4) instead"} className="h-3.5 w-3.5 accent-red-500" />}
                    <div className="min-w-[180px] flex-1">
                      <p className="truncate text-sm font-semibold text-white">{d.business_name}</p>
                      <p className="truncate text-[11px] text-white/45">
                        {[typeLabel(d.firm_type), admin && (d.rep_name || "No salesman"),
                          d.next_meeting ? `next meeting ${when(d.next_meeting)}` : d.last_meeting ? `last met ${when(d.last_meeting)}` : null,
                          `built ${when(d.created_at)}`].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <span title={meta.note} className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${TONE[meta.tone]}`}>{meta.label}</span>
                    <button onClick={() => openFirm(navigate, d.client_id)} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-white/85 hover:bg-white/5">Open<ArrowUpRight className="h-3 w-3" /></button>
                    {admin && st === "ready" && <button onClick={() => navigate(`/admin/firm-activation/${d.client_id}`)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"><Sparkles className="h-3 w-3" />Activation Meeting (4)</button>}
                    {admin && deletable(d) && <button disabled={!!busy} onClick={() => remove([d.client_id], `the demo for ${d.business_name}`)} title="Delete this demo" className="rounded-lg p-1.5 text-white/35 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /></button>}
                  </div>
                );
              })}
            </div>
            {shown.length > PAGE && <button onClick={() => setShowAll(!showAll)} className="text-xs text-white/55 underline hover:text-white">{showAll ? "Show fewer" : `Show all ${shown.length}`}</button>}
          </div>
        )}
        {rows && !rows.length && !needs.length && <p className="mt-3 text-xs text-white/45">{admin ? "None yet." : "None yet. Book a prospect with Discovery Meeting (1) and their demo shows up here."}</p>}
      </>}
    </section>
  );
}
