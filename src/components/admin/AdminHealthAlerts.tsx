// Dec 28 2026 (Niko): problems found by the daily 7 AM Eastern app check, pinned under the NewLight admin header.
// Click one for what happened, how to fix it and exactly what to ask Claude. "Mark fixed" closes it (resolved_at).
// Rules in src/lib/healthCheck.ts. NewLight admin portal only (AdminLayout).
import { useEffect, useState } from "react";
import { AlertTriangle, Copy, X, ExternalLink, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { HEALTH_PREFIX, readAlert, type HealthAlert } from "@/lib/healthCheck";
import { toast } from "sonner";

const db = supabase as any;

export function AdminHealthAlerts() {
  const [alerts, setAlerts] = useState<HealthAlert[]>([]);
  const [open, setOpen] = useState<HealthAlert | null>(null);
  const load = () => db.from("app_errors").select("id, message, stack, url, last_seen, count").like("fingerprint", `${HEALTH_PREFIX}%`).is("resolved_at", null).order("last_seen", { ascending: false }).limit(20)
    .then(({ data }: any) => setAlerts((data || []).map(readAlert).sort((a: HealthAlert, b: HealthAlert) => (a.severity === b.severity ? 0 : a.severity === "critical" ? -1 : 1))));
  useEffect(() => { load(); const t = setInterval(load, 5 * 60_000); return () => clearInterval(t); }, []);
  if (!alerts.length) return null;
  const top = alerts[0];
  const crit = top.severity === "critical";
  const fixed = async (a: HealthAlert) => {
    const { error } = await db.from("app_errors").update({ resolved_at: new Date().toISOString() }).eq("id", a.id);
    if (error) return toast.error("Couldn't close it");
    toast.success("Marked fixed"); setOpen(null); load();
  };
  return (
    <>
      <style>{`@keyframes nlHealthGlow{0%,50%,100%{box-shadow:0 0 0 0 hsla(0,90%,55%,0)}25%{box-shadow:0 0 16px 4px hsla(0,90%,55%,.85)}}`}</style>
      <button type="button" onClick={() => setOpen(top)} title="See what happened and how to fix it"
        className="sticky top-0 z-30 flex h-9 w-full shrink-0 items-center gap-2 bg-[hsl(0,78%,45%)] px-3 text-left text-xs leading-none text-white motion-reduce:!animate-none sm:px-6"
        style={{ animation: "nlHealthGlow 2s ease-in-out infinite" }}>
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="font-bold uppercase tracking-wider">{crit ? "Critical" : "Warning"}</span>
        <span className="min-w-0 truncate font-medium">{top.title}</span>
        {alerts.length > 1 && <span className="shrink-0 rounded-full bg-black/25 px-1.5 py-0.5 text-[10px]">+{alerts.length - 1}</span>}
        <span className="ml-auto shrink-0 font-semibold underline underline-offset-2">What to do</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-[300] flex items-start justify-center bg-black/60 p-4 pt-16" onClick={() => setOpen(null)}>
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[hsl(218,42%,9%)] p-5 text-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-2">
              <AlertTriangle className={`mt-0.5 h-5 w-5 shrink-0 ${open.severity === "critical" ? "text-red-400" : "text-amber-300"}`} />
              <div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-wider text-white/45">{open.severity === "critical" ? "Critical" : "Warning"} · found by the 7 AM app check · {new Date(open.seen).toLocaleString()}</p><p className="mt-0.5 text-base font-semibold">{open.title}</p></div>
              <button onClick={() => setOpen(null)} className="text-white/40 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            {open.what && <p className="mt-3 text-sm text-white/75">{open.what}</p>}
            {open.steps.length > 0 && (<><p className="mt-4 text-[11px] font-bold uppercase tracking-wider text-white/45">How to fix it</p>
              <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-white/85">{open.steps.map((s, i) => <li key={i}>{s}</li>)}</ol></>)}
            <p className="mt-4 text-[11px] font-bold uppercase tracking-wider text-white/45">What to ask Claude</p>
            <div className="mt-1 flex items-start gap-2 rounded-lg border border-white/10 bg-black/30 p-2.5 text-sm text-white/85">
              <span className="flex-1">{open.ask}</span>
              <button title="Copy" onClick={() => { navigator.clipboard?.writeText(open.ask); toast.success("Copied — paste it to Claude"); }} className="text-white/50 hover:text-white"><Copy className="h-4 w-4" /></button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {open.link && <a href={open.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/15"><ExternalLink className="h-3.5 w-3.5" /> Open it</a>}
              <button onClick={() => fixed(open)} className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-black"><CheckCircle2 className="h-3.5 w-3.5" /> Mark fixed</button>
              {alerts.length > 1 && <button onClick={() => setOpen(alerts[(alerts.indexOf(open) + 1) % alerts.length])} className="rounded-md bg-white/10 px-3 py-1.5 text-xs font-semibold">Next problem ({alerts.length})</button>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
