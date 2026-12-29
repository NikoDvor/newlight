// "Start dialing" guide (Dec 29 2026, Niko): a small button on the firm Dialer that opens the steps between the
// firm and its first call, with live checkmarks and who does each. Steps and wording: src/lib/dialReady.ts.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Circle, Rocket } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { voiceStatus } from "@/lib/softphone";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { canStartDialing, dialSteps, dncOk, type DialStep } from "@/lib/dialReady";
import { toast } from "sonner";

export function FirmDialReady({ leadCount }: { leadCount: number }) {
  const scope = getAccountScope();
  const navigate = useNavigate();
  const { isAdmin } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<DialStep[] | null>(null);
  const [ver, setVer] = useState(0);

  useEffect(() => {
    if (!scope?.clientId) return;
    let live = true;
    const db = supabase as any;
    (async () => {
      const [voice, { data: cs }, { count: wording }] = await Promise.all([
        voiceStatus(scope.clientId).catch(() => ({ ready: false })),
        db.from("firm_compliance_settings").select("*").eq("client_id", scope.clientId).maybeSingle(),
        db.from("firm_marketing_approvals").select("id", { count: "exact", head: true }).eq("status", "approved").eq("in_library", true),
      ]);
      const ds = cs?.dialer_settings || {};
      const texting = ds.texting?.status || cs?.a2p_status || null;
      if (!live) return;
      setSteps(dialSteps({
        numberReady: !!voice?.ready, callerId: (voice as any)?.caller_id || null,
        registryOn: ds.caller_registry_on || null,
        dncOk: dncOk(cs?.dnc_registry_checked_on, cs?.calls_businesses_only),
        leads: leadCount, wording: wording || 0,
        a2p: texting, texts: !!texting || ds.texting_wanted === true,
        firmType: scope.firmType || null,
      }));
    })().catch(() => { if (live) setSteps(null); });
    return () => { live = false; };
  }, [scope?.clientId, leadCount, ver]);

  if (!scope?.clientId) return null;
  const ready = steps ? canStartDialing(steps) : false;
  const left = steps ? steps.filter((s) => !s.done && !s.optional).length : 0;

  const markRegistered = async () => {
    const db = supabase as any;
    const { data: cs } = await db.from("firm_compliance_settings").select("dialer_settings").eq("client_id", scope.clientId).maybeSingle();
    const next = { ...(cs?.dialer_settings || {}), caller_registry_on: new Date().toISOString().slice(0, 10) };
    const { error } = await db.from("firm_compliance_settings").update({ dialer_settings: next }).eq("client_id", scope.clientId);
    if (error) { toast.error(`Couldn't save: ${error.message}`); return; }
    toast.success("Marked as registered today");
    setVer((v) => v + 1);
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title="What has to happen before you can start dialing"
        className={`rounded-md border px-2 py-0.5 text-[11px] ${ready && !left ? "border-white/10 text-white/55" : "border-[hsla(197,100%,60%,.55)] text-[hsl(197,100%,72%)] animate-pulse"}`}>
        <Rocket className="mr-1 inline h-3 w-3" />Start dialing{steps && left > 0 ? ` · ${left} left` : ""}
      </button>
      {open && (
        <Dialog open onOpenChange={(v) => !v && setOpen(false)}>
          <DialogContent className="max-h-[85dvh] max-w-lg overflow-y-auto border-white/10 bg-[hsl(215,45%,9%)] text-white">
            <DialogHeader><DialogTitle>Start dialing</DialogTitle></DialogHeader>
            <p className="text-[13px] text-white/65">
              {ready ? "You can call now. The steps still open make calling better, and your marketing team is on them." : "Here's what happens before your first call. Most of it your marketing team does for you."}
            </p>
            {!steps && <p className="py-6 text-center text-sm text-white/45">Checking…</p>}
            <ol className="mt-2 space-y-2">
              {(steps || []).map((s, i) => (
                <li key={s.k} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <div className="flex items-start gap-2.5">
                    {s.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(142,72%,55%)]" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-white/35" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold">{i + 1}. {s.title}{s.optional && <span className="ml-1 font-normal text-white/40">(optional)</span>}</p>
                      <p className="mt-0.5 text-[12px] text-white/60">{s.why}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${s.who === "You" ? "bg-[hsla(38,95%,60%,.15)] text-[hsl(38,95%,70%)]" : "bg-white/[0.06] text-white/55"}`}>{s.who === "You" ? "Your step" : "Your marketing team does this"}</span>
                        {s.to && !s.done && <button type="button" onClick={() => { setOpen(false); navigate(s.to!); }} className="text-[11px] text-[hsl(197,100%,70%)] hover:underline">Open</button>}
                        {isAdmin && s.k === "registry" && !s.done && <button type="button" onClick={markRegistered} className="text-[11px] text-[hsl(197,100%,70%)] hover:underline">Mark registered today (staff)</button>}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
