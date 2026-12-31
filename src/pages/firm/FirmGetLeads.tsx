// Get Leads (Dec 16 2026): a salesperson claims leads from the firm's pool into their own list.
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getAccountScope } from "@/lib/accountScope";
import { FirmSessionContext } from "@/lib/firmTeam";
import { SignalLeadsPanel } from "@/components/firm/SignalLeadsPanel";
import { SearchesPanel } from "@/components/firm/SearchesPanel";
import { EmailPlanCard } from "@/components/firm/EmailPlanCard";
import { LeadSourcesPanel } from "@/components/firm/LeadSourcesPanel";
import { PoolAutopilotPanel } from "@/components/firm/PoolAutopilotPanel";
import { useNavigate } from "react-router-dom";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { supabase } from "@/integrations/supabase/client";
import { poolSummary, type PoolRow } from "@/lib/firmLeadPool";
import { card, input, primary } from "./FirmLeadSourcing";

export default function FirmGetLeads() {
  const navigate = useNavigate();
  const scope = getAccountScope();
  const session = useContext(FirmSessionContext);
  const [pool, setPool] = useState<PoolRow[] | null>(null);
  const [state, setState] = useState("");
  const [city, setCity] = useState("");
  const [count, setCount] = useState("25");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await (supabase as any).from("firm_lead_pool").select("state, city, status, assigned_to").is("assigned_to", null).eq("status", "new").or("source.is.null,source.neq.signal").limit(20000);
    setPool((data || []) as PoolRow[]);
  }, []);
  useEffect(() => { load(); }, [load]);
  const sum = useMemo(() => poolSummary(pool || []), [pool]);
  const matching = useMemo(() => (pool || []).filter((r) => (!state || (r.state || "").toUpperCase() === state) && (!city || (r.city || "").toLowerCase() === city.trim().toLowerCase())).length, [pool, state, city]);

  const claim = async () => {
    setBusy(true);
    const { data, error } = await (supabase as any).rpc("firm_claim_leads", { p_count: Number(count) || 25, p_state: state || null, p_city: city.trim() || null });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`${data ?? 0} leads added to your list`);
    load();
  };

  return (
    <div className="space-y-6">
      <NewLightHero title="Get Leads" subtitle="Claim leads from your firm's pool. They move into My Leads and the Dialer." />
      {scope?.firmType === "recruiter" && <SignalLeadsPanel clientId={scope.clientId} canManage={session.canManageTeam} />}
      {scope?.firmType === "recruiter" && <SearchesPanel clientId={scope.clientId} canManage={session.canManageTeam} />}
      {scope?.firmType === "recruiter" && <EmailPlanCard clientId={scope.clientId} />}
      {/* Dec 29 2026 (Niko): recruiters keep the Calendly option, so they get lead links too. */}
      {scope && <LeadSourcesPanel clientId={scope.clientId} canManage={session.canManageTeam} />}
      {scope && ["ria", "advisor", "hybrid", "insurance"].includes(scope.firmType || "") && <PoolAutopilotPanel clientId={scope.clientId} canManage={session.canManageTeam} />}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-white/10 p-4 sm:p-5 lg:col-span-2" style={card}>
          <div className="grid gap-2 sm:grid-cols-3">
            <select className={input} value={state} onChange={(e) => setState(e.target.value)}><option value="">Any state</option>{sum.states.map((s) => <option key={s}>{s}</option>)}</select>
            <input className={input} placeholder="City (optional)" value={city} onChange={(e) => setCity(e.target.value)} />
            <input className={input} inputMode="numeric" placeholder="How many" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, ""))} />
          </div>
          <p className="mt-3 text-sm text-white/60">{pool === null ? "Loading…" : `${matching.toLocaleString()} available${state || city ? " with these filters" : ""}.`}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button disabled={busy || !matching} onClick={claim} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50" style={primary}><Download className="h-3.5 w-3.5" /> {busy ? "Claiming…" : "Claim leads"}</button>
            <button onClick={() => navigate("/firm/my/dialer")} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/75">Open the Dialer</button>
          </div>
          <p className="mt-2 text-[11px] text-white/40">Do-not-call numbers{getAccountScope()?.firmType === "insurance" ? " and Medicare-flagged leads" : ""} are never handed out.</p>
        </div>
        <div className="rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
          <p className="text-sm font-semibold text-white">Most available</p>
          {sum.cities.length === 0 ? <p className="mt-2 text-sm text-white/45">The pool is empty. Ask your manager to load leads.</p> : sum.cities.slice(0, 8).map((c) => (
            <button key={c.city} onClick={() => { const [ci, st] = c.city.split(", "); setCity(ci === "Unknown city" ? "" : ci); setState(st || ""); }} className="mt-2 flex w-full justify-between text-left text-sm text-white/70 hover:text-white">
              <span className="truncate">{c.city}</span><span>{c.count}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
