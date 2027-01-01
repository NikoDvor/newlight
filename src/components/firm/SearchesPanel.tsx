import { useCallback, useEffect, useState } from "react";
import { Briefcase, Copy, Flame, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { TALENT_POOL, DESIGNATION_HINT, FIRM_TYPE_HINT, LICENSE_HINT, MORE_STEP, STATUS_LABEL, draftFromRow, emptySearch, searchProblems, searchRow, stillNeeded, type SearchDraft, type SearchStatus } from "@/lib/searches";
import { firmBookingLink } from "@/lib/bookingLinks";

/**
 * Job searches (Dec 23 2026, Mike meeting): one per client job, with what the client wants. Opening, filling or closing
 * one puts a LinkedIn post to-do on Jordan's list. Recruiter accounts, on Get Leads.
 * Dec 31 2026 (Niko): business leads keep coming while searches run; several searches at once; each search is its own
 * Dialer list (role · hiring firm · city) and starts with 10 candidates, "Get 10 more" adds 10 (target − found =
 * what the nightly pull is asked for, firm_search_runs). The hiring firm is picked from his own hiring-firm leads.
 * Each search has its own booking link (?as=candidate&search=<id>) so advisors who book from it land on that list.
 */
// defined outside the panel so typing doesn't remount the inputs
function F({ l, children }: { l: string; children: React.ReactNode }) {
  return <label className="block text-[11px] text-white/55">{l}<div className="mt-0.5">{children}</div></label>;
}
interface Row { id: string; hiring_firm: string; hiring_firm_lead_id: string | null; target: number; title: string; location: string | null; status: SearchStatus; weight: number; urgent_until: string | null; confidential: boolean; comp_min: number | null; comp_max: number | null; requirements: any; remote: boolean; can_name_client: boolean }

export function SearchesPanel({ clientId, canManage }: { clientId: string; canManage: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [firms, setFirms] = useState<{ id: string; name: string; stage: string }[]>([]);
  const [slug, setSlug] = useState<string | null>(null);
  const [newFirm, setNewFirm] = useState(false);
  // Dec 31 2026 (Niko): candidate leads on/off and how often searches run (firm_set_candidate_plan).
  const [plan, setPlan] = useState<{ on: boolean; cadence: "daily" | "weekly" }>({ on: true, cadence: "weekly" });
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [found, setFound] = useState<Record<string, number>>({});
  const [edit, setEdit] = useState<{ id: string | null; d: SearchDraft } | null>(null);
  const [busy, setBusy] = useState(false);
  const db = supabase as any;
  const load = useCallback(async () => {
    const [s, set, leads, pool, fl, cal] = await Promise.all([
      db.from("firm_searches").select("*").eq("client_id", clientId).order("opened_at", { ascending: false }),
      db.from("firm_recruiter_settings").select("candidates_on, candidate_cadence").eq("client_id", clientId).maybeSingle(),
      db.from("firm_nl_bdr_leads").select("search_id").eq("client_id", clientId).not("search_id", "is", null).limit(5000),
      db.from("firm_lead_pool").select("search_id").eq("client_id", clientId).not("search_id", "is", null).limit(10000),
      // His hiring firms to pick from: firm leads he has booked or won (warm / hot / won), not candidates.
      db.from("firm_nl_bdr_leads").select("id, business_name, pipeline_stage").eq("client_id", clientId).is("released_at", null)
        .in("pipeline_stage", ["warm", "hot", "won"]).or("signal_lane.is.null,signal_lane.neq.candidate").order("business_name").limit(500),
      db.from("firm_bdr_calendars").select("booking_slug").eq("client_id", clientId).eq("is_template", false).not("booking_slug", "is", null).order("created_at").limit(1),
    ]);
    setRows(s.data || []);
    const order: Record<string, number> = { won: 0, hot: 1, warm: 2 };
    setFirms(((fl.data || []) as any[]).filter((f) => (f.business_name || "").trim())
      .map((f) => ({ id: f.id, name: f.business_name.trim(), stage: f.pipeline_stage }))
      .sort((a, b) => (order[a.stage] ?? 9) - (order[b.stage] ?? 9) || a.name.localeCompare(b.name)));
    setSlug(cal.data?.[0]?.booking_slug || null);
    const fc: Record<string, number> = {};
    for (const p of pool.data || []) fc[p.search_id] = (fc[p.search_id] || 0) + 1;
    setFound(fc);
    setPlan({ on: set.data?.candidates_on !== false, cadence: set.data?.candidate_cadence === "daily" ? "daily" : "weekly" });
    const c: Record<string, number> = {};
    for (const l of leads.data || []) c[l.search_id] = (c[l.search_id] || 0) + 1;
    setCounts(c);
  }, [clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  const searchLink = (id: string) => { const base = firmBookingLink(window.location.origin, slug, "candidate"); return base ? `${base}&search=${id}` : ""; };
  const copyLink = async (id: string) => {
    const url = searchLink(id);
    if (!url) { toast.error("Set up a booking calendar first (Team → Calendars)."); return; }
    try { await navigator.clipboard.writeText(url); toast.success("Booking link for this role copied. Advisors who book from it land on this search's list."); }
    catch { window.prompt("Copy this link:", url); }
  };
  const tomorrow = () => { const t = new Date(); t.setDate(t.getDate() + 1); return t.toISOString().slice(0, 10); };
  const more = async (r: Row) => {
    const next = Math.min(1000, (Number(r.target) || 10) + MORE_STEP);
    const { error } = await db.from("firm_searches").update({ target: next, boost_until: tomorrow() }).eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    toast.success(`${MORE_STEP} more coming: ${next} candidates wanted. They're found on tonight's pull.`);
    load();
  };
  const pickFirm = (v: string) => {
    if (!edit) return;
    if (v === "__new") { setNewFirm(true); up({ hiring_firm_lead_id: null, hiring_firm: firms.some((f) => f.name === edit.d.hiring_firm) ? "" : edit.d.hiring_firm }); return; }
    setNewFirm(false);
    const f = firms.find((x) => x.id === v);
    up(f ? { hiring_firm_lead_id: f.id, hiring_firm: f.name } : { hiring_firm_lead_id: null, hiring_firm: "" });
  };
  const firmValue = !edit ? "" : edit.d.hiring_firm_lead_id || (newFirm || edit.d.hiring_firm.trim() ? "__new" : "");
  const save = async () => {
    if (!edit) return;
    const p = searchProblems(edit.d);
    if (p.length) { toast.error(p[0]); return; }
    setBusy(true);
    const row = searchRow(clientId, edit.d);
    const { error } = edit.id ? await db.from("firm_searches").update(row).eq("id", edit.id) : await db.from("firm_searches").insert(row);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(edit.id ? "Search saved" : plan.on ? "Search opened. Candidates come on the next nightly pull." : "Search saved. Turn candidate leads on to start getting advisors.");
    setEdit(null); setNewFirm(false); load();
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
        ? <>Your hiring-firm leads keep coming as usual. Open a search for each role a client needs filled: pick the hiring firm, the role and the city. Each search starts with 10 candidates and gets its own list in your Dialer ("Candidates · role · firm · city"); tap "Get 10 more" when you want more. Urgent searches get candidates every night.</>
        : <>Off: your nightly list is hiring firms only. Turn it on and add a role and city to start getting advisors.</>}</p>
      {edit && d && <div className="mt-3 space-y-2 rounded-xl border border-white/10 bg-black/10 p-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <F l="Hiring firm (the client you're recruiting for)">
            <select className={inp} value={firmValue} onChange={(e) => pickFirm(e.target.value)}>
              <option value="" className="bg-[hsl(220,35%,12%)]">No client yet (talent pool)</option>
              {firms.map((f) => <option key={f.id} value={f.id} className="bg-[hsl(220,35%,12%)]">{f.name}{f.stage === "won" ? " · client" : f.stage === "hot" ? " · hot" : " · warm"}</option>)}
              <option value="__new" className="bg-[hsl(220,35%,12%)]">+ Add a new firm</option>
            </select>
            {firmValue === "__new" && <input className={`${inp} mt-1`} value={d.hiring_firm} onChange={(e) => up({ hiring_firm: e.target.value, hiring_firm_lead_id: null })} placeholder="Firm name" autoFocus />}
          </F>
          <F l="Role title"><input className={inp} value={d.title} onChange={(e) => up({ title: e.target.value })} placeholder="Lead Advisor" /></F>
          <F l="City or area"><input className={inp} value={d.location} onChange={(e) => up({ location: e.target.value })} placeholder="Irvine, CA" /></F>
          <F l="Candidates to find"><input type="number" min={1} max={1000} className={inp} value={d.target} onChange={(e) => up({ target: Number(e.target.value) })} /></F>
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
          <label className="inline-flex items-center gap-1" title="Candidates see only the role and city unless this is ticked. Tick it only when the client agreed in writing."><input type="checkbox" checked={d.can_name_client} disabled={d.confidential} onChange={(e) => up({ can_name_client: e.target.checked })} />OK to name this firm (posts and the candidate's booking page; client agreed in writing)</label>
        </div>
        {searchProblems(d).length > 0 && <ul className="text-[11px] text-amber-200">{searchProblems(d).map((p) => <li key={p}>• {p}</li>)}</ul>}
        <div className="flex gap-2">
          <button disabled={busy} onClick={save} className="inline-flex items-center gap-1 rounded-lg bg-[hsl(211,96%,56%)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">{busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{edit.id ? "Save" : "Open search"}</button>
          <button onClick={() => { setEdit(null); setNewFirm(false); }} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/75">Cancel</button>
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
              <p className="mt-0.5 text-[11px] text-white/50">{[r.comp_min || r.comp_max ? `$${(r.comp_min || 0).toLocaleString()}–$${(r.comp_max || 0).toLocaleString()}` : null, `${found[r.id] || 0} of ${r.target || 10} candidates found`, r.status === "open" && stillNeeded(r.target, found[r.id]) > 0 ? `${stillNeeded(r.target, found[r.id])} still to find` : null, `${counts[r.id] || 0} in the Dialer`,
                (r.requirements?.licenses || []).join(", ") || null].filter(Boolean).join(" · ")}</p>
              {canManage && <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                <button onClick={() => { setNewFirm(false); setEdit({ id: r.id, d: draftFromRow(r) }); }} className="rounded border border-white/15 px-2 py-0.5 text-white/75">Edit</button>
                {r.status === "open" && <button onClick={() => more(r)} className="inline-flex items-center gap-1 rounded border border-[hsl(211,96%,56%)]/40 px-2 py-0.5 text-[hsl(211,96%,75%)]"><Plus className="h-3 w-3" />Get {MORE_STEP} more</button>}
                {r.status === "open" && <button onClick={() => copyLink(r.id)} className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-0.5 text-white/75" title="Send this to advisors for this role. Shows the role and city; the firm only if it's OK to name."><Copy className="h-3 w-3" />Booking link for this role</button>}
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
