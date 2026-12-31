// Step-by-step forms wizard on Forms & Booking (Dec 30 2026, Niko): pick a lead and see every form in order, what each
// one does to the lead (Cold → Warm → Hot → Won), which are done, and open the next one right there.
// Statuses are worked out from saved data only (submissions by form kind, the lead's stage/step, close records).
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Circle, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import FirmFillForm from "@/components/employee/FirmFillForm";
import FirmCloseChecklist from "@/components/employee/FirmCloseChecklist";
import { formKindsFor } from "@/lib/firmForms";
import { getAccountScope } from "@/lib/accountScope";
import { useFirmSession } from "@/lib/firmTeam";
import { useWorkspace } from "@/contexts/WorkspaceContext";

const db = supabase as any;
interface Lead { id: string; business_name: string | null; owner_name: string | null; email: string | null; phone: string | null; signal_lane: string | null; pipeline_stage: string | null; firm_step: string | null; close_record: Record<string, any> | null }
interface Step { key: string; title: string; moves: string; done: boolean; form?: string; records?: boolean }

export function FormsWizard({ firmType }: { firmType: string | null }) {
  const kinds = formKindsFor(firmType);
  // Dec 31 2026: a salesperson (or an admin viewing as one) picks from their own leads only, never the whole firm's.
  const session = useFirmSession();
  const { user } = useWorkspace();
  const onlyMine = getAccountScope()?.asUserId || (!session.canManageTeam ? user?.id || null : null);
  const info = (k: string) => kinds.find((x) => x.k === k);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Lead[]>([]);
  const [lead, setLead] = useState<Lead | null>(null);
  const [kindsDone, setKindsDone] = useState<Set<string>>(new Set());
  const [fill, setFill] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      let qb = db.from("nl_bdr_leads").select("id, business_name, owner_name, email, phone, signal_lane, pipeline_stage, firm_step, close_record").is("released_at", null).order("updated_at", { ascending: false }).limit(8);
      if (onlyMine) qb = qb.eq("user_id", onlyMine);
      if (q.trim()) qb = qb.or(`business_name.ilike.%${q.trim().replace(/[%,()]/g, "")}%,owner_name.ilike.%${q.trim().replace(/[%,()]/g, "")}%`);
      const { data } = await qb;
      setHits((data || []) as Lead[]);
    }, 250);
    return () => clearTimeout(t);
  }, [q, onlyMine]);

  const reload = useCallback(async (id: string) => {
    const [{ data: l }, { data: subs }, { data: forms }] = await Promise.all([
      db.from("nl_bdr_leads").select("id, business_name, owner_name, email, phone, signal_lane, pipeline_stage, firm_step, close_record").eq("id", id).maybeSingle(),
      db.from("firm_form_submissions").select("form_id").eq("lead_id", id),
      db.from("firm_forms").select("id, kind"),
    ]);
    const kindOf = new Map(((forms || []) as { id: string; kind: string }[]).map((f) => [f.id, f.kind]));
    setKindsDone(new Set(((subs || []) as { form_id: string }[]).map((s) => kindOf.get(s.form_id) || "").filter(Boolean)));
    if (l) setLead(l as Lead);
  }, []);
  useEffect(() => { if (lead?.id) reload(lead.id); }, [lead?.id, reload]);

  const stageAt = (s: string) => ["cold", "warm", "hot", "won"].indexOf(s);
  const cur = stageAt(String(lead?.pipeline_stage || "cold"));
  const candidate = lead?.signal_lane === "candidate";
  const rec = lead?.close_record || {};
  const steps: Step[] = !lead ? [] : firmType === "recruiter" && candidate ? [
    { key: "booking", title: info("booking")?.l || "1 · Booking", moves: info("booking")?.moves || "", done: kindsDone.has("booking") || cur >= 1, form: "booking" },
    { key: "candidate_intake", title: info("candidate_intake")?.l || "2 · Advisor intake", moves: info("candidate_intake")?.moves || "", done: kindsDone.has("candidate_intake"), form: "candidate_intake" },
    { key: "candidate_onboarding", title: info("candidate_onboarding")?.l || "3 · OK to share", moves: info("candidate_onboarding")?.moves || "", done: kindsDone.has("candidate_onboarding"), form: "candidate_onboarding" },
    { key: "placed", title: "4 · Submit, interview, offer, placed", moves: "Move them along on the Prospects board as it happens. Placed = Won.", done: cur >= 3 },
  ] : [
    { key: "booking", title: info("booking")?.l || "1 · Booking", moves: info("booking")?.moves || "", done: kindsDone.has("booking") || cur >= 1, form: "booking" },
    { key: "discovery", title: info("discovery")?.l || "2 · Discovery", moves: info("discovery")?.moves || "", done: kindsDone.has("discovery") || cur >= 2, form: "discovery" },
    { key: "onboarding", title: info("onboarding")?.l || "3 · Onboarding", moves: info("onboarding")?.moves || "", done: kindsDone.has("onboarding"), form: "onboarding" },
    ...(firmType === "recruiter" ? [
      { key: "agreement", title: "4 · Fee agreement signed", moves: "Attach the signed fee agreement in Step & records.", done: !!rec.agreement_signed?.at, records: true },
      { key: "payment", title: "5 · First payment received", moves: "Attach the wire confirmation or receipt. With both ticked, mark the firm Won.", done: !!rec.payment_received?.at, records: true },
    ] : []),
  ];
  const next = steps.find((s) => !s.done);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 mb-4">
      <p className="text-sm font-semibold text-white">Step by step: walk a lead through your forms</p>
      <p className="text-[11px] text-white/55">Pick a lead to see each form in order, what it does to the lead, what's done and what's next.</p>
      {!lead ? (
        <>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-white/40" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a firm or person…" className="w-full rounded-lg border border-white/15 bg-black/30 py-2 pl-8 pr-3 text-sm text-white placeholder:text-white/40" />
          </div>
          <div className="mt-2 divide-y divide-white/5">
            {hits.map((l) => (
              <button key={l.id} onClick={() => setLead(l)} className="flex w-full items-center gap-2 py-2 text-left text-[13px] text-white/85 hover:text-white">
                <span className="min-w-0 flex-1 truncate">{l.business_name || l.owner_name || "Unnamed"}{l.owner_name && l.business_name ? ` · ${l.owner_name}` : ""}</span>
                {firmType === "recruiter" && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/70">{l.signal_lane === "candidate" ? "Advisor" : "Hiring firm"}</span>}
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] capitalize text-white/70">{l.pipeline_stage || "cold"}</span>
              </button>
            ))}
            {!hits.length && <p className="py-2 text-[12px] text-white/50">No leads found.</p>}
          </div>
        </>
      ) : (
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[13px] font-semibold text-white">{lead.business_name || lead.owner_name}</p>
            {firmType === "recruiter" && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/70">{candidate ? "Advisor" : "Hiring firm"}</span>}
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] capitalize text-white/70">Now: {lead.pipeline_stage || "cold"}{lead.firm_step ? ` · ${lead.firm_step}` : ""}</span>
            <button onClick={() => { setLead(null); setKindsDone(new Set()); }} className="ml-auto text-[12px] text-sky-300 hover:underline">Pick another lead</button>
          </div>
          <ol className="mt-3 space-y-2">
            {steps.map((s) => (
              <li key={s.key} className={`flex items-start gap-3 rounded-xl border p-3 ${s === next ? "border-sky-400/40 bg-sky-400/[0.06]" : "border-white/10 bg-black/20"}`}>
                {s.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-white/40" />}
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-white">{s.title}{s === next ? <span className="ml-2 text-[10px] font-bold uppercase tracking-wider text-sky-300">Next</span> : null}</p>
                  <p className="text-[11px] text-white/60">{s.moves}</p>
                </div>
                {s.form && <button onClick={() => setFill(s.form!)} className="shrink-0 rounded-md border border-white/15 px-2.5 py-1 text-[12px] text-white/85 hover:bg-white/10">{s.done ? "Fill again" : "Fill it"}</button>}
                {s.records && <div className="shrink-0"><FirmCloseChecklist leadId={lead.id} pipelineStage={lead.pipeline_stage} onDone={() => reload(lead.id)} /></div>}
              </li>
            ))}
          </ol>
          {fill && <FirmFillForm leadId={lead.id} name={lead.owner_name || lead.business_name} email={lead.email} phone={lead.phone} hideTrigger open startKind={fill}
            onOpenChange={(o) => { if (!o) { setFill(null); reload(lead.id); } }} />}
        </div>
      )}
    </div>
  );
}
