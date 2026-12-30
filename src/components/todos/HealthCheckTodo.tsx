// Dec 28 2026 (Niko): a live to-do at the top of the admin Growth Advisor list when this morning's 7 AM Eastern app
// check didn't run (or couldn't finish). Never stored; read from the check's heartbeat. NewLight admin only.
import { aiWords } from "@/lib/aiName";
import { useEffect, useState } from "react";
import { AlarmClockOff, Copy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { getAccountScope } from "@/lib/accountScope";
import { HEARTBEAT_KEY, readHeartbeat, checkState, RUN_NOW_PROMPT } from "@/lib/healthCheck";
import { toast } from "sonner";

export function HealthCheckTodo() {
  const { isAdmin } = useWorkspace();
  const [state, setState] = useState<"ok" | "missed" | "failed" | "waiting" | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!isAdmin || getAccountScope()) return;
    (supabase as any).from("nl_contractor_settings").select("value").eq("key", HEARTBEAT_KEY).maybeSingle()
      .then(({ data }: any) => { const hb = readHeartbeat(data?.value); setNote(hb.note); setState(checkState(new Date(), hb)); });
  }, [isAdmin]);
  if (state !== "missed" && state !== "failed") return null;
  return (
    <div className="mb-2 flex items-start gap-2 rounded-lg border border-red-400/40 bg-red-500/10 p-2.5 text-xs">
      <AlarmClockOff className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
      <div className="min-w-0 flex-1 text-white/85">
        <p className="font-semibold text-white">{state === "missed" ? "This morning's 7 AM app check didn't run" : "This morning's app check couldn't finish"}</p>
        <p className="mt-0.5 text-white/65">{state === "failed" && note ? `${aiWords(note)} ` : ""}Open NewLight's AI (Claude, in the NewLight project) and paste the line below. If it says Better Stack isn't connected, reconnect Better Stack in the AI's connector settings first.</p>
        <p className="mt-1 rounded bg-black/30 px-2 py-1 text-white/80">{RUN_NOW_PROMPT}</p>
      </div>
      <button title="Copy" onClick={() => { navigator.clipboard?.writeText(RUN_NOW_PROMPT); toast.success("Copied — paste it to NewLight's AI"); }} className="text-white/50 hover:text-white"><Copy className="h-4 w-4" /></button>
    </div>
  );
}
