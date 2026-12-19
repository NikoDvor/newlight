import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { useCommissionSetup } from "@/hooks/useCommissionSetup";
import { SETUP_SWITCHES, setupReady, type CommissionSetup, type SetupSwitch } from "@/lib/commissionEligibility";

/**
 * Commission setup (Dec 18 2026) — Packages & Pricing → Commission setup. One switch per piece of commission paperwork;
 * when every switch is on, commission pricing unlocks in Onboarding Prep (2) and the Forms wizard for RIAs and hybrid
 * firms only. Details under a switch are optional. No state / territory logic (the rules live in the training guide).
 */
const card = "rounded-xl border border-white/10 bg-white/[0.02] p-4";
const input = "rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-white placeholder:text-white/30 focus:outline-none";

export function CommissionSetupPanel() {
  const { setup, loaded, save } = useCommissionSetup();
  const [d, setD] = useState<CommissionSetup>(setup);
  const [saving, setSaving] = useState(false);
  useEffect(() => setD(setup), [setup]);
  const dirty = JSON.stringify(d) !== JSON.stringify(setup);
  const doSave = async () => {
    setSaving(true);
    try { await save(d); toast({ title: setupReady(d) ? "Saved — commission is ON for RIAs and hybrid firms" : "Saved" }); }
    catch (e: any) { toast({ title: "Couldn't save", description: e.message, variant: "destructive" }); }
    setSaving(false);
  };
  if (!loaded) return <Loader2 className="h-5 w-5 animate-spin text-white/40" />;
  const ready = setupReady(d);
  const done = SETUP_SWITCHES.filter((x) => d[x.key]).length;
  const details: Partial<Record<SetupSwitch, React.ReactNode>> = {
    series65_done: <>
      <input className={`${input} w-52`} value={d.series65_holder} placeholder="Who (optional)" onChange={(e) => setD({ ...d, series65_holder: e.target.value })} />
      <label className="text-[11px] text-white/50">Passed on <input type="date" className={input} value={d.series65_passed_on} onChange={(e) => setD({ ...d, series65_passed_on: e.target.value })} /></label>
    </>,
    attorney_done: <>
      <input className={`${input} w-64`} value={d.attorney_name} placeholder="Attorney / firm (optional)" onChange={(e) => setD({ ...d, attorney_name: e.target.value })} />
      <label className="text-[11px] text-white/50">Approved on <input type="date" className={input} value={d.attorney_approved_on} onChange={(e) => setD({ ...d, attorney_approved_on: e.target.value })} /></label>
    </>,
    disclosure_done: <textarea className={`${input} h-20 w-full`} value={d.disclosure_text} onChange={(e) => setD({ ...d, disclosure_text: e.target.value })} placeholder="The attorney's wording (optional here)" />,
  };

  return (
    <div className="space-y-3">
      <div className={`${card} ${ready ? "border-emerald-400/40" : "border-amber-400/30"}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-white">{ready ? "Commission is ON" : `Commission is OFF · paperwork ${done} of ${SETUP_SWITCHES.length} done`}</div>
            <p className="mt-0.5 text-xs text-white/50">{ready ? "Salesmen can offer commission to RIAs and hybrid firms (hybrid: advisory fees only)." : "Turn each switch on when that paperwork is done. Until every switch is on, salesmen see commission locked."} Broker-dealer advisors and insurance firms are always flat-fee.</p>
          </div>
          <button disabled={!dirty || saving} onClick={doSave} className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">{saving ? "Saving…" : "Save"}</button>
        </div>
      </div>
      {SETUP_SWITCHES.map((x, i) => (
        <div key={x.key} className={`${card} ${d[x.key] ? "border-emerald-400/25" : ""}`}>
          <div className="flex items-start justify-between gap-3">
            <div><div className="text-sm font-semibold text-white">{i + 1} · {x.label}</div><p className="mt-0.5 text-xs text-white/45">{x.hint}</p></div>
            <Switch checked={d[x.key]} onCheckedChange={(v) => setD({ ...d, [x.key]: v })} />
          </div>
          {details[x.key] && <div className="mt-3 flex flex-wrap items-center gap-2">{details[x.key]}</div>}
        </div>
      ))}
    </div>
  );
}
