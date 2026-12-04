import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { toast } from "sonner";

type Req = { id: string; choices: number[] };

/** Shows "Someone is trying to sign in. Tap the number shown on the other screen." to a signed-in device. */
export function RecoveryApprovalPrompt() {
  const { user } = useWorkspace();
  const [req, setReq] = useState<Req | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await (supabase as any).rpc("nl_pending_recovery_requests");
      if (alive) setReq(data && data.length ? { id: data[0].id, choices: data[0].choices } : null);
    };
    check();
    const t = window.setInterval(check, 15000);
    const onVis = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { alive = false; window.clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [user?.id]);

  if (!user || !req) return null;

  const act = async (action: "approve" | "deny", choice?: number) => {
    setBusy(true);
    const { error } = await supabase.functions.invoke("account-recovery", { body: { action, request_id: req.id, choice } });
    setBusy(false);
    setReq(null);
    if (error) toast.error(action === "approve" ? "That number didn't match, so the request was cancelled." : "Couldn't update the request.");
    else toast.success(action === "approve" ? "Approved. The other device is signing in." : "Declined.");
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4" style={{ background: "rgba(2,6,14,.75)" }}>
      <div className="w-full max-w-sm rounded-2xl p-5 text-center space-y-4" style={{ background: "hsl(222,40%,9%)", border: "1px solid hsla(211,60%,45%,.4)" }}>
        <h2 className="text-base font-bold text-white">Someone is trying to sign in to your account</h2>
        <p className="text-sm text-white/65">Tap the number that is showing on the screen you're signing in on. If you aren't signing in, tap "It wasn't me."</p>
        <div className="flex justify-center gap-3">
          {req.choices.map((n) => (
            <button key={n} disabled={busy} onClick={() => act("approve", n)} className="h-14 w-20 rounded-xl text-2xl font-bold text-white border border-white/15 hover:bg-white/10 disabled:opacity-50">{n}</button>
          ))}
        </div>
        <button disabled={busy} onClick={() => act("deny")} className="text-sm text-red-400/80 hover:text-red-300">It wasn't me</button>
      </div>
    </div>
  );
}
