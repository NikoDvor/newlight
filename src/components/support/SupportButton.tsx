// "Help" in the firm header (Dec 16 2026): anyone in a firm account messages NewLight (a problem, a question,
// or a request) and sees NewLight's replies. Rows live in public.support_requests; NewLight answers at
// /admin/app-health and gets an email for each new one (ops-alerts).
import { useCallback, useEffect, useState } from "react";
import { LifeBuoy, Send } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { BUILD_TAG } from "@/buildTag";
import { TeamContact } from "@/components/firm/TeamContact";

const KINDS = [
  { k: "problem", l: "Something's broken" },
  { k: "question", l: "A question" },
  { k: "request", l: "A request" },
] as const;
interface Req { id: string; kind: string; message: string; status: string; reply: string | null; created_at: string; replied_at: string | null }

export default function SupportButton() {
  const { user } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<string>("question");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<Req[]>([]);
  const db = supabase as any;
  // support_requests isn't a firm table, so the scope passes it through; filter to my own rows.
  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await db.from("support_requests").select("id, kind, message, status, reply, created_at, replied_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10);
    setMine(data || []);
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) load(); }, [open, load]);
  // The bell opens Help when a reply comes in (FirmBell).
  useEffect(() => { const f = () => setOpen(true); window.addEventListener("nl-open-help", f); return () => window.removeEventListener("nl-open-help", f); }, []);
  const unread = mine.some((r) => r.status === "answered");

  const send = async () => {
    if (!user || !msg.trim()) return;
    setBusy(true);
    const scope = getAccountScope();
    const { error } = await db.from("support_requests").insert({
      client_id: scope?.clientId || null, user_id: user.id, email: user.email, name: (user.user_metadata as any)?.full_name || null,
      kind, message: msg.trim().slice(0, 5000), page_url: location.pathname, build: BUILD_TAG,
    });
    setBusy(false);
    if (error) { toast.error("Couldn't send", { description: error.message }); return; }
    toast.success("Sent to NewLight. Our reply shows up here under Help.");
    setMsg(""); load();
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Help and support"
        className="relative flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-white/70 hover:text-white">
        <LifeBuoy className="h-3.5 w-3.5" /><span className="hidden sm:inline">Help</span>
        {unread && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-emerald-400" />}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Message NewLight</DialogTitle></DialogHeader>
          {getAccountScope() && <TeamContact clientId={getAccountScope()!.clientId} compact />}
          <div className="flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <button key={k.k} type="button" onClick={() => setKind(k.k)}
                className={`rounded-full border px-3 py-1 text-xs ${kind === k.k ? "border-sky-400/60 bg-sky-400/10 text-white" : "border-white/15 text-white/60"}`}>{k.l}</button>
            ))}
          </div>
          <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={5} maxLength={5000}
            placeholder={kind === "problem" ? "What happened, and what were you trying to do?" : "How can we help?"}
            className="w-full rounded-lg border border-white/10 bg-white/[0.04] p-3 text-sm text-white placeholder:text-white/30" />
          <p className="text-[11px] text-white/40">Don't include account numbers or Social Security numbers. We'll see which page you were on.</p>
          <button type="button" disabled={busy || !msg.trim()} onClick={send}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>
            <Send className="h-3.5 w-3.5" /> {busy ? "Sending…" : "Send"}
          </button>
          {mine.length > 0 && (
            <div className="mt-2 max-h-60 space-y-2 overflow-auto border-t border-white/10 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Your messages</p>
              {mine.map((r) => (
                <div key={r.id} className="rounded-lg border border-white/10 p-2.5 text-xs">
                  <p className="text-white/80 whitespace-pre-wrap">{r.message}</p>
                  <p className="mt-1 text-[10px] text-white/40">{new Date(r.created_at).toLocaleString()} · {r.status === "open" ? "Waiting for NewLight" : r.status === "answered" ? "Answered" : "Closed"}</p>
                  {r.reply && <p className="mt-2 rounded-md bg-sky-400/10 p-2 text-white/85 whitespace-pre-wrap"><span className="font-semibold">NewLight: </span>{r.reply}</p>}
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
