import { useEffect, useState } from "react";
import { CheckCircle2, Circle, PackageOpen } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

/**
 * Asset hand-back (Dec 18 2026, Niko): when a client leaves, everything NewLight built or ran for them is handed back,
 * one tick at a time, so nothing stays locked in our accounts. Shown on a former client's file. Saved inside
 * svc_client_plan.tools under "_handback" (no logins or passwords, ever: access transfers happen in the tool itself).
 */
const db = supabase as any;
export const HANDBACK_ITEMS: { k: string; l: string; d: string }[] = [
  { k: "website", l: "Website and domain", d: "Transfer the domain (or DNS) and give them the site files or a full export." },
  { k: "gbp", l: "Google Business Profile", d: "Make them primary owner; remove NewLight once they confirm." },
  { k: "ads", l: "Ad accounts", d: "Google and Meta ad accounts transferred or their access made admin; billing moved to their card." },
  { k: "social", l: "LinkedIn and social pages", d: "Make them admin of every page we ran; remove our access." },
  { k: "analytics", l: "Search Console and analytics", d: "Their own owner access to Search Console and analytics." },
  { k: "tracking", l: "Tracking numbers and tracker", d: "Release or port the call-tracking numbers; remove the NewLight tracker from their site." },
  { k: "content", l: "Content library", d: "Export every approved post, page, ad and email we made for them." },
  { k: "data", l: "Their app data", d: "Export their leads, clients, meetings and documents from the Command Center." },
];
type State = Record<string, { done_at: string; by: string | null }>;

export function HandBack({ clientId }: { clientId: string }) {
  const [tools, setTools] = useState<any | null>(null);
  useEffect(() => { db.from("svc_client_plan").select("tools").eq("client_id", clientId).maybeSingle().then(({ data }: any) => setTools((data?.tools as any) || {})); }, [clientId]);
  if (!tools) return null;
  const state: State = tools._handback || {};
  const done = HANDBACK_ITEMS.filter((i) => state[i.k]).length;
  const toggle = async (k: string) => {
    const { data: u } = await supabase.auth.getUser();
    const nextState: State = { ...state };
    if (nextState[k]) delete nextState[k]; else nextState[k] = { done_at: new Date().toISOString(), by: u.user?.id || null };
    const next = { ...tools, _handback: nextState };
    setTools(next);
    const { error } = await db.from("svc_client_plan").upsert({ client_id: clientId, tools: next, updated_at: new Date().toISOString() }, { onConflict: "client_id" });
    if (error) toast.error(error.message);
  };
  return (
    <div className="rounded-2xl border border-amber-300/30 bg-amber-400/[0.05] p-4">
      <div className="mb-2 flex items-center gap-2">
        <PackageOpen className="h-4 w-4 text-amber-300" />
        <p className="flex-1 text-sm font-semibold text-white">Hand back to the client</p>
        <span className={`text-xs ${done === HANDBACK_ITEMS.length ? "text-emerald-300" : "text-white/55"}`}>{done} of {HANDBACK_ITEMS.length} done</span>
      </div>
      <p className="mb-3 text-xs text-white/55">Everything we built or ran goes back to them. Tick each one when it's done. Never put logins in here: transfer access inside each tool.</p>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {HANDBACK_ITEMS.map((i) => {
          const s = state[i.k];
          return (
            <button key={i.k} type="button" onClick={() => toggle(i.k)} className="flex items-start gap-2 rounded-lg border border-white/10 px-3 py-2 text-left hover:bg-white/[0.04]">
              {s ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-white/35" />}
              <span className="min-w-0">
                <span className={`block text-sm ${s ? "text-white/50 line-through" : "text-white"}`}>{i.l}</span>
                <span className="block text-[11px] text-white/45">{s ? `Done ${new Date(s.done_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : i.d}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
