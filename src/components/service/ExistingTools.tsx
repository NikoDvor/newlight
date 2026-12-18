import { useEffect, useState } from "react";
import { Plug, Hammer, MinusCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

/**
 * The firm's existing tools (Dec 18 2026, Niko): for each kind of tool, either they already have one and NewLight
 * connects to it, or NewLight builds / provides it. Both routes are always possible. Saved on
 * svc_client_plan.tools. Filled in during the Activation Meeting (4) run sheet and shown on the client in AI Growth
 * Advisor → Clients. Never store logins or passwords here: access goes in the client's vault.
 */
const db = supabase as any;
export type ToolRoute = "connect" | "build" | "none";
export interface ToolChoice { route: ToolRoute; platform?: string; note?: string }
export const TOOL_KINDS: { k: string; l: string; examples: string; build: string }[] = [
  { k: "website", l: "Website", examples: "FMG Suite, Twenty Over Ten, Snappy Kraken, WordPress, Squarespace, Wix", build: "NewLight builds the site on their domain" },
  { k: "crm", l: "CRM", examples: "Redtail, Wealthbox, Salesforce, AgencyBloc, HubSpot", build: "Use the Command Center as their CRM" },
  { k: "phone", l: "Phone system", examples: "RingCentral, Zoom Phone, Teams Phone, Dialpad, Quo", build: "NewLight provides business numbers in the Dialer" },
  { k: "calendar", l: "Calendar & booking", examples: "Google Calendar, Outlook, Calendly", build: "Booking page and calendar in the app" },
  { k: "email", l: "Email marketing", examples: "Mailchimp, Constant Contact, FMG, Marketing Pro", build: "NewLight runs their email and automations" },
  { k: "social", l: "Social & LinkedIn", examples: "LinkedIn, Hearsay, Smarsh, FINRA-approved archiving", build: "NewLight posts and archives for them" },
  { k: "esign", l: "E-signature", examples: "DocuSign, Adobe Sign, RightSignature", build: "Signing inside the app" },
  { k: "custodian", l: "Custodian / carrier", examples: "Schwab, Fidelity, Pershing, LPL; insurance carriers", build: "Not something NewLight provides" },
];
const ROUTES: { k: ToolRoute; l: string; I: any }[] = [{ k: "connect", l: "They have one: connect it", I: Plug }, { k: "build", l: "NewLight builds it", I: Hammer }, { k: "none", l: "Not needed", I: MinusCircle }];

export function ExistingTools({ clientId, readOnly = false, light = false }: { clientId: string; readOnly?: boolean; light?: boolean }) {
  const [tools, setTools] = useState<Record<string, ToolChoice> | null>(null);
  useEffect(() => {
    db.from("svc_client_plan").select("tools").eq("client_id", clientId).maybeSingle().then(({ data }: any) => setTools((data?.tools as any) || {}));
  }, [clientId]);
  const save = async (k: string, patch: Partial<ToolChoice>) => {
    const next = { ...(tools || {}), [k]: { ...(tools?.[k] || { route: "connect" }), ...patch } as ToolChoice };
    setTools(next);
    const { error } = await db.from("svc_client_plan").upsert({ client_id: clientId, tools: next, updated_at: new Date().toISOString() }, { onConflict: "client_id" });
    if (error) toast.error(error.message);
  };
  const ink = light ? "text-slate-800" : "text-white", mute = light ? "text-slate-500" : "text-white/45", line = light ? "border-slate-200" : "border-white/10";
  if (!tools) return <p className={`text-xs ${mute}`}>Loading…</p>;
  return (
    <div className={`divide-y ${light ? "divide-slate-100" : "divide-white/[0.06]"} rounded-xl border ${line}`}>
      {TOOL_KINDS.map((t) => {
        const c = tools[t.k];
        return (
          <div key={t.k} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <div className="w-40 shrink-0">
              <p className={`text-[12.5px] font-semibold ${ink}`}>{t.l}</p>
              <p className={`text-[10px] ${mute}`}>{c?.route === "build" ? t.build : t.examples}</p>
            </div>
            <div className="flex flex-wrap gap-1">
              {ROUTES.map((r) => (
                <button key={r.k} type="button" disabled={readOnly || (t.k === "custodian" && r.k === "build")} onClick={() => save(t.k, { route: r.k })}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold disabled:opacity-30 ${c?.route === r.k ? "bg-[hsl(211,96%,55%)] text-white" : `border ${line} ${light ? "text-slate-600" : "text-white/65"}`}`}>
                  <r.I className="h-3 w-3" />{r.l}
                </button>
              ))}
            </div>
            {c?.route === "connect" && (
              <input defaultValue={c.platform || ""} disabled={readOnly} onBlur={(e) => e.target.value.trim() !== (c.platform || "") && save(t.k, { platform: e.target.value.trim() })}
                placeholder="Which one? (e.g. Wealthbox)" className={`min-w-[160px] flex-1 rounded-md border ${line} bg-transparent px-2 py-1 text-[12px] ${ink}`} />
            )}
          </div>
        );
      })}
      <p className={`px-3 py-2 text-[10.5px] ${mute}`}>Logins never go here: they go in the client's vault. "Connect" means NewLight works inside their tool; "Builds" means NewLight sets it up for them.</p>
    </div>
  );
}
