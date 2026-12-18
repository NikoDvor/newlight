// The activation-meeting run sheet (Dec 17 2026), shown in Activation Meeting (4) after Activate and whenever an activated firm's
// Activation Meeting (4) is reopened. Steps come from runSheet() in src/lib/activationRunSheet.ts; live checks from
// firm_activation_status(), refreshed every 20 seconds while it's open. Ticks and notes are saved on the firm
// (activation_drafts, draft "firm-form-4-golive") so the meeting can be picked up later or by someone else.
import { ExistingTools } from "@/components/service/ExistingTools";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, CheckCircle2, Circle, Clock, MessageSquareQuote, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PHASES, runSheet, stepDone, totalMinutes, type ActivationFacts } from "@/lib/activationRunSheet";

const db = supabase as any;
const DRAFT = "firm-form-4-golive";

interface Saved { ticked: Record<string, boolean>; notes: Record<string, string>; started_at?: string; finished_at?: string }

export default function ActivationRunSheet({ clientId, firmName, ownerName, steps, insurance, waiting }: {
  clientId: string; firmName: string; ownerName: string; steps: number[]; insurance: boolean; waiting: string[];
}) {
  const navigate = useNavigate();
  const [facts, setFacts] = useState<ActivationFacts | null>(null);
  const [saved, setSaved] = useState<Saved>({ ticked: {}, notes: {} });
  const [rowId, setRowId] = useState<string | null>(null);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [saving, setSaving] = useState(false);
  const timer = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    const { data } = await db.rpc("firm_activation_status", { p_client_id: clientId });
    if (data) { setFacts(data as ActivationFacts); setCheckedAt(new Date()); }
  }, [clientId]);

  useEffect(() => {
    refresh();
    const t = window.setInterval(refresh, 20000);
    return () => window.clearInterval(t);
  }, [refresh]);

  useEffect(() => {
    (async () => {
      const { data } = await db.from("activation_drafts").select("id, form_data").eq("client_id", clientId).eq("draft_name", DRAFT).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (data) { setRowId(data.id); setSaved({ ticked: {}, notes: {}, ...(data.form_data || {}) }); }
    })();
  }, [clientId]);

  const persist = useCallback((next: Saved) => {
    setSaved(next);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      setSaving(true);
      const { data: { user } } = await supabase.auth.getUser();
      const payload = { client_id: clientId, draft_name: DRAFT, form_data: next, draft_status: next.finished_at ? "done" : "in_progress", created_by: user?.id };
      if (rowId) await db.from("activation_drafts").update({ ...payload, updated_at: new Date().toISOString() }).eq("id", rowId);
      else { const { data } = await db.from("activation_drafts").insert(payload).select("id").single(); if (data) setRowId(data.id); }
      setSaving(false);
    }, 600);
  }, [clientId, rowId]);

  const sheet = useMemo(() => runSheet({ firmName, ownerFirst: (ownerName || "").trim().split(/\s+/)[0], steps, insurance, waiting, facts }), [firmName, ownerName, steps, insurance, waiting, facts]);
  const done = sheet.filter((s) => stepDone(s, saved.ticked)).length;
  const pct = Math.round((done / Math.max(1, sheet.length)) * 100);

  const tick = (k: string) => persist({ ...saved, started_at: saved.started_at || new Date().toISOString(), ticked: { ...saved.ticked, [k]: !saved.ticked[k] } });
  const note = (k: string, v: string) => persist({ ...saved, started_at: saved.started_at || new Date().toISOString(), notes: { ...saved.notes, [k]: v } });
  const open = (to: string) => { try { sessionStorage.setItem("nl-firm-last", clientId); } catch { /* storage off */ } window.open(to, "_blank"); }; // a same-site new tab inherits the firm choice

  return (
    <div className="space-y-4 text-left">
      <div className="rounded-2xl border border-white/10 bg-[hsla(218,42%,10%,.75)] p-5 backdrop-blur-xl">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[hsl(197,92%,68%)]/80">Activation Meeting (4)</p>
        <h2 className="mt-1 text-xl font-bold text-white">Go live with {firmName}</h2>
        <p className="mt-1 text-sm text-white/55">Do these together on the call, in order. About {totalMinutes(sheet)} minutes. Green checks come from their account automatically; tick the rest yourself. Your ticks and notes save as you go.</p>
        <div className="mt-3 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${pct}%` }} /></div>
          <span className="text-xs font-semibold text-white/70">{done} of {sheet.length}</span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-white/40">
          <button onClick={refresh} className="inline-flex items-center gap-1 hover:text-white"><RefreshCw className="h-3 w-3" />Check their account now</button>
          {checkedAt && <span>Checked {checkedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · updates every 20 seconds</span>}
          {saving && <span>Saving…</span>}
        </div>
      </div>

      {PHASES.map((ph) => {
        const list = sheet.filter((s) => s.phase === ph.k);
        if (!list.length) return null;
        return (
          <div key={ph.k} className="space-y-2">
            <p className="px-1 text-xs font-bold uppercase tracking-wider text-white/60">{ph.l} <span className="font-normal normal-case tracking-normal text-white/35">· {ph.note}</span></p>
            {list.map((s, n) => {
              const ok = stepDone(s, saved.ticked);
              return (
                <div key={s.k} className={`rounded-2xl border p-4 ${ok ? "border-emerald-400/25 bg-emerald-400/[0.04]" : "border-white/10 bg-[hsla(218,42%,10%,.75)]"}`}>
                  <div className="flex items-start gap-3">
                    <button onClick={() => tick(s.k)} title={s.auto?.done ? "Done in their account" : ok ? "Untick" : "Mark done"} className="mt-0.5 shrink-0">
                      {ok ? <CheckCircle2 className="h-5 w-5 text-emerald-300" /> : <Circle className="h-5 w-5 text-white/30 hover:text-white/60" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={`text-sm font-semibold ${ok ? "text-white/70" : "text-white"}`}>{ph.k === "call" ? `${n + 1}. ` : ""}{s.title}</p>
                        <span className="inline-flex items-center gap-1 text-[10px] text-white/35"><Clock className="h-3 w-3" />{s.minutes} min</span>
                        {s.newlight && <span className="rounded border border-sky-400/30 px-1.5 py-0.5 text-[10px] text-sky-200">NewLight's job</span>}
                        {s.auto && <span className={`rounded px-1.5 py-0.5 text-[10px] ${s.auto.done ? "bg-emerald-400/15 text-emerald-200" : "bg-amber-400/10 text-amber-200"}`}>{s.auto.status}</span>}
                      </div>
                      {s.say && <p className="mt-2 flex gap-1.5 text-[13px] italic text-white/75"><MessageSquareQuote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/35" />{s.say}</p>}
                      <ul className="mt-2 space-y-1">{s.do.map((d) => <li key={d} className="text-[13px] leading-snug text-white/65">• {d}</li>)}</ul>
                      {s.k === "tools" && <div className="mt-3"><ExistingTools clientId={clientId} /></div>}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {s.link && <button onClick={() => open(s.link!.to)} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white/80 hover:bg-white/5">{s.link.label}<ArrowUpRight className="h-3 w-3" /></button>}
                        <input value={saved.notes[s.k] || ""} onChange={(e) => note(s.k, e.target.value)} placeholder="Note (who, when, what they said)"
                          className="min-w-[200px] flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[12px] text-white placeholder:text-white/25 outline-none focus:border-white/25" />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[hsla(218,42%,10%,.75)] p-4">
        <p className="text-sm text-white/60">{saved.finished_at ? `Meeting finished ${new Date(saved.finished_at).toLocaleString()}.` : done === sheet.length ? "Everything's done." : `${sheet.length - done} left. Anything not done stays on their checklist.`}</p>
        <div className="flex gap-2">
          {!saved.finished_at && <button onClick={() => persist({ ...saved, finished_at: new Date().toISOString() })} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700">Finish the meeting</button>}
          <button onClick={() => navigate("/admin/firm-workspaces")} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/80 hover:bg-white/5">Firm Workspaces</button>
        </div>
      </div>
    </div>
  );
}
