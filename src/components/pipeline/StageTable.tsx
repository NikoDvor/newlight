import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Loader2, Search, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import CustomerProfilePanel from "@/components/CustomerProfilePanel";

/**
 * One pipeline column as a full-screen sheet (Dec 18 2026, Niko): every lead in that stage in a spreadsheet-style table —
 * search, a filter box under every column, salesman filter, click a header to sort, 100 rows a page, click a row to open
 * the lead. Read live from nl_bdr_leads (same rules as the board: not released, own leads for a salesman).
 */
const db = supabase as any;
const PAGE = 100;
type Col = { key: string; label: string; w?: string; fmt?: (v: any) => string };
const fmtDate = (v: any) => (v ? new Date(v).toLocaleDateString([], { month: "short", day: "numeric", year: "2-digit" }) : "");
const fmtDT = (v: any) => (v ? new Date(v).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
const COLS: Col[] = [
  { key: "business_name", label: "Business", w: "min-w-[200px]" },
  { key: "owner_name", label: "Owner", w: "min-w-[140px]" },
  { key: "phone", label: "Phone", w: "min-w-[120px]" },
  { key: "email", label: "Email", w: "min-w-[180px]" },
  { key: "city", label: "City", w: "min-w-[110px]" },
  { key: "state", label: "State", w: "min-w-[70px]" },
  { key: "niche", label: "Type", w: "min-w-[100px]" },
  { key: "list_name", label: "List", w: "min-w-[120px]" },
  { key: "lead_source", label: "Source", w: "min-w-[110px]" },
  { key: "status", label: "Last outcome", w: "min-w-[120px]" },
  { key: "callback_at", label: "Callback", w: "min-w-[120px]", fmt: fmtDT },
  { key: "created_at", label: "Added", w: "min-w-[90px]", fmt: fmtDate },
  { key: "updated_at", label: "Updated", w: "min-w-[90px]", fmt: fmtDate },
];
const TEXT_KEYS = new Set(["business_name", "owner_name", "phone", "email", "city", "state", "niche", "list_name", "lead_source", "status"]);
const clean = (s: string) => s.trim().replace(/[%_,()]/g, "");

export default function StageTable({ stage, label, color, scope, repUserId, onClose }: {
  stage: string; label: string; color: string; scope: "team" | "mine"; repUserId?: string; onClose: () => void;
}) {
  const [rows, setRows] = useState<any[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [debounced, setDebounced] = useState<{ search: string; filters: Record<string, string> }>({ search: "", filters: {} });
  const [sort, setSort] = useState<{ key: string; asc: boolean }>({ key: "updated_at", asc: false });
  const [rep, setRep] = useState<string>(repUserId || "");
  const [names, setNames] = useState<Record<string, string>>({});
  const [openLead, setOpenLead] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => { const t = setTimeout(() => setDebounced({ search, filters }), 300); return () => clearTimeout(t); }, [search, filters]);
  useEffect(() => { setPage(0); }, [debounced, sort, rep]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !openLead) onClose(); };
    window.addEventListener("keydown", onKey); const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [openLead, onClose]);
  useEffect(() => {
    if (scope !== "team") return;
    db.from("employee_profiles").select("user_id, full_name").limit(500).then(({ data }: any) => {
      const m: Record<string, string> = {}; for (const e of data || []) m[e.user_id] = e.full_name || "—"; setNames(m);
    });
  }, [scope]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      let uid: string | null = rep || null;
      if (scope === "mine") { const { data: { user } } = await supabase.auth.getUser(); uid = user?.id || null; if (!uid) { setLoading(false); return; } }
      let q = db.from("nl_bdr_leads").select("*", { count: "exact" }).is("released_at", null);
      q = stage === "cold" ? q.or("pipeline_stage.is.null,pipeline_stage.eq.cold") : q.eq("pipeline_stage", stage);
      if (uid) q = q.eq("user_id", uid);
      const s = clean(debounced.search);
      if (s) q = q.or(["business_name", "owner_name", "phone", "email", "city", "list_name"].map((k) => `${k}.ilike.%${s}%`).join(","));
      for (const [k, v] of Object.entries(debounced.filters)) { const c = clean(v); if (c && TEXT_KEYS.has(k)) q = q.ilike(k, `%${c}%`); }
      q = q.order(sort.key, { ascending: sort.asc, nullsFirst: false }).range(page * PAGE, page * PAGE + PAGE - 1);
      const { data, count: n } = await q;
      if (cancelled) return;
      setRows(data || []); setCount(n ?? 0); setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [stage, scope, rep, debounced, sort, page, reload]);

  const last = Math.max(0, Math.ceil(count / PAGE) - 1);
  const activeFilters = useMemo(() => Object.values(filters).filter((v) => v.trim()).length + (search.trim() ? 1 : 0) + (rep && scope === "team" ? 1 : 0), [filters, search, rep, scope]);
  const cols = scope === "team" ? [COLS[0], { key: "user_id", label: "Salesman", w: "min-w-[130px]" } as Col, ...COLS.slice(1)] : COLS;

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[hsl(222,47%,6%)] text-foreground">
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-3" style={{ boxShadow: `inset 0 3px 0 ${color}` }}>
        <button onClick={onClose} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-semibold hover:bg-white/5"><ArrowLeft className="h-4 w-4" />Back to board</button>
        <h2 className="text-base font-semibold" style={{ color }}>{label}</h2>
        <span className="text-sm tabular-nums text-muted-foreground">{count.toLocaleString()} lead{count === 1 ? "" : "s"}</span>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        <div className="relative ml-auto w-full max-w-xs">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, owner, phone, email, city, list…"
            className="w-full rounded-lg border border-white/10 bg-white/5 py-1.5 pl-8 pr-3 text-xs placeholder:text-muted-foreground focus:outline-none" />
        </div>
        {scope === "team" && (
          <select value={rep} onChange={(e) => setRep(e.target.value)} className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs">
            <option value="">All salesmen</option>
            {Object.entries(names).sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => <option key={id} value={id}>{n}</option>)}
          </select>
        )}
        {activeFilters > 0 && <button onClick={() => { setSearch(""); setFilters({}); if (scope === "team") setRep(""); }} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" />Clear {activeFilters} filter{activeFilters === 1 ? "" : "s"}</button>}
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-max min-w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-[hsl(222,40%,10%)]">
            <tr>
              <th className="sticky left-0 z-20 w-10 border-b border-r border-white/10 bg-[hsl(222,40%,10%)] px-2 py-2 text-right font-normal text-muted-foreground">#</th>
              {cols.map((c) => (
                <th key={c.key} className={`${c.w || ""} border-b border-r border-white/10 px-2 py-2 text-left font-semibold`}>
                  {c.key === "user_id" ? c.label : (
                    <button onClick={() => setSort((s) => ({ key: c.key, asc: s.key === c.key ? !s.asc : true }))} className="inline-flex items-center gap-1 hover:text-white">
                      {c.label}{sort.key === c.key && (sort.asc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                    </button>
                  )}
                </th>
              ))}
            </tr>
            <tr>
              <th className="sticky left-0 z-20 border-b border-r border-white/10 bg-[hsl(222,40%,10%)]" />
              {cols.map((c) => (
                <th key={c.key} className="border-b border-r border-white/10 px-1 py-1">
                  {TEXT_KEYS.has(c.key) ? (
                    <input value={filters[c.key] || ""} onChange={(e) => setFilters((f) => ({ ...f, [c.key]: e.target.value }))} placeholder="Filter…"
                      className="w-full rounded border border-white/10 bg-black/30 px-1.5 py-1 text-[11px] font-normal placeholder:text-white/30 focus:outline-none" />
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} onClick={() => setOpenLead(r.id)} className="cursor-pointer odd:bg-white/[0.015] hover:bg-white/[0.06]">
                <td className="sticky left-0 border-b border-r border-white/5 bg-[hsl(222,47%,6%)] px-2 py-1.5 text-right tabular-nums text-muted-foreground">{page * PAGE + i + 1}</td>
                {cols.map((c) => {
                  const v = c.key === "user_id" ? names[r.user_id] : r[c.key];
                  return <td key={c.key} className={`max-w-[260px] truncate border-b border-r border-white/5 px-2 py-1.5 ${c.key === "business_name" ? "font-medium text-white" : "text-white/75"}`}>{c.fmt ? c.fmt(v) : (v ?? "")}</td>;
                })}
              </tr>
            ))}
            {!rows.length && !loading && <tr><td colSpan={cols.length + 1} className="px-4 py-10 text-center text-muted-foreground">No leads match.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-white/10 px-4 py-2 text-xs text-muted-foreground">
        <span className="tabular-nums">{count ? `${(page * PAGE + 1).toLocaleString()}–${Math.min(count, (page + 1) * PAGE).toLocaleString()} of ${count.toLocaleString()}` : "0 leads"}</span>
        <div className="flex items-center gap-1">
          <button disabled={page === 0} onClick={() => setPage(0)} className="rounded px-2 py-1 hover:bg-white/10 disabled:opacity-30">« First</button>
          <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="rounded px-2 py-1 hover:bg-white/10 disabled:opacity-30">‹ Prev</button>
          <span className="px-1 tabular-nums">Page {page + 1} of {last + 1}</span>
          <button disabled={page >= last} onClick={() => setPage((p) => p + 1)} className="rounded px-2 py-1 hover:bg-white/10 disabled:opacity-30">Next ›</button>
          <button disabled={page >= last} onClick={() => setPage(last)} className="rounded px-2 py-1 hover:bg-white/10 disabled:opacity-30">Last »</button>
        </div>
      </div>

      <CustomerProfilePanel open={!!openLead} onOpenChange={(o) => { if (!o) { setOpenLead(null); setReload((n) => n + 1); } }} leadId={openLead} />
    </div>
  );
}
