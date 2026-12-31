// Dec 31 2026 (Niko): which app phone numbers open in for this firm — the phone's default, or RingCentral
// (firm_compliance_settings.dialer_settings.call_app). Applied by the dial guard to every call link in the account.
import { useEffect, useState } from "react";
import { Phone } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { CALL_APPS, type CallApp } from "@/lib/callApp";
import { guardSetCallApp } from "@/lib/firmDialGuard";

const db = supabase as any;
export default function CallAppPicker() {
  const scope = getAccountScope();
  const [app, setApp] = useState<CallApp | null>(null);
  const [settings, setSettings] = useState<any>(null);
  useEffect(() => {
    if (!scope) return;
    db.from("firm_compliance_settings").select("dialer_settings").maybeSingle().then(({ data }: any) => {
      setSettings(data?.dialer_settings || {}); setApp(data?.dialer_settings?.call_app === "ringcentral" ? "ringcentral" : "phone");
    });
  }, [scope?.clientId]);
  if (!scope || !app) return null;
  const pick = async (v: CallApp) => {
    const next = { ...(settings || {}), call_app: v };
    const { error } = await db.from("firm_compliance_settings").update({ dialer_settings: next }).eq("client_id", scope.clientId);
    if (error) { toast.error("Couldn't change the calling app", { description: error.message }); return; }
    setSettings(next); setApp(v); guardSetCallApp(v);
    toast.success(v === "ringcentral" ? "Calls now open in RingCentral" : "Calls now open in your phone's default app");
  };
  return (
    <label className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/15 px-2 text-xs text-white/75" title={CALL_APPS.find((c) => c.k === app)?.help}>
      <Phone className="h-3.5 w-3.5" /> Call with
      <select value={app} onChange={(e) => pick(e.target.value as CallApp)} className="bg-transparent text-xs font-semibold text-white outline-none">
        {CALL_APPS.map((c) => <option key={c.k} value={c.k} className="bg-[hsl(220,35%,12%)]">{c.l}</option>)}
      </select>
    </label>
  );
}
