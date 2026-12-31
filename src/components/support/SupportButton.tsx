// "Request a change" in the firm header (Dec 16 2026; reworked Dec 30 2026, Niko): anyone in a firm account sends
// NewLight what they want changed, removed, added, or what isn't working, with how urgent it is, and sees the replies.
// Firms can't edit their forms themselves, so this is how form edits reach us (FirmForms opens it pre-filled with the
// "nl-request-change" event). Rows live in public.support_requests (urgency, request_type, area); the
// zz_support_request_todo trigger puts each one on the firm's NewLight owner's AI Growth Advisor to-do list (red for
// Critical / Urgent) and Critical / Urgent e-mail NewLight at once; ops-alerts e-mails the rest within 15 minutes.
import { useCallback, useEffect, useState } from "react";
import { MessageSquarePlus, Send } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { BUILD_TAG } from "@/buildTag";
import { TeamContact } from "@/components/firm/TeamContact";

export const REQUEST_TYPES = [
  { k: "change", l: "Change something", kind: "request", ph: "What should change, and to what?" },
  { k: "remove", l: "Get rid of something", kind: "request", ph: "What should be removed?" },
  { k: "add", l: "Add something", kind: "request", ph: "What should be added, and where?" },
  { k: "broken", l: "Not working", kind: "problem", ph: "What happened, and what were you trying to do?" },
  { k: "question", l: "A question", kind: "question", ph: "What would you like to know?" },
  { k: "other", l: "Something else", kind: "request", ph: "Tell us what you need." },
] as const;
export const URGENCIES = [
  { k: "critical", l: "Critical", hint: "Blocking work right now", on: "border-red-400/70 bg-red-500/20 text-red-100" },
  { k: "urgent", l: "Urgent", hint: "Needed today", on: "border-orange-400/70 bg-orange-500/20 text-orange-100" },
  { k: "normal", l: "Normal", hint: "In the next few days", on: "border-sky-400/60 bg-sky-400/10 text-white" },
  { k: "low", l: "Low", hint: "Whenever you can", on: "border-white/40 bg-white/10 text-white" },
] as const;
const typeLabel = (k: string | null) => REQUEST_TYPES.find((t) => t.k === k)?.l || null;
const urgencyLabel = (k: string | null) => URGENCIES.find((t) => t.k === k)?.l || null;
interface Req { id: string; kind: string; message: string; status: string; reply: string | null; created_at: string; replied_at: string | null; urgency?: string | null; request_type?: string | null; area?: string | null }
/** Opens "Request a change" from anywhere, pre-filled (e.g. the Forms page). */
export function openRequestChange(detail: { area?: string; type?: string; text?: string } = {}) {
  window.dispatchEvent(new CustomEvent("nl-request-change", { detail }));
}
const pageName = () => (document.querySelector("main h1")?.textContent || document.title || location.pathname).trim().slice(0, 80);

