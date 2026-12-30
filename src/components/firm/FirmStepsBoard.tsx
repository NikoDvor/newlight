// The firm's own pipeline steps (Dec 23 2026, Niko). Financial firm accounts see their prospects by THEIR steps
// (firm_templates pipeline_stages, e.g. Inquiry → Intro call → … → Accounts transferred) on the Prospects page
// (full board), and as a one-line count strip on AI Insights and Statistics. Each step sits inside Cold / Warm / Hot /
// Won (firmCoreStage in src/lib/firmCloseSteps.ts), so close rates and the belt are unchanged.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { defaultTemplate } from "@/lib/firmWorkspace";
import { firmCoreStage, stepForCore } from "@/lib/firmCloseSteps";
import FirmCloseChecklist from "@/components/employee/FirmCloseChecklist";
import FirmFillForm from "@/components/employee/FirmFillForm";
import { stepEntries, stepsReport } from "@/lib/firmStepsReport";
import type { ReactNode } from "react";
import { CANDIDATE_STEPS, candidateCore, candidateStepOf, sideOf, type Side } from "@/lib/recruiterLists";
import { currentSideFilter } from "@/lib/recruiterSide";

const db = supabase as any;
// Dec 30 2026 (Niko): recruiters get their own steps board too (Lead → … → Engaged).
const FIN = ["ria", "advisor", "hybrid", "insurance", "recruiter"];
interface L { id: string; business_name: string | null; owner_name: string | null; pipeline_stage: string | null; firm_step: string | null; city: string | null; state: string | null; dead_at: string | null; signal_lane?: string | null }

/** Which step a lead is on: its own firm_step, else the first step inside its Cold/Warm/Hot/Won stage. */
export function stepOf(firmType: string | null | undefined, stages: string[], l: { firm_step?: string | null; pipeline_stage?: string | null }): string | null {
  if (l.firm_step && stages.includes(l.firm_step)) return l.firm_step;
  return stepForCore(firmType, stages, l.pipeline_stage);
}

function useFirmSteps() {
  const scope = getAccountScope();
  const on = !!scope && FIN.includes(String(scope.firmType));
  const [stages, setStages] = useState<string[]>([]);
  const [leads, setLeads] = useState<L[] | null>(null);
  const load = async () => {
    const [{ data: t }, { data: l }] = await Promise.all([
      db.from("firm_templates").select("content").eq("kind", "pipeline_stages").maybeSingle(),
      db.from("nl_bdr_leads").select("id, business_name, owner_name, pipeline_stage, firm_step, city, state, dead_at, signal_lane").is("released_at", null).neq("pipeline_stage", "lost").limit(5000),
    ]);
    setStages(Array.isArray(t?.content) && t.content.length ? t.content : defaultTemplate(scope?.firmType, "pipeline_stages"));
    setLeads((l || []).filter((x: L) => !x.dead_at));
  };
  useEffect(() => { if (on) load().catch(() => setLeads([])); }, [on]);
  return { on, scope, stages, leads, reload: load };
}

