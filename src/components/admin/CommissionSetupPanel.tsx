import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { useCommissionSetup } from "@/hooks/useCommissionSetup";
import { paperworkActive, paperworkReady, type CommissionSetup } from "@/lib/commissionEligibility";

/**
 * Commission setup (Dec 18 2026) — Packages & Pricing → Commission setup. Commission is always offered to RIAs and
 * hybrid firms (firm type only). One switch: "Attorney paperwork". ON = every new commission client's Pay & Sign also
 * carries the Promoter Agreement and Promoter Disclosure below (signed with the service agreement, emailed, kept in the
 * Legal Vault). OFF = the regular service agreement only. Agreements already sent keep what they were sent with.
 */
const card = "rounded-xl border border-white/10 bg-white/[0.02] p-4";
const input = "rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-white placeholder:text-white/30 focus:outline-none";

export function CommissionSetupPanel() {
  const { setup, loaded, save } = useCommissionSetup();
  const [d, setD] = useState<CommissionSetup>(setup);
  const [saving, setSaving] = useState(false);
  useEffect(() => setD(setup), [setup]);
  const dirty = JSON.stringify(d) !== JSON.stringify(setup);
  const ready = paperworkReady(d);
  const doSave = async () => {
    const next = { ...d, paperwork_on: d.paperwork_on && ready };
    setSaving(true);
    try { await save(next); toast({ title: paperworkActive(next) ? "Saved — new commission agreements include the attorney paperwork" : "Saved — commission agreements use the regular service agreement" }); }
    catch (e: any) { toast({ title: "Couldn't save", description: e.message, variant: "destructive" }); }
    setSaving(false);
  };
  if (!loaded) return <Loader2 className="h-5 w-5 animate-spin text-white/40" />;
  const active = paperworkActive(d);

  return (
    <div className="space-y-3">
      <div className={card}>
        <div className="text-sm font-semibold text-white">Commission is offered to RIAs, hybrid firms and recruiters</div>
        <p className="mt-0.5 text-xs text-white/50">Picked by firm type in Onboarding Prep (2). Hybrid: on advisory fees only. Recruiters: on placement fees, and the attorney paperwork below is never added for them. Advisors at broker-dealers and insurance firms are always on the retainer.</p>
      </div>

      <div className={`${card} ${active ? "border-emerald-400/40" : ""}`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-white">Attorney paperwork {active ? "· ON" : "· OFF"}</div>
            <p className="mt-0.5 text-xs text-white/50">{active
              ? "Every new commission client's Pay & Sign includes the Promoter Agreement and Promoter Disclosure below. They sign them with the service agreement, both sides get the signed copy by email, and it's kept in the Legal Vault."
              : "Commission clients get the regular service agreement only. Turn this on once the attorney's documents are below."}</p>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={d.paperwork_on && ready} disabled={!ready} onCheckedChange={(v) => setD({ ...d, paperwork_on: v })} />
            <button disabled={!dirty || saving} onClick={doSave} className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">{saving ? "Saving…" : "Save"}</button>
          </div>
        </div>
        {!ready && <p className="mt-2 text-[11px] text-amber-200/80">Add both documents below to turn this on.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <input className={`${input} w-64`} value={d.attorney_name} placeholder="Attorney / firm (optional)" onChange={(e) => setD({ ...d, attorney_name: e.target.value })} />
          <label className="text-[11px] text-white/50">Approved on <input type="date" className={input} value={d.attorney_approved_on} onChange={(e) => setD({ ...d, attorney_approved_on: e.target.value })} /></label>
        </div>
        <label className="mt-3 block text-xs font-semibold text-white/80">Promoter Agreement
          <span className="block font-normal text-white/40">The attorney's wording. Use [Client] for the firm's name and [Agency] for NewLight's — they fill in automatically.</span>
          <textarea className={`${input} mt-1 h-48 w-full font-normal`} value={d.agreement_text} onChange={(e) => setD({ ...d, agreement_text: e.target.value })} />
        </label>
        <label className="mt-3 block text-xs font-semibold text-white/80">Promoter Disclosure
          <span className="block font-normal text-white/40">What the firm's prospects are told: NewLight is paid by the firm, isn't a client of the firm, how it's paid, and the conflict that creates.</span>
          <textarea className={`${input} mt-1 h-32 w-full font-normal`} value={d.disclosure_text} onChange={(e) => setD({ ...d, disclosure_text: e.target.value })} />
        </label>
      </div>
    </div>
  );
}
