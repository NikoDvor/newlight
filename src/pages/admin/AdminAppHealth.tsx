// Support & App Health (Dec 16 2026): firm messages to NewLight (answer, close) and the app's own errors
// (what broke, where, how often, which firm). New ones are also emailed to NewLight by the ops-alerts function.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, LifeBuoy, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { SafetyChecks } from "@/components/admin/SafetyChecks";
import { useWorkspace } from "@/contexts/WorkspaceContext";

const db = supabase as any;
const card = { background: "hsla(218,42%,10%,.6)" };
const ago = (iso: string) => {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`;
};
interface Req { urgency?: string | null; request_type?: string | null; area?: string | null; id: string; client_id: string | null; name: string | null; email: string | null; kind: string; message: string; page_url: string | null; status: string; reply: string | null; created_at: string }
interface Err { id: string; message: string; stack: string | null; url: string | null; build: string | null; client_id: string | null; count: number; first_seen: string; last_seen: string; resolved_at: string | null }

export default function AdminAppHealth() {
  const { user } = useWorkspace();
  const [tab, setTab] = useState<"support" | "errors">("support");
  const [reqs, setReqs] = useState<Req[] | null>(null);
  const [errs, setErrs] = useState<Err[] | null>(null);
  const [firms, setFirms] = useState<Record<string, string>>({});
  const [showClosed, setShowClosed] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [{ data: r }, { data: e }, { data: c }] = await Promise.all([
      db.from("support_requests").select("*").order("created_at", { ascending: false }).limit(300),
      db.from("app_errors").select("*").order("last_seen", { ascending: false }).limit(300),
      db.from("clients").select("id, business_name").not("firm_type", "is", null),
    ]);
    setReqs(r || []); setErrs(e || []);
    setFirms(Object.fromEntries((c || []).map((x: any) => [x.id, x.business_name])));
  }, []);
  useEffect(() => { load(); }, [load]);

  const openReqs = useMemo(() => (reqs || []).filter((r) => showClosed || r.status === "open"), [reqs, showClosed]);
  const openErrs = useMemo(() => (errs || []).filter((r) => showClosed || !r.resolved_at), [errs, showClosed]);

  const reply = async (r: Req) => {
    const text = (drafts[r.id] || "").trim();
    if (!text) return;
    const { error } = await db.from("support_requests").update({ reply: text, status: "answered", replied_by: user?.id, replied_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", r.id);
    if (error) toast.error(error.message); else { toast.success("Reply saved. They see it under Help in their account."); load(); }
  };
  const close = async (r: Req) => {
    const { error } = await db.from("support_requests").update({ status: "closed", updated_at: new Date().toISOString() }).eq("id", r.id);
    if (error) toast.error(error.message); else load();
  };
  const resolve = async (e: Err) => {
    const { error } = await db.from("app_errors").update({ resolved_at: e.resolved_at ? null : new Date().toISOString() }).eq("id", e.id);
    if (error) toast.error(error.message); else load();
  };

  const tabBtn = (k: "support" | "errors", label: string, n: number) => (
    <button onClick={() => setTab(k)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === k ? "bg-white/10 text-white" : "text-white/50 hover:text-white"}`}>
      {label} <span className="ml-1 rounded-full bg-white/10 px-1.5 text-[10px]">{n}</span>
    </button>
  );

  return (
    <div className="space-y-5">
      <NewLightHero title="Support & App Health" subtitle="Messages from firms, and anything that broke in the app or its backend. New ones are emailed to the team." />
      <SafetyChecks />
      <div className="flex flex-wrap items-center gap-2">
        {tabBtn("support", "Support", (reqs || []).filter((r) => r.status === "open").length)}
        {tabBtn("errors", "Errors", (errs || []).filter((r) => !r.resolved_at).length)}
        <label className="ml-auto flex items-center gap-1.5 text-xs text-white/50"><input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> Show closed</label>
        <button onClick={load} aria-label="Refresh" className="rounded-lg border border-white/10 p-1.5 text-white/60 hover:text-white"><RefreshCw className="h-3.5 w-3.5" /></button>
      </div>

      {tab === "support" && (
        reqs === null ? <p className="text-sm text-white/40">Loading…</p> : openReqs.length === 0 ? (
          <div className="rounded-2xl border border-white/10 p-6 text-center text-sm text-white/50" style={card}><LifeBuoy className="mx-auto mb-2 h-5 w-5" />No open messages.</div>
        ) : (
          <div className="space-y-3">
            {openReqs.map((r) => (
              <div key={r.id} className="rounded-2xl border border-white/10 p-4" style={card}>
                <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${r.kind === "problem" ? "bg-red-500/15 text-red-300" : r.kind === "request" ? "bg-amber-400/15 text-amber-200" : "bg-sky-400/15 text-sky-200"}`}>{r.kind}</span>
                  {r.urgency && r.urgency !== "normal" && <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${r.urgency === "critical" ? "bg-red-600/30 text-red-100" : r.urgency === "urgent" ? "bg-orange-500/25 text-orange-100" : "bg-white/10 text-white/60"}`}>{r.urgency}</span>}
                  {(r.request_type || r.area) && <span className="text-[11px] text-white/55">{[r.request_type, r.area].filter(Boolean).join(" · ")}</span>}
                  <span className="font-semibold text-white">{r.name || r.email}</span>
                  <span className="text-white/45">{r.client_id ? firms[r.client_id] || "Firm" : "NewLight"} · {ago(r.created_at)}{r.page_url ? ` · ${r.page_url}` : ""}</span>
                  <span className="ml-auto text-white/40">{r.status}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-white/85">{r.message}</p>
                {r.reply && <p className="mt-2 rounded-lg bg-sky-400/10 p-2 text-sm text-white/80 whitespace-pre-wrap">Reply: {r.reply}</p>}
                {r.status !== "closed" && (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <textarea rows={2} value={drafts[r.id] || ""} onChange={(e) => setDrafts({ ...drafts, [r.id]: e.target.value })} placeholder="Reply (they see it under Help)"
                      className="flex-1 rounded-lg border border-white/10 bg-white/[0.04] p-2 text-sm text-white" />
                    <div className="flex gap-2 sm:flex-col">
                      <button onClick={() => reply(r)} disabled={!(drafts[r.id] || "").trim()} className="rounded-lg bg-sky-500/80 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">Reply</button>
                      <button onClick={() => close(r)} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/70">Close</button>
                    </div>
                  </div>
                )}
                {r.email && <p className="mt-2 text-[11px] text-white/40">Email: {r.email}</p>}
              </div>
            ))}
          </div>
        )
      )}

      {tab === "errors" && (
        errs === null ? <p className="text-sm text-white/40">Loading…</p> : openErrs.length === 0 ? (
          <div className="rounded-2xl border border-white/10 p-6 text-center text-sm text-white/50" style={card}><CheckCircle2 className="mx-auto mb-2 h-5 w-5 text-emerald-400" />No open errors.</div>
        ) : (
          <div className="space-y-2">
            {openErrs.map((e) => (
              <div key={e.id} className="rounded-xl border border-white/10 p-3" style={card}>
                <button className="flex w-full items-start gap-2 text-left" onClick={() => setOpen(open === e.id ? null : e.id)}>
                  <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${e.resolved_at ? "text-white/30" : "text-amber-300"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm text-white">{e.message}</p>
                    <p className="text-[11px] text-white/45">{e.count}× · last {ago(e.last_seen)} · {e.url || "?"}{e.client_id ? ` · ${firms[e.client_id] || "firm"}` : ""}{e.build ? ` · build ${e.build}` : ""}</p>
                  </div>
                </button>
                {open === e.id && (
                  <div className="mt-2 space-y-2">
                    {e.stack && <pre className="max-h-60 overflow-auto rounded-lg bg-black/40 p-2 text-[10px] text-white/60">{e.stack}</pre>}
                    <button onClick={() => resolve(e)} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/70">{e.resolved_at ? "Reopen" : "Mark fixed"}</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}
