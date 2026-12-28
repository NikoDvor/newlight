// "Phone alerts" switch (Dec 28 2026, Niko · Day 4): turns on push notifications for this device, so new bell items
// (approvals waiting, alerts, replies) reach the phone right away. iPhone: works once the app is added to the
// Home Screen (iOS 16.4+). Keys and sending: push-send edge function; subscriptions in push_subscriptions.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BellRing } from "lucide-react";
import { toast } from "sonner";

const db = supabase as any;
const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const standalone = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone === true;
const keyBytes = (b64: string) => { const p = b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4); return Uint8Array.from(atob(p), (c) => c.charCodeAt(0)); };

export function PushToggle({ compact = false }: { compact?: boolean }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!supported()) { setOn(false); return; }
    navigator.serviceWorker.getRegistration().then(async (r) => setOn(!!(r && (await r.pushManager.getSubscription())) && Notification.permission === "granted")).catch(() => setOn(false));
  }, []);
  if (on === null) return null;
  const turnOn = async () => {
    if (!supported()) { toast.error(isIos() && !standalone() ? "On iPhone: tap Share → Add to Home Screen, open the app from there, then turn alerts on." : "This browser can't show alerts."); return; }
    setBusy(true);
    try {
      if ((await Notification.requestPermission()) !== "granted") { toast.error("Alerts are blocked. Allow notifications for this site in your settings."); return; }
      const reg = await navigator.serviceWorker.ready;
      const { data, error } = await db.functions.invoke("push-send", { body: { action: "key" } });
      if (error || !data?.publicKey) throw new Error(error?.message || "No key");
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(data.publicKey) });
      const j = sub.toJSON() as any;
      const { data: r2, error: e2 } = await db.functions.invoke("push-send", { body: { action: "subscribe", endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: navigator.userAgent.slice(0, 200) } });
      if (e2 || !r2?.ok) throw new Error(e2?.message || r2?.error || "Couldn't save");
      setOn(true);
      await db.functions.invoke("push-send", { body: { action: "test" } });
      toast.success("Alerts are on for this device");
    } catch (e) { toast.error(`Couldn't turn alerts on: ${(e as Error).message}`); } finally { setBusy(false); }
  };
  const turnOff = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && (await reg.pushManager.getSubscription());
      if (sub) { await db.functions.invoke("push-send", { body: { action: "unsubscribe", endpoint: sub.endpoint } }); await sub.unsubscribe(); }
      setOn(false); toast.success("Alerts are off for this device");
    } finally { setBusy(false); }
  };
  return (
    <button type="button" disabled={busy} onClick={on ? turnOff : turnOn}
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold disabled:opacity-50 ${on ? "border-emerald-400/40 text-emerald-300" : "border-white/15 text-white/75 hover:bg-white/5"}`}>
      <BellRing className="h-3 w-3" />{compact ? (on ? "On" : "Phone alerts") : on ? "Phone alerts on" : "Turn on phone alerts"}
    </button>
  );
}
