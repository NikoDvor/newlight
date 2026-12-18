// Inside a firm account (Dec 17 2026): what NewLight is doing on this service for the firm. Progress through the
// stages, work waiting for the firm's approval (approve or ask for changes; compliance signs off here), what was
// done lately and the monthly numbers. Read only apart from the approval (svc_client_decide).
import { ExampleRows } from "@/components/ui/ExampleRows";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, ExternalLink, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { OutreachModule } from "@/lib/outreachModules";
import { METRICS, change, currentStage, fmt, monthKey, monthLabel, prevMonth, type WorkItem, type MetricRow } from "@/lib/serviceOps";
import { clientDecide } from "@/lib/serviceData";

const db = supabase as any;
const card = "rounded-2xl border border-white/10 bg-white/[0.04]";

export default function FirmServicePanel({ m }: { m: OutreachModule }) {
  const [started, setStarted] = useState<boolean | null>(null);
  const [items, setItems] = useState<WorkItem[]>([]);
  const [metrics, setMetrics] = useState<MetricRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const accent = (a: number) => `hsla(${m.hue},90%,62%,${a})`;

  const load = useCallback(async () => {
    const since = prevMonth(prevMonth(monthKey(new Date())));
    const [{ data: s }, { data: w }, { data: mt }] = await Promise.all([
      db.from("svc_client_services").select("id").eq("module", m.slug).limit(1),
      db.from("svc_work_items").select("*").eq("module", m.slug).order("due_on", { ascending: true, nullsFirst: false }).limit(500),
      db.from("svc_metrics").select("client_id, module, metric, period, value").eq("module", m.slug).gte("period", since),
    ]);
    setStarted((s || []).length > 0); setItems(w || []); setMetrics((mt || []).map((r: any) => ({ ...r, value: Number(r.value) })));
  }, [m.slug]);
  useEffect(() => { load(); }, [load]);

  const decide = async (i: WorkItem, d: "approved" | "changes") => {
    setBusy(i.id);
    try { await clientDecide(i.id, d, d === "changes" ? note : undefined); toast.success(d === "approved" ? "Approved. NewLight takes it from here." : "Sent back to NewLight with your notes"); setAsking(null); setNote(""); await load(); }
    catch (e: any) { toast.error(e?.message || "Couldn't save"); } finally { setBusy(null); }
  };

  if (started === null) return null;
  if (!started) return <div className={`${card} mb-6 p-5 text-sm text-white/60`}>NewLight hasn't started {m.title} for your firm yet. It shows here as soon as it does.</div>;

  const waiting = items.filter((i) => i.approval_status === "pending" && i.status !== "done");
  const stage = currentStage(items, m.stages.length);
  const done = items.filter((i) => i.status === "done").sort((a, b) => String(b.done_at).localeCompare(String(a.done_at))).slice(0, 6);
  const next = items.filter((i) => i.status !== "done" && i.approval_status !== "pending").slice(0, 5);
  const now = monthKey(new Date());
  const cid = items[0]?.client_id || metrics[0]?.client_id || "";
  const shownMonth = METRICS[m.slug as keyof typeof METRICS].some((md) => change(metrics, cid, m.slug, md.k, now).now != null) ? now : prevMonth(now);

  return (
    <div className="mb-6 space-y-4">
      <div className={`${card} p-5`}>
        <p className="text-[11px] font-bold uppercase tracking-wider text-white/50">Where we are</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-4">
          {m.stages.map((s, i) => (
            <div key={s.title} className="rounded-xl border p-3" style={{ borderColor: i === stage ? accent(0.6) : "rgba(255,255,255,.08)", background: i < stage ? accent(0.12) : i === stage ? accent(0.08) : "transparent" }}>
              <p className="text-xs font-bold text-white">{i < stage ? "✓ " : ""}{i + 1}. {s.title}</p>
              <p className="mt-1 text-[11px] text-white/50">{s.body}</p>
            </div>
          ))}
        </div>
      </div>

      {waiting.length > 0 && (
        <div className={`${card} border-sky-400/30 p-5`}>
          <p className="text-sm font-bold text-white">Waiting for your approval · {waiting.length}</p>
          <p className="text-xs text-white/50">Nothing goes live until you (or your compliance lead) approve it.</p>
          <div className="mt-3 divide-y divide-white/[0.06]">
            {waiting.map((i) => (
              <div key={i.id} className="py-3">
                <p className="text-sm font-semibold text-white">{i.title}</p>
                {i.details && <p className="mt-1 whitespace-pre-line text-[13px] text-white/65">{i.details}</p>}
                {i.link_url && <a href={i.link_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-sky-300 hover:underline">Open it<ExternalLink className="h-3 w-3" /></a>}
                {asking === i.id ? (
                  <div className="mt-2 space-y-2">
                    <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should change?" className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none" />
                    <div className="flex gap-2">
                      <button disabled={busy === i.id || !note.trim()} onClick={() => decide(i, "changes")} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Send to NewLight</button>
                      <button onClick={() => { setAsking(null); setNote(""); }} className="text-xs text-white/50">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 flex gap-2">
                    <button disabled={busy === i.id} onClick={() => decide(i, "approved")} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"><CheckCircle2 className="h-3.5 w-3.5" />Approve</button>
                    <button onClick={() => setAsking(i.id)} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/5"><MessageSquare className="h-3.5 w-3.5" />Ask for changes</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className={`${card} p-5`}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-white/50">{monthLabel(shownMonth)}</p>
          <div className="mt-3 space-y-2">
            {METRICS[m.slug as keyof typeof METRICS].map((md) => {
              const c = change(metrics, cid, m.slug, md.k, shownMonth);
              return <div key={md.k} className="flex items-baseline justify-between gap-2"><span className="text-xs text-white/60">{md.l}</span><span className="text-sm font-bold text-white">{fmt(c.now, md.unit)}{c.delta != null && <span className={`ml-1 text-[11px] ${c.delta >= 0 ? "text-emerald-300" : "text-red-300"}`}>{c.delta >= 0 ? "▲" : "▼"}{fmt(Math.abs(c.delta), md.unit)}</span>}</span></div>;
            })}
          </div>
        </div>
        <div className={`${card} p-5`}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-white/50">Coming up</p>
          <ul className="mt-3 space-y-2">{next.length ? next.map((i) => <li key={i.id} className="flex gap-2 text-[13px] text-white/75"><Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/35" /><span>{i.title}{i.due_on && <span className="text-white/40"> · {new Date(i.due_on + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>}</span></li>) : <li><ExampleRows note="Nothing scheduled. Upcoming work shows like this:" rows={[{ primary: "December LinkedIn posts for your approval", meta: "Due Dec 20" }]} /></li>}</ul>
        </div>
        <div className={`${card} p-5`}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-white/50">Done lately</p>
          <ul className="mt-3 space-y-2">{done.length ? done.map((i) => <li key={i.id} className="flex gap-2 text-[13px] text-white/75"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />{i.title}</li>) : <li><ExampleRows note="Nothing finished yet. Finished work shows like this:" rows={[{ primary: "Google Business Profile verified", meta: "Done" }]} /></li>}</ul>
        </div>
      </div>
    </div>
  );
}
