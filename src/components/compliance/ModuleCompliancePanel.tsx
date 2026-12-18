import { useEffect, useState } from "react";
import { ChevronDown, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import type { Channel } from "@/lib/compliance/rules";
import { ComplianceChecker } from "./ComplianceChecker";

/**
 * The "Run compliance check" panel at the top of every growth module (Dec 17 2026): Outreach modules (admin and
 * firm), Google Business Profile and LinkedIn. Self-contained so the module pages only add one line.
 * In a firm account it checks for that firm; in admin you pick the client (sets firm type and the log).
 */
const db = supabase as any;
const MODULE_CHANNEL: Record<string, Channel> = {
  website: "website", seo: "seo", "ai-visibility": "seo", "social-media": "social", ads: "ads",
  "landing-pages": "landing", funnels: "email", "market-research": "research", gbp: "gbp", linkedin: "linkedin",
};

export function ModuleCompliancePanel({ module, title, defaultOpen = false }: { module: string; title: string; defaultOpen?: boolean }) {
  const scope = getAccountScope();
  const [open, setOpen] = useState(defaultOpen);
  const [clients, setClients] = useState<{ id: string; business_name: string; firm_type: string | null }[]>([]);
  const [clientId, setClientId] = useState<string>("");

  useEffect(() => {
    if (scope || !open || clients.length) return;
    db.from("clients").select("id, business_name, firm_type, status, is_demo").neq("status", "archived").order("business_name").limit(500)
      .then(({ data }: any) => setClients(((data || []) as any[]).filter((c) => !c.is_demo && c.firm_type && c.firm_type !== "agency")));
  }, [scope, open, clients.length]);

  const cid = scope?.clientId || clientId || null;
  const firmType = scope?.firmType || clients.find((c) => c.id === clientId)?.firm_type || null;
  const firmName = scope?.name || clients.find((c) => c.id === clientId)?.business_name || null;
  const guideLink = scope ? null : "/admin/growth-advisor/compliance";

  return (
    <div className="my-6 rounded-2xl border border-red-400/25 bg-red-500/[0.04]">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full flex items-center gap-3 px-4 py-3 text-left">
        <ShieldCheck className="h-5 w-5 text-red-300 shrink-0" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-white">Compliance check · {title}</span>
          <span className="block text-[11px] text-white/55">Check any post, ad, page, email or review reply against SEC, FINRA, state, FTC and insurance rules before it goes out. Anything not allowed is blocked.</span>
        </span>
        <ChevronDown className={`ml-auto h-4 w-4 text-white/50 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-2">
          {!scope && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-white/55">Checking for</span>
              <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-white">
                <option value="">No specific client (pick firm type below)</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.business_name}</option>)}
              </select>
              {guideLink && <Link to={guideLink} className="ml-auto text-sky-300 hover:underline">Open the full compliance guide</Link>}
            </div>
          )}
          <ComplianceChecker key={cid || "none"} module={module} clientId={cid} firmType={firmType} firmName={firmName}
            defaultChannel={MODULE_CHANNEL[module] || "other"} title={title} />
        </div>
      )}
    </div>
  );
}