/** One line of counts per step (AI Insights, Statistics). */
export function FirmStepsStrip() {
  const { on, scope, stages, leads } = useFirmSteps();
  const recruiter = scope?.firmType === "recruiter";
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of leads || []) {
      if (recruiter && sideOf(l) === "candidate") { const c = "cand:" + candidateStepOf(l); m.set(c, (m.get(c) || 0) + 1); continue; }
      const s = stepOf(scope?.firmType, stages, l); if (s) m.set(s, (m.get(s) || 0) + 1);
    }
    return m;
  }, [leads, stages, scope?.firmType, recruiter]);
  if (!on || !leads) return null;
  return (
    <div className="mb-4 rounded-2xl border border-white/10 bg-[hsla(218,42%,9%,.9)] p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">{recruiter ? "Hiring firms" : "Your pipeline steps"}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {stages.map((s) => (
          <div key={s} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/80">
            <span className="font-semibold text-white">{counts.get(s) || 0}</span> {s}
            <span className="ml-1 text-[10px] text-white/35">{firmCoreStage(scope?.firmType, stages, s)}</span>
          </div>
        ))}
      </div>
      {recruiter && (
        <>
          <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-white/50">Candidates</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {CANDIDATE_STEPS.map((s) => (
              <div key={s} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/80">
                <span className="font-semibold text-white">{counts.get("cand:" + s) || 0}</span> {s}
                <span className="ml-1 text-[10px] text-white/35">{candidateCore(s)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Full board by the firm's steps (Prospects page). */
export function FirmStepsBoard() {
  const { on, scope, stages, leads, reload } = useFirmSteps();
  const [q, setQ] = useState("");
  // Dec 30 2026 (Niko): recruiters work two lists — hiring firms (their own steps) and candidates (CANDIDATE_STEPS).
  const [side, setSide] = useState<Side>("firm");
  if (!on || !leads) return null;
  const recruiter = scope?.firmType === "recruiter";
  const cand = recruiter && side === "candidate";
  const cols: string[] = cand ? [...CANDIDATE_STEPS] : stages;
  const colOf = (l: L) => (cand ? candidateStepOf(l) : stepOf(scope?.firmType, stages, l));
  const coreOf = (s: string) => (cand ? candidateCore(s) : firmCoreStage(scope?.firmType, stages, s));
  const shown = leads
    .filter((l) => !recruiter || sideOf(l) === side)
    .filter((l) => !q || `${l.business_name} ${l.owner_name} ${l.city}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="mx-auto mb-6 max-w-7xl">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold text-white">Prospects by your steps</p>
        {recruiter && (
          <div className="flex rounded-lg border border-white/15 p-0.5 text-xs">
            {(["firm", "candidate"] as Side[]).map((k) => (
              <button key={k} onClick={() => setSide(k)} className={`rounded-md px-2.5 py-1 ${side === k ? "bg-white/15 text-white" : "text-white/55"}`}>
                {k === "firm" ? "Hiring firms" : "Candidates"} · {leads.filter((l) => sideOf(l) === k).length}
              </button>
            ))}
          </div>
        )}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-xs text-white" />
        <span className="text-[11px] text-white/40">Change a prospect's step or tick its close records with "Step & records".</span>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2">
        {cols.map((s) => {
          const col = shown.filter((l) => colOf(l) === s);
          return (
            <div key={s} className="w-64 shrink-0 rounded-2xl border border-white/10 bg-[hsla(218,42%,9%,.9)] p-3">
              <p className="text-xs font-semibold text-white">{s} <span className="text-white/40">· {col.length}</span></p>
              <p className="text-[10px] text-white/35">{coreOf(s)}</p>
              <div className="mt-2 space-y-2">
                {col.slice(0, 30).map((l) => (
                  <div key={l.id} className="rounded-lg border border-white/10 p-2">
                    <p className="truncate text-xs font-medium text-white">{l.owner_name || l.business_name || "Prospect"}</p>
                    <p className="truncate text-[10px] text-white/45">{[l.business_name !== l.owner_name ? l.business_name : null, l.city, l.state].filter(Boolean).join(" · ")}</p>
                    <div className="mt-1 flex flex-wrap gap-1"><FirmCloseChecklist leadId={l.id} pipelineStage={l.pipeline_stage} onDone={reload} /><FirmFillForm leadId={l.id} name={l.owner_name || l.business_name} /></div>
                  </div>
                ))}
                {col.length > 30 && <p className="text-[10px] text-white/40">+{col.length - 30} more (search to find one)</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Prospects page for financial firms: the firm's own board first; NewLight's deal board folded underneath. */
export function FirmProspectsPage({ children }: { children: ReactNode }) {
  const scope = getAccountScope();
  const fin = !!scope && FIN.includes(String(scope.firmType));
  const [showDeals, setShowDeals] = useState(false);
  if (!fin) return <>{children}</>;
  return (
    <>
      <FirmStepsBoard />
      <div className="mx-auto max-w-7xl">
        <button onClick={() => setShowDeals((v) => !v)} className="mb-3 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/70">
          {showDeals ? "Hide" : "Show"} the deal list (values, closers, payments)
        </button>
      </div>
      {showDeals && children}
    </>
  );
}

/** Statistics by the firm's own steps: entered, moved on, conversion and median days, for a period. */
export function FirmStepsReport() {
  const { on, scope, stages } = useFirmSteps();
  const [days, setDays] = useState(90);
  const [log, setLog] = useState<any[] | null>(null);
  useEffect(() => {
    if (!on) return;
    db.from("firm_change_log").select("row_id, changed_at, before, after").eq("table_name", "firm_nl_bdr_leads").eq("action", "update")
      .gte("changed_at", new Date(Date.now() - (days + 120) * 86400000).toISOString()).order("changed_at").limit(20000)
      .then(({ data }: any) => setLog(data || []), () => setLog([]));
  }, [on, days]);
  // Dec 30 2026 (Niko): follows the recruiter's Hiring firms / Candidates switch (recruiterSide.ts).
  const sideF = currentSideFilter();
  const cand = scope?.firmType === "recruiter" && sideF?.side === "candidate";
  const shownStages: string[] = cand ? [...CANDIDATE_STEPS] : stages;
  const coreOf = (s: string) => (cand ? candidateCore(s) : firmCoreStage(scope?.firmType, stages, s));
  const rows = useMemo(() => {
    if (!log || !shownStages.length) return [];
    const own = sideF?.ids ? log.filter((r: any) => sideF.ids!.leads.has(r.row_id)) : log;
    const entries = stepEntries(own, (core) => (cand ? candidateStepOf({ pipeline_stage: core }) : stepForCore(scope?.firmType, stages, core)));
    return stepsReport(shownStages, entries, new Date(Date.now() - days * 86400000), new Date());
  }, [log, stages, days, scope?.firmType, cand, sideF?.ids]);
  if (!on) return null;
  return (
    <div className="mb-4 rounded-2xl border border-white/10 bg-[hsla(218,42%,9%,.9)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold text-white">By your steps</p>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-md border border-white/15 bg-transparent px-2 py-1 text-xs text-white">
          {[30, 90, 180, 365].map((n) => <option key={n} value={n} className="bg-slate-900">Last {n} days</option>)}
        </select>
        <span className="text-[11px] text-white/40">From the record history (managers). Counts start from when steps were first used.</span>
      </div>
      {log === null ? <p className="mt-2 text-xs text-white/40">Loading…</p> : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-xs text-white/80">
            <thead className="text-white/45"><tr><th className="py-1 text-left">Step</th><th className="text-right">Entered</th><th className="text-right">Moved on</th><th className="text-right">Conversion</th><th className="text-right">Median days</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.step} className="border-t border-white/5">
                <td className="py-1.5">{r.step} <span className="text-[10px] text-white/35">{coreOf(r.step)}</span></td>
                <td className="text-right">{r.entered}</td><td className="text-right">{r.conversion == null ? "—" : r.movedOn}</td>
                <td className="text-right">{r.conversion == null ? "—" : `${Math.round(r.conversion * 100)}%`}</td>
                <td className="text-right">{r.medianDays == null ? "—" : r.medianDays.toFixed(1)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
