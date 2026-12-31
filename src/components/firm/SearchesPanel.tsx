import { useCallback, useEffect, useState } from "react";
import { Briefcase, Flame, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { TALENT_POOL, DESIGNATION_HINT, FIRM_TYPE_HINT, LICENSE_HINT, STATUS_LABEL, draftFromRow, emptySearch, searchProblems, searchRow, type SearchDraft, type SearchStatus } from "@/lib/searches";
import { searchQuotas } from "@/lib/leadPlan";

/**
 * Job searches (Dec 23 2026, Mike meeting): one per client job, with what the client wants. Open searches get
 * candidates on the weekly run day (urgent ones daily), split by weight; opening, filling or closing one puts a
 * LinkedIn post to-do on Jordan's list. Recruiter accounts, on Get Leads.
 */
// defined outside the panel so typing doesn't remount the inputs
function F({ l, children }: { l: string; children: React.ReactNode }) {
  return <label className="block text-[11px] text-white/55">{l}<div className="mt-0.5">{children}</div></label>;
}
interface Row { id: string; hiring_firm: string; title: string; location: string | null; status: SearchStatus; weight: number; urgent_until: string | null; confidential: boolean; comp_min: number | null; comp_max: number | null; requirements: any; remote: boolean; can_name_client: boolean }

export function SearchesPanel({ clientId, canManage }: { clientId: string; canManage: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [perRun, setPerRun] = useState(50);
  // Dec 31 2026 (Niko): candidate leads on/off and how often searches run (firm_set_candidate_plan).
  const [plan, setPlan] = useState<{ on: boolean; cadence: "daily" | "weekly" }>({ on: true, cadence: "weekly" });
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [edit, setEdit] = useState<{ id: string | null; d: SearchDraft } | null>(null);
  const [busy, setBusy] = useState(false);
  const db = supabase as any;
  const load = useCallback(async () => {
    const [s, set, leads] = await Promise.all([
      db.from("firm_searches").select("*").eq("client_id", clientId).order("opened_at", { ascending: false }),
      db.from("firm_recruiter_settings").select("candidate_share, candidates_on, candidate_cadence").eq("client_id", clientId).maybeSingle(),
      db.from("firm_nl_bdr_leads").select("search_id").eq("client_id", clientId).not("search_id", "is", null).limit(5000),
    ]);
    setRows(s.data || []);
    setPerRun(set.data?.candidate_share ?? 50);
    setPlan({ on: set.data?.candidates_on !== false, cadence: set.data?.candidate_cadence === "daily" ? "daily" : "weekly" });
    const c: Record<string, number> = {};
    for (const l of leads.data || []) c[l.search_id] = (c[l.search_id] || 0) + 1;
    setCounts(c);
  }, [clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  const quotas = searchQuotas(rows, perRun);
  const save = async () => {
    if (!edit) return;
    const p = searchProblems(edit.d);
    if (p.length) { toast.error(p[0]); return; }
    setBusy(true);
    const row = searchRow(clientId, edit.d);
    const { error } = edit.id ? await db.from("firm_searches").update(row).eq("id", edit.id) : await db.from("firm_searches").insert(row);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(edit.id ? "Search saved" : plan.on ? "Search opened. Candidates come on the next run." : "Search saved. Turn candidate leads on to start getting advisors.");
    setEdit(null); load();
  };
  const setStatus = async (r: Row, status: SearchStatus) => {
    const { error } = await db.from("firm_searches").update({ status }).eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    toast.success(status === "filled" ? "Marked filled. A LinkedIn post to-do went to Jordan." : `Search ${STATUS_LABEL[status].toLowerCase()}`);
    load();
  };
  const urgent = async (r: Row) => {
    const d = new Date(); d.setDate(d.getDate() + 7);
    const until = r.urgent_until && r.urgent_until >= new Date().toISOString().slice(0, 10) ? null : d.toISOString().slice(0, 10);
    const { error } = await db.from("firm_searches").update({ urgent_until: until }).eq("id", r.id);
    if (error) toast.error(error.message); else { toast.success(until ? "Urgent: candidates every night for 7 days" : "Back to the weekly run"); load(); }
  };
  const savePlan = async (next: { on: boolean; cadence: "daily" | "weekly" }) => {
    const prev = plan; setPlan(next);
    const { error } = await db.rpc("firm_set_candidate_plan", { p_client_id: clientId, p_on: next.on, p_cadence: next.cadence });
    if (error) { setPlan(prev); toast.error(error.message); return; }
    toast.success(!next.on ? "Candidate leads off. Your nightly list is hiring firms only." : next.cadence === "daily" ? "Candidate leads on: every dialing day." : "Candidate leads on: once a week.");
  };
  const inp = "w-full rounded-md border border-white/10 bg-black/20 px-2 py-1.5 text-[12px] text-white placeholder:text-white/30";
  const d = edit?.d;
  const up = (p: Partial<SearchDraft>) => edit && setEdit({ ...edit, d: { ...edit.d, ...p } });
  const upR = (p: Partial<SearchDraft["req"]>) => edit && setEdit({ ...edit, d: { ...edit.d, req: { ...edit.d.req, ...p } } });
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="inline-flex items-center gap-2 text-sm font-semibold text-white"><Briefcase className="h-4 w-4" />Candidate leads</p>
        {canManage && !edit && <button onClick={() => setEdit({ id: null, d: emptySearch() })} className="inline-flex items-center gap-1 rounded-lg bg-[hsl(211,96%,56%)] px-2.5 py-1 text-xs font-semibold text-white"><Plus className="h-3.5 w-3.5" />New candidate search</button>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/10 p-2.5">
        <button type="button" disabled={!canManage} onClick={() => savePlan({ ...plan, on: !plan.on })}
          className={`relative h-6 w-11 rounded-full transition ${plan.on ? "bg-emerald-500" : "bg-white/15"} disabled:opacity-50`} aria-label="Candidate leads on or off">
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${plan.on ? "left-[22px]" : "left-0.5"}`} />
        </button>
        <span className="text-[12px] font-semibold text-white">{plan.on ? "Candidate leads are on" : "Candidate leads are off"}</span>
        {plan.on && <label className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-white/60">Find candidates
          <select disabled={!canManage} value={plan.cadence} onChange={(e) => savePlan({ ...plan, cadence: e.target.value as "daily" | "weekly" })} className="rounded-md border border-white/10 bg-black/30 px-1.5 py-1 text-[11px] text-white">
            <option value="daily" className="bg-[hsl(220,35%,12%)]">every dialing day</option>
            <option value="weekly" className="bg-[hsl(220,35%,12%)]">once a week (Monday)</option>
          </select></label>}
      </div>
      <p className="mt-1.5 text-[12px] text-white/55">{plan.on
        ? <>Add a search with the role and city you want advisors for (a client's job, or no client yet). Up to {perRun} candidates per run are found for the open searches, split by weight, and land in your Dialer under "Candidates". Urgent searches get candidates every night.</>
        : <>Off: your nightly list is hiring firms only. Turn it on and add a role and city to start getting advisors.</>}</p>
      {edit && d && <div className="mt-3 space-y-2 rounded-xl border border-white/10 bg-black/10 p-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <F l="Hiring firm (optional: leave empty if there's no client yet)"><input className={inp} value={d.hiring_firm} onChange={(e) => up({ hiring_firm: e.target.value })} /></F>
          <F l="Role title"><input className={inp} value={d.title} onChange={(e) => up({ title: e.target.value })} placeholder="Lead Advisor" /></F>
          <F l="City or area"><input className={inp} value={d.location} onChange={(e) => up({ location: e.target.value })} placeholder="Irvine, CA" /></F>
          <F l="Pay range ($)"><div className="flex gap-1"><input className={inp} value={d.comp_min} onChange={(e) => up({ comp_min: e.target.value })} placeholder="from" /><input className={inp} value={d.comp_max} onChange={(e) => up({ comp_max: e.target.value })} placeholder="to" /></div></F>
          <F l={`Licenses (${LICENSE_HINT})`}><input className={inp} value={d.req.licenses} onChange={(e) => upR({ licenses: e.target.value })} /></F>
          <F l={`Designations (${DESIGNATION_HINT})`}><input className={inp} value={d.req.designations} onChange={(e) => upR({ designations: e.target.value })} /></F>
          <F l="Minimum years of experience"><input className={inp} value={d.req.min_years} onChange={(e) => upR({ min_years: e.target.value })} /></F>
          <F l={`Where they work now (${FIRM_TYPE_HINT})`}><input className={inp} value={d.req.firm_types} onChange={(e) => upR({ firm_types: e.target.value })} /></F>
          <F l="States to search (e.g. CA, IL)"><input className={inp} value={d.req.states} onChange={(e) => upR({ states: e.target.value })} /></F>
          <F l="Their firm's AUM per advisor, at least ($)"><input className={inp} value={d.req.aum_per_rep_min} onChange={(e) => upR({ aum_per_rep_min: e.target.value })} /></F>
        </div>
        <F l="Must haves"><textarea rows={2} className={inp} value={d.req.must_haves} onChange={(e) => upR({ must_haves: e.target.value })} /></F>
        <F l="Nice to haves"><textarea rows={2} className={inp} value={d.req.nice_to_haves} onChange={(e) => upR({ nice_to_haves: e.target.value })} /></F>
        <F l="Avoid (firms, backgrounds)"><textarea rows={2} className={inp} value={d.req.avoid} onChange={(e) => upR({ avoid: e.target.value })} /></F>
        <div className="flex flex-wrap items-center gap-3 text-[12px] text-white/75">
          <label className="inline-flex items-center gap-1"><input type="checkbox" checked={d.remote} onChange={(e) => up({ remote: e.target.checked })} />Remote OK</label>
          <label className="inline-flex items-center gap-1"><input type="checkbox" checked={d.confidential} onChange={(e) => up({ confidential: e.target.checked, can_name_client: e.target.checked ? false : d.can_name_client })} />Confidential</label>
          <label className="inline-flex items-center gap-1"><input type="checkbox" checked={d.can_name_client} disabled={d.confidential} onChange={(e) => up({ can_name_client: e.target.checked })} />Client OK'd being named in posts (in writing)</label>
          <label className="inline-flex items-center gap-1">Weight <select className="rounded border border-white/10 bg-black/20 px-1 text-white" value={d.weight} onChange={(e) => up({ weight: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        </div>
        {searchProblems(d).length > 0 && <ul className="text-[11px] text-amber-200">{searchProblems(d).map((p) => <li key={p}>• {p}</li>)}</ul>}
        <div className="flex gap-2">
          <button disabled={busy} onClick={save} className="inline-flex items-center gap-1 rounded-lg bg-[hsl(211,96%,56%)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">{busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{edit.id ? "Save" : "Open search"}</button>
          <button onClick={() => setEdit(null)} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/75">Cancel</button>
        </div>
      </div>}
      <div className="mt-3 space-y-2">
        {rows.length === 0 && !edit && <p className="text-[12px] text-white/40">No searches yet. Open one for each client job.</p>}
        {rows.map((r) => {
          const isUrgent = !!r.urgent_until && r.urgent_until >= new Date().toISOString().slice(0, 10);
          return (
            <div key={r.id} className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-white">{r.title}<span className="font-normal text-white/55"> · {r.hiring_firm === TALENT_POOL ? "no client yet" : r.confidential ? `${r.hiring_firm} (confidential)` : r.hiring_firm}{r.location ? ` · ${r.location}` : ""}</span></p>
                <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] text-white/70">{STATUS_LABEL[r.status]}{isUrgent ? " · urgent" : ""}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-white/50">{[r.comp_min || r.comp_max ? `$${(r.comp_min || 0).toLocaleString()}–$${(r.comp_max || 0).toLocaleString()}` : null, r.status === "open" ? `${quotas[r.id] ?? 0} candidates a week` : null, `${counts[r.id] || 0} on his list so far`,
                (r.requirements?.licenses || []).join(", ") || null].filter(Boolean).join(" · ")}</p>
              {canManage && <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                <button onClick={() => setEdit({ id: r.id, d: draftFromRow(r) })} className="rounded border border-white/15 px-2 py-0.5 text-white/75">Edit</button>
                {r.status === "open" && <button onClick={() => urgent(r)} className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-0.5 text-white/75"><Flame className="h-3 w-3" />{isUrgent ? "Not urgent" : "Urgent (7 days)"}</button>}
                {r.status !== "filled" && <button onClick={() => setStatus(r, "filled")} className="rounded border border-emerald-400/30 px-2 py-0.5 text-emerald-200">Filled</button>}
                {r.status === "open" && <button onClick={() => setStatus(r, "on_hold")} className="rounded border border-white/15 px-2 py-0.5 text-white/75">Hold</button>}
                {r.status !== "open" && <button onClick={() => setStatus(r, "open")} className="rounded border border-white/15 px-2 py-0.5 text-white/75">Reopen</button>}
                {r.status !== "closed" && <button onClick={() => setStatus(r, "closed")} className="rounded border border-white/15 px-2 py-0.5 text-white/75">Close</button>}
              </div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