export default function SupportButton() {
  const { user } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [rtype, setRtype] = useState<string>("change");
  const [urgency, setUrgency] = useState<string>("normal");
  const [area, setArea] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<Req[]>([]);
  const db = supabase as any;
  // support_requests isn't a firm table, so the scope passes it through; filter to my own rows.
  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await db.from("support_requests").select("id, kind, message, status, reply, created_at, replied_at, urgency, request_type, area").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10);
    setMine(data || []);
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) load(); }, [open, load]);
  // The bell opens Help when a reply comes in (FirmBell).
  useEffect(() => { const f = () => setOpen(true); window.addEventListener("nl-open-help", f); return () => window.removeEventListener("nl-open-help", f); }, []);
  useEffect(() => {
    const f = (e: Event) => {
      const d = ((e as CustomEvent).detail || {}) as { area?: string; type?: string; text?: string };
      setArea(d.area || pageName()); if (d.type) setRtype(d.type); if (d.text) setMsg(d.text); setOpen(true);
    };
    window.addEventListener("nl-request-change", f); return () => window.removeEventListener("nl-request-change", f);
  }, []);
  const openFresh = () => { setArea(pageName()); setOpen(true); };
  const unread = mine.some((r) => r.status === "answered");

  const send = async () => {
    if (!user || !msg.trim()) return;
    setBusy(true);
    const scope = getAccountScope();
    const { error } = await db.from("support_requests").insert({
      client_id: scope?.clientId || null, user_id: user.id, email: user.email, name: (user.user_metadata as any)?.full_name || null,
      kind: REQUEST_TYPES.find((t) => t.k === rtype)?.kind || "request", request_type: rtype, urgency, area: area.trim().slice(0, 120) || null,
      message: msg.trim().slice(0, 5000), page_url: location.pathname, build: BUILD_TAG,
    });
    setBusy(false);
    if (error) { toast.error("Couldn't send", { description: error.message }); return; }
    toast.success(urgency === "critical" || urgency === "urgent" ? "Sent as " + urgencyLabel(urgency) + ". Your marketing team was alerted right away." : "Sent. The reply shows up here under Request a change.");
    setMsg(""); setUrgency("normal"); load();
  };

  return (
    <>
      <button type="button" onClick={openFresh} aria-label="Request a change or get help"
        className="relative flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-white/70 hover:text-white">
        <MessageSquarePlus className="h-3.5 w-3.5" /><span className="hidden sm:inline">Request a change</span>
        {unread && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-emerald-400" />}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Request a change</DialogTitle></DialogHeader>
          <p className="-mt-2 text-xs text-white/55">Anything to change, get rid of, add, or that isn't working — your marketing team makes the change for you.</p>
          {getAccountScope() && <TeamContact clientId={getAccountScope()!.clientId} compact />}
          <div>
            <p className="mb-1 text-[11px] font-semibold text-white/60">What kind?</p>
            <div className="flex flex-wrap gap-2">
              {REQUEST_TYPES.map((k) => (
                <button key={k.k} type="button" onClick={() => setRtype(k.k)}
                  className={`rounded-full border px-3 py-1 text-xs ${rtype === k.k ? "border-sky-400/60 bg-sky-400/10 text-white" : "border-white/15 text-white/60"}`}>{k.l}</button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 text-[11px] font-semibold text-white/60">How urgent?</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {URGENCIES.map((u) => (
                <button key={u.k} type="button" onClick={() => setUrgency(u.k)}
                  className={`rounded-lg border px-2 py-1.5 text-left text-xs ${urgency === u.k ? u.on : "border-white/15 text-white/60"}`}>
                  <span className="block font-semibold">{u.l}</span><span className="block text-[10px] opacity-75">{u.hint}</span>
                </button>
              ))}
            </div>
          </div>
          <label className="block text-[11px] font-semibold text-white/60">Where in the app?
            <input value={area} onChange={(e) => setArea(e.target.value)} maxLength={120} placeholder="e.g. Forms → Booking questions"
              className="mt-1 w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-sm font-normal text-white placeholder:text-white/30" />
          </label>
          <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={5} maxLength={5000}
            placeholder={REQUEST_TYPES.find((t) => t.k === rtype)?.ph || "How can we help?"}
            className="w-full rounded-lg border border-white/10 bg-white/[0.04] p-3 text-sm text-white placeholder:text-white/30" />
          <p className="text-[11px] text-white/40">Don't include account numbers or Social Security numbers. We'll see which page you were on.</p>
          <button type="button" disabled={busy || !msg.trim()} onClick={send}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>
            <Send className="h-3.5 w-3.5" /> {busy ? "Sending…" : "Send"}
          </button>
          {mine.length > 0 && (
            <div className="mt-2 max-h-60 space-y-2 overflow-auto border-t border-white/10 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Your requests</p>
              {mine.map((r) => (
                <div key={r.id} className="rounded-lg border border-white/10 p-2.5 text-xs">
                  {(typeLabel(r.request_type || null) || r.area) && <p className="mb-1 text-[10px] font-semibold text-white/55">{[typeLabel(r.request_type || null), r.area, r.urgency && r.urgency !== "normal" ? urgencyLabel(r.urgency) : null].filter(Boolean).join(" · ")}</p>}
                  <p className="text-white/80 whitespace-pre-wrap">{r.message}</p>
                  <p className="mt-1 text-[10px] text-white/40">{new Date(r.created_at).toLocaleString()} · {r.status === "open" ? "Waiting on your marketing team" : r.status === "answered" ? "Answered" : "Done"}</p>
                  {r.reply && <p className="mt-2 rounded-md bg-sky-400/10 p-2 text-white/85 whitespace-pre-wrap"><span className="font-semibold">Reply: </span>{r.reply}</p>}
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
