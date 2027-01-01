// Dec 31 2026 (Niko): "a toggle for dialing with RingCentral or iPhone that you click". Two buttons next to
// "Call with": RingCentral (the RingCentral app) or Phone (the phone's own Phone app — your cell on an iPhone).
// The pick is remembered on this device (deviceCallApp in src/lib/callApp.ts); a device that never picked uses the
// firm's setting on a computer and the phone's own app on a phone. Applied at once by the dial guard.
import { useEffect, useState } from "react";
import { Phone } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { deviceCallApp, effectiveCallApp, isMobileUA, setDeviceCallApp, type CallApp } from "@/lib/callApp";
import { guardSetCallApp } from "@/lib/firmDialGuard";

const db = supabase as any;
export default function CallAppPicker() {
  const scope = getAccountScope();
  const [app, setApp] = useState<CallApp | null>(null);
  const mobile = typeof navigator !== "undefined" && isMobileUA(navigator.userAgent);
  useEffect(() => {
    if (!scope) return;
    db.from("firm_compliance_settings").select("dialer_settings").maybeSingle().then(({ data }: any) => {
      setApp(effectiveCallApp(data?.dialer_settings?.call_app === "ringcentral" ? "ringcentral" : "phone", deviceCallApp(), mobile));
    });
    const on = () => setApp(deviceCallApp());
    window.addEventListener("nl-call-app", on);
    return () => window.removeEventListener("nl-call-app", on);
  }, [scope?.clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!scope || !app) return null;
  const pick = (v: CallApp) => {
    if (v === app) return;
    setDeviceCallApp(v); setApp(v); guardSetCallApp(v);
    toast.success(v === "ringcentral" ? "Calls on this device open in RingCentral" : `Calls on this device open in your ${mobile ? "phone's Phone app" : "computer's calling app"}`);
  };
  const btn = (v: CallApp, label: string) => (
    <button type="button" onClick={() => pick(v)} aria-pressed={app === v}
      className={`h-6 rounded px-2 text-[11px] font-semibold transition ${app === v ? "bg-sky-500/35 text-white ring-1 ring-sky-300/60" : "text-white/60 hover:text-white"}`}>{label}</button>
  );
  return (
    <div className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/15 pl-2 pr-1 text-xs text-white/75" title="Remembered on this device">
      <Phone className="h-3.5 w-3.5" /> Call with
      <span data-no-backing className="inline-flex items-center gap-0.5 p-0.5">
        {btn("ringcentral", "RingCentral")}
        {btn("phone", mobile ? "My cell" : "Phone")}
      </span>
    </div>
  );
}
