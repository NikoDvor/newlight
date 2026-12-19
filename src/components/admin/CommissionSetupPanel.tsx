import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { useCommissionSetup } from "@/hooks/useCommissionSetup";
import { setupReady, type CommissionSetup } from "@/lib/commissionEligibility";

/**
 * Commission setup (Dec 18 2026) — Packages & Pricing → Commission setup. Three switches; when all three are on,
 * commission pricing unlocks in Onboarding Prep (2) and the Forms wizard for RIAs and hybrid firms only.
 * Details under each switch are optional. No state / territory logic (state rules live in the training guide).
 */
export function CommissionSetupPanel() {
  const { setup, loaded, save } = useCommissionSetup();
  const [d, setD] = useState<CommissionSetup>(setup);
  const [saving, setSaving] = useState(false);
  useEffect(() => setD(setup), [setup]);
  const dirty = JSON.stringify(d) !== JSON.stringify(setup);
  const doSave = async (next = d) => {
    setSaving(true);
    try { await save(next); toast({ title: setupReady(next) ? "Saved — commission is on for RIAs and hybrid firms" : "Saved" }); }
    catch (e: any) { toast({ title: "Couldn't save", description: e.message, variant: "destructive" }); }
    setSaving(false);
  };
  if (!loaded) return <Loader2 className="h-5 w-5 animate-spin text-white/40" />;
  const ready = setupReady(d);
  const input = "rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-white placeholder:text-white/30 focus:outline-none";

  return (
    <div className="space-y-3">
      <div className={`${card} ${ready ? "border-emerald-400/40" : "border-amber-400/30"}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-white">{ready ? "Commission is ON" : "Commission is OFF"}</div>
            <p className="mt-0.5 text-xs text-white/50">{ready ? "Salesmen can offer commission to RIAs and hybrid firms (hybrid: advisory fees only)." : "Turn on all three switches when each is done. Until then salesmen see commission locked."} Broker-dealer advisors and insurance firms are always flat-fee.</p>
          </div>
          <button disabled={!dirty || saving} onClick={() => doSave()} className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">{saving ? "Saving…" : "Save"}</button>
        </div>
      </div>
      <Row d={d} setD={setD} k="series65_done" title="1 · Series 65 passed" hint="Someone at NewLight holds the Series 65.">
        <input className={`${input} w-52`} value={d.series65_holder} placeholder="Who (optional)" onChange={(e) => setD({ ...d, series65_holder: e.target.value })} />
        <label className="text-[11px] text-white/50">Passed on <input type="date" className={input} value={d.series65_passed_on} onChange={(e) => setD({ ...d, series65_passed_on: e.target.value })} /></label>
      </Row>
      <Row d={d} setD={setD} k="attorney_done" title="2 · Attorney approved the terms" hint="A securities attorney reviewed the commission and promoter terms in the service agreement.">
        <input className={`${input} w-64`} value={d.attorney_name} placeholder="Attorney / firm (optional)" onChange={(e) => setD({ ...d, attorney_name: e.target.value })} />
        <label className="text-[11px] text-white/50">Approved on <input type="date" className={input} value={d.attorney_approved_on} onChange={(e) => setD({ ...d, attorney_approved_on: e.target.value })} /></label>
      </Row>
      <Row d={d} setD={setD} k="disclosure_done" title="3 · Promoter disclosure ready" hint="What a commission client's prospects are told: NewLight is paid by the firm, isn't a client of the firm, and the conflict that creates.">
        <textarea className={`${input} h-20 w-full`} value={d.disclosure_text} onChange={(e) => setD({ ...d, disclosure_text: e.target.value })} placeholder="The attorney's wording (optional here)" />
      </Row>
    </div>
  );
}

const card = "rounded-xl border border-white/10 bg-white/[0.02] p-4";
function Row({ d, setD, k, title, hint, children }: { d: CommissionSetup; setD: (v: CommissionSetup) => void; k: "series65_done" | "attorney_done" | "disclosure_done"; title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className={card}>
      <div className="flex items-start justify-between gap-3">
        <div><div className="text-sm font-semibold text-white">{title}</div><p className="mt-0.5 text-xs text-white/45">{hint}</p></div>
        <Switch checked={d[k]} onCheckedChange={(v) => setD({ ...d, [k]: v })} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
