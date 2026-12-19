import { useEffect, useState } from "react";
import { CheckCircle2, Circle, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useCommissionSetup } from "@/hooks/useCommissionSetup";
import { US_STATES, setupChecklist, setupReady, type CommissionSetup, type StateRule } from "@/lib/commissionEligibility";

/**
 * Commission setup (Dec 18 2026) — Packages & Pricing → Commission. Until every item is done, commission pricing is
 * locked in Onboarding Prep (2) and the Forms wizard. Commission is only ever offered to RIAs and hybrid firms
 * (hybrid = advisory fees only); broker-dealer advisors and insurance firms are flat-fee.
 */
const RULES: { k: StateRule; label: string; tone: string }[] = [
  { k: "open", label: "Open", tone: "border-emerald-400/50 bg-emerald-400/15 text-emerald-100" },
  { k: "licensed", label: "Licensed only", tone: "border-amber-400/50 bg-amber-400/15 text-amber-100" },
  { k: "not_allowed", label: "No commission", tone: "border-red-400/50 bg-red-400/15 text-red-100" },
  { k: "unknown", label: "Not checked", tone: "border-white/10 bg-white/[0.03] text-white/45" },
];
const NEXT: Record<StateRule, StateRule> = { unknown: "open", open: "licensed", licensed: "not_allowed", not_allowed: "unknown" };

export function CommissionSetupPanel() {
  const { setup, loaded, save } = useCommissionSetup();
  const [d, setD] = useState<CommissionSetup>(setup);
  const [saving, setSaving] = useState(false);
  useEffect(() => setD(setup), [setup]);
  const dirty = JSON.stringify(d) !== JSON.stringify(setup);
  const doSave = async () => {
    setSaving(true);
    try { await save({ ...d, licensed: d.licensed.filter((p) => p.name.trim()) }); toast({ title: "Commission setup saved" }); }
    catch (e: any) { toast({ title: "Couldn't save", description: e.message, variant: "destructive" }); }
    setSaving(false);
  };
  if (!loaded) return <Loader2 className="h-5 w-5 animate-spin text-white/40" />;
  const checks = setupChecklist(d);
  const ready = setupReady(d);
  const card = "rounded-xl border border-white/10 bg-white/[0.02] p-4";
  const input = "rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-white placeholder:text-white/30 focus:outline-none";
  const counts = RULES.map((r) => ({ ...r, n: US_STATES.filter((s) => (d.states[s] || "unknown") === r.k).length }));

  return (
    <div className="space-y-4">
      <div className={`${card} ${ready ? "border-emerald-400/30" : "border-amber-400/30"}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-white">{ready ? "Commission is ready to offer" : "Commission is locked until this is done"}</div>
            <p className="mt-0.5 text-xs text-white/50">Offered only to RIAs and hybrid firms (hybrid: on advisory fees only). Broker-dealer advisors and insurance firms are always flat-fee.</p>
          </div>
          <button disabled={!dirty || saving} onClick={doSave} className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">{saving ? "Saving…" : "Save"}</button>
        </div>
        <ul className="mt-3 space-y-1.5">
          {checks.map((c) => (
            <li key={c.key} className="flex items-center gap-2 text-xs">{c.done ? <CheckCircle2 className="h-4 w-4 text-emerald-300" /> : <Circle className="h-4 w-4 text-white/30" />}<span className={c.done ? "text-white/80" : "text-white/55"}>{c.label}</span></li>
          ))}
        </ul>
      </div>

      <div className={card}>
        <div className="text-sm font-semibold text-white">Licensed people (Series 65)</div>
        <p className="mt-0.5 mb-3 text-xs text-white/45">Who holds the Series 65, and the states they're registered in as a representative. In "Licensed only" states, commission needs one of them registered there.</p>
        <div className="space-y-2">
          {d.licensed.map((p, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <input className={`${input} w-44`} value={p.name} placeholder="Name" onChange={(e) => setD({ ...d, licensed: d.licensed.map((x, j) => j === i ? { ...x, name: e.target.value } : x) })} />
              <label className="text-[11px] text-white/50">Passed <input type="date" className={input} value={p.series65_passed_on} onChange={(e) => setD({ ...d, licensed: d.licensed.map((x, j) => j === i ? { ...x, series65_passed_on: e.target.value } : x) })} /></label>
              <input className={`${input} min-w-[14rem] flex-1`} value={p.registered_states.join(", ")} placeholder="Registered states, e.g. MA, NC"
                onChange={(e) => setD({ ...d, licensed: d.licensed.map((x, j) => j === i ? { ...x, registered_states: e.target.value.toUpperCase().split(/[\s,]+/).filter((s) => US_STATES.includes(s)) } : x) })} />
              <button onClick={() => setD({ ...d, licensed: d.licensed.filter((_, j) => j !== i) })} className="p-1 text-white/40 hover:text-red-300"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
          <button onClick={() => setD({ ...d, licensed: [...d.licensed, { name: "", series65_passed_on: "", registered_states: [] }] })} className="inline-flex items-center gap-1 text-xs text-sky-300 hover:underline"><Plus className="h-3.5 w-3.5" />Add a licensed person</button>
        </div>
      </div>

      <div className={card}>
        <div className="text-sm font-semibold text-white">Attorney approval</div>
        <p className="mt-0.5 mb-3 text-xs text-white/45">The securities attorney who reviewed the commission terms in the service agreement (Section 4, 26.3 and the Marketing Rule disclosure) and the promoter arrangement.</p>
        <div className="flex flex-wrap gap-2">
          <input className={`${input} w-64`} value={d.attorney_name} placeholder="Attorney / firm" onChange={(e) => setD({ ...d, attorney_name: e.target.value })} />
          <label className="text-[11px] text-white/50">Approved on <input type="date" className={input} value={d.attorney_approved_on} onChange={(e) => setD({ ...d, attorney_approved_on: e.target.value })} /></label>
        </div>
      </div>

      <div className={card}>
        <div className="text-sm font-semibold text-white">Promoter disclosure</div>
        <p className="mt-0.5 mb-2 text-xs text-white/45">What a commission client's prospects are told when we reach them: that NewLight is paid by the firm, isn't a client of the firm, how we're paid, and the conflict that creates. Use the attorney's wording.</p>
        <textarea className={`${input} h-24 w-full`} value={d.disclosure_text} onChange={(e) => setD({ ...d, disclosure_text: e.target.value })}
          placeholder="NewLight Marketing is paid by [Firm] to introduce prospective clients and is not a client of [Firm]. NewLight's pay depends on revenue from clients it introduces, which is a conflict of interest…" />
      </div>

      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-white">State survey</div>
            <p className="mt-0.5 text-xs text-white/45">From the attorney's 50-state check. Click a state to cycle: Open → Licensed only → No commission → Not checked. "Not checked" counts as Licensed only.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">{counts.map((c) => <span key={c.k} className={`rounded border px-1.5 py-0.5 text-[10px] ${c.tone}`}>{c.label} {c.n}</span>)}</div>
        </div>
        <div className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(3.25rem, 1fr))" }}>
          {US_STATES.map((st) => {
            const r = (d.states[st] || "unknown") as StateRule;
            const tone = RULES.find((x) => x.k === r)!.tone;
            return <button key={st} title={RULES.find((x) => x.k === r)!.label} onClick={() => setD({ ...d, states: { ...d.states, [st]: NEXT[r] } })} className={`rounded border py-1.5 text-[11px] font-semibold ${tone}`}>{st}</button>;
          })}
        </div>
      </div>
    </div>
  );
}
