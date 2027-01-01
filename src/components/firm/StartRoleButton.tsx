import { useEffect, useState } from "react";
import { Briefcase, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { START_TARGET, searchFromJobIntake, searchProblems, searchRow, stillNeeded, type SearchDraft } from "@/lib/searches";

/**
 * Start a role from the hiring firm (Dec 31 2026, Niko): once a client firm says "go find people for this role", Mike
 * taps "Start finding candidates for this role" on that firm's lead. It opens a search pre-filled from the firm's Job
 * intake (role, city, pay, must-haves), tied to this lead (hiring_firm_lead_id). The new search gets its own Dialer
 * list and 10 candidates on the next nightly pull (firm_searches.boost_until), every one tagged with the role + firm.
 * Recruiter accounts only, and only on hiring-firm leads (never on a candidate).
 */
interface Role { id: string; title: string; location: string | null; status: string; target: number }
const db = supabase as any;

export default function StartRoleButton({ leadId, firmName, className = "" }: { leadId: string; firmName: string | null; className?: string }) {
  const scope = getAccountScope();
  const recruiter = scope?.firmType === "recruiter";
  const [isFirm, setIsFirm] = useState(false);
  const [roles, setRoles] = useState<Role[]>([]);
  const [found, setFound] = useState<Record<string, number>>({});
  const [d, setD] = useState<SearchDraft | null>(null);
  const [intake, setIntake] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!recruiter || !scope) return;
    const [{ data: lead }, { data: rs }] = await Promise.all([
      db.from("nl_bdr_leads").select("signal_lane").eq("id", leadId).maybeSingle(),
      db.from("firm_searches").select("id, title, location, status, target").eq("client_id", scope.clientId).eq("hiring_firm_lead_id", leadId).order("opened_at", { ascending: false }),
    ]);
    setIsFirm(!!lead && lead.signal_lane !== "candidate");
    const list = (rs || []) as Role[];
    setRoles(list);
    if (list.length) {
      const { data: p } = await db.from("firm_lead_pool").select("search_id").eq("client_id", scope.clientId).in("search_id", list.map((r) => r.id)).limit(5000);
      const c: Record<string, number> = {};
      for (const x of p || []) c[x.search_id] = (c[x.search_id] || 0) + 1;
      setFound(c);
    }
  };
  useEffect(() => { load(); }, [leadId, recruiter]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!recruiter || !isFirm) return null;

  const open = async () => {
    const { data } = await db.from("firm_form_submissions").select("answers").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(20);
    const subs = ((data || []) as { answers: any }[]).map((x) => x.answers).filter((a) => a && typeof a === "object");
    setIntake(subs.length > 0);
    setD({ ...searchFromJobIntake({ id: leadId, name: (firmName || "").trim() || "Hiring firm" }, subs), target: START_TARGET });
  };
  const up = (p: Partial<SearchDraft>) => d && setD({ ...d, ...p });
  const start = async () => {
    if (!d || !scope) return;
    const p = searchProblems(d);
    if (p.length) { toast.error(p[0]); return; }
    setBusy(true);
    const { error } = await db.from("firm_searches").insert(searchRow(scope.clientId, d));
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`Role started: ${d.title}. ${d.target} candidates come on the next nightly pull, each tagged for ${d.hiring_firm}.`);
    setD(null); load();
  };
  const inp = "w-full rounded-md border border-white/10 bg-black/20 px-2 py-1.5 text-[12px] text-white placeholder:text-white/30";

  return (
    <section className={`rounded-xl border border-[hsl(211,96%,56%)]/30 bg-[hsl(211,96%,56%)]/[0.06] p-3 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/60"><Briefcase className="h-3.5 w-3.5" />Roles to fill</h3>
        {!d && <button onClick={open} className="inline-flex items-center gap-1 rounded-lg bg-[hsl(211,96%,56%)] px-2.5 py-1 text-xs font-semibold text-white"><Plus className="h-3.5 w-3.5" />Start finding candidates for this role</button>}
      </div>
      {roles.length > 0 && (
        <ul className="mt-2 space-y-1">
          {roles.map((r) => {
            const f = found[r.id] || 0;
            return (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="text-white">{r.title}{r.location ? <span className="text-white/50"> · {r.location}</span> : null}</span>
                <span className="text-white/55">{r.status === "open" ? `${f} of ${r.target} found${stillNeeded(r.target, f) ? ` · ${stillNeeded(r.target, f)} to go` : ""}` : r.status.replace("_", " ")}</span>
              </li>
            );
          })}
        </ul>
      )}
      {!roles.length && !d && <p className="mt-1 text-[11.5px] text-white/50">When this firm says go ahead on a role, start it here. Candidates for it come on the next nightly pull.</p>}
      {d && (
        <div className="mt-2 space-y-2">
          <p className="text-[11px] text-white/50">{intake ? "Filled in from this firm's Job intake. Check it before you start." : "No Job intake on this firm yet. Fill in the role."}</p>
          <label className="block text-[11px] text-white/55">Role<input className={`${inp} mt-0.5`} value={d.title} onChange={(e) => up({ title: e.target.value })} placeholder="Lead Advisor" /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[11px] text-white/55">City or region<input className={`${inp} mt-0.5`} value={d.location} onChange={(e) => up({ location: e.target.value })} placeholder="Dallas, TX" /></label>
            <label className="block text-[11px] text-white/55">Candidates to find<input type="number" min={1} max={1000} className={`${inp} mt-0.5`} value={d.target} onChange={(e) => up({ target: Number(e.target.value) })} /></label>
            <label className="block text-[11px] text-white/55">Base pay low<input className={`${inp} mt-0.5`} value={d.comp_min} onChange={(e) => up({ comp_min: e.target.value })} /></label>
            <label className="block text-[11px] text-white/55">Base pay high<input className={`${inp} mt-0.5`} value={d.comp_max} onChange={(e) => up({ comp_max: e.target.value })} /></label>
          </div>
          <div className="flex flex-wrap gap-3 text-[11.5px] text-white/70">
            <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={d.remote} onChange={(e) => up({ remote: e.target.checked })} />Remote OK</label>
            <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={d.confidential} onChange={(e) => up({ confidential: e.target.checked, can_name_client: e.target.checked ? false : d.can_name_client })} />Confidential search</label>
            <label className="inline-flex items-center gap-1.5"><input type="checkbox" disabled={d.confidential} checked={d.can_name_client} onChange={(e) => up({ can_name_client: e.target.checked })} />OK to name this firm to candidates</label>
          </div>
          {(d.req.licenses || d.req.designations || d.req.must_haves) && (
            <p className="text-[11px] text-white/45">Also carried over: {[d.req.licenses, d.req.designations, d.req.must_haves.replace(/\n/g, "; ")].filter(Boolean).join(" · ")}. Edit these on Get Leads → Candidate leads.</p>
          )}
          <div className="flex justify-end gap-2">
            <button onClick={() => setD(null)} className="rounded-lg border border-white/15 px-2.5 py-1 text-xs text-white/70">Cancel</button>
            <button disabled={busy} onClick={start} className="inline-flex items-center gap-1 rounded-lg bg-[hsl(211,96%,56%)] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50">{busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Start this role</button>
          </div>
        </div>
      )}
    </section>
  );
}
