import { getAccountScope } from "@/lib/accountScope";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, ClipboardCopy, FileBarChart2, Loader2, Printer, RefreshCw, Send, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ExampleRows } from "@/components/ui/ExampleRows";
import { loadReport, reportEmailText, type Report, type ReportKpi } from "@/lib/clientReport";
import { monthKey, prevMonth, monthLabel } from "@/lib/serviceOps";

/**
 * Monthly client report (Dec 17 2026): real numbers for one client and month, printable to PDF and copyable as an
 * email. Used in AI Growth Advisor → Reports (any live client) and on the client's own Report page.
 */
const card = "rounded-2xl border border-white/10 bg-white/[0.03] p-4";
const fmt = (v: number | null, u: ReportKpi["unit"]) => v == null ? "—" : u === "$" ? `$${Math.round(v).toLocaleString()}` : u === "%" ? `${v}%` : Math.round(v).toLocaleString();

function Delta({ k }: { k: ReportKpi }) {
  if (k.value == null || k.prev == null || k.prev === 0) return <span className="text-[11px] text-white/35">{k.prev == null ? "first month" : ""}</span>;
  const pct = Math.round(((k.value - k.prev) / k.prev) * 100);
  const good = k.lowerIsBetter ? pct <= 0 : pct >= 0;
  const I = pct >= 0 ? ArrowUpRight : ArrowDownRight;
  return <span className={`text-[11px] inline-flex items-center ${good ? "text-emerald-300" : "text-red-300"}`}><I className="h-3 w-3" />{Math.abs(pct)}% vs last month</span>;
}

export interface ReportClient { id: string; name: string; services: string[]; guaranteeStart: string | null; initialFee: number | null }

export function MonthlyReport({ clients, fixedClientId }: { clients: ReportClient[]; fixedClientId?: string }) {
  const months = useMemo(() => { const out: string[] = []; let m = monthKey(new Date()); for (let i = 0; i < 12; i++) { out.push(m); m = prevMonth(m); } return out; }, []);
  const [clientId, setClientId] = useState(fixedClientId || clients[0]?.id || "");
  const [month, setMonth] = useState(prevMonth(monthKey(new Date())));
  const [r, setR] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const [pulling, setPulling] = useState(false);
  const client = clients.find((c) => c.id === (fixedClientId || clientId));

  useEffect(() => {
    if (!client) { setR(null); return; }
    setBusy(true);
    loadReport({ clientId: client.id, clientName: client.name, month, services: client.services, guaranteeStart: client.guaranteeStart, initialFee: client.initialFee })
      .then(setR).catch(() => toast.error("Couldn't load the report")).finally(() => setBusy(false));
  }, [client?.id, month, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Pulls fresh Search Console data for this client now (no nightly job), then rebuilds the report. */
  const pull = async () => {
    if (!client) return;
    setPulling(true);
    const { data, error } = await supabase.functions.invoke("gsc-data-sync", { body: { client_id: client.id } });
    setPulling(false);
    if (error || (data as any)?.error) toast.error(`Search Console didn't refresh: ${(data as any)?.error || "not connected for this client"}`);
    else toast.success(`Search Console refreshed (${(data as any)?.keywords_updated ?? 0} keywords)`);
    setTick((t) => t + 1);
  };
  // Dec 18 2026: Jordan reviews, then sends it to the client's owner email from team@newlightgen.com.
  const [sent, setSent] = useState<{ at: string; to: string } | null>(null);
  const [sending, setSending] = useState(false);
  const staff = !getAccountScope();
  useEffect(() => {
    setSent(null);
    if (!client || !staff) return;
    const [y, m] = month.split("-").map(Number);
    (supabase as any).from("client_reports").select("report_data, created_at").eq("client_id", client.id).eq("report_type", "monthly").eq("status", "sent")
      .eq("period_start", new Date(Date.UTC(y, m - 1, 1)).toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle()
      .then(({ data }: any) => data && setSent({ at: data.report_data?.sent_at || data.created_at, to: data.report_data?.to || "" }));
  }, [client?.id, month, staff]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    if (!r || !client) return;
    const note = window.prompt(`Send the ${monthLabel(month)} report to ${client.name}'s owner email.\n\nAdd a short personal note at the top? (optional)`, "");
    if (note === null) return;
    setSending(true);
    const { data, error } = await supabase.functions.invoke("client-report-send", { body: { client_id: client.id, month, text: reportEmailText(r), note } });
    setSending(false);
    if (error || !(data as any)?.ok) return toast.error((data as any)?.error || "Couldn't send the report");
    setSent({ at: new Date().toISOString(), to: (data as any).to });
    toast.success(`Sent to ${(data as any).to}`);
  };
  const copy = async () => { if (r) { await navigator.clipboard.writeText(reportEmailText(r)).catch(() => {}); toast.success("Email text copied"); } };

  return (
    <div className="space-y-4 print:text-black">
      <div className={`${card} flex flex-wrap items-end gap-3 print:hidden`}>
        <div>
          <h2 className="text-xl font-semibold text-white inline-flex items-center gap-2"><FileBarChart2 className="h-5 w-5" />Monthly report</h2>
          <p className="text-sm text-white/60">Real numbers only: tracked website visits and leads, Search Console rankings, AI answers, results the team entered and work finished.</p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          {!fixedClientId && (
            <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white">
              {!clients.length && <option value="">No live clients yet</option>}
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <select value={month} onChange={(e) => setMonth(e.target.value)} className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white">
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
          {!getAccountScope() && <button type="button" onClick={pull} disabled={!client || pulling} className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40">{pulling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}Refresh from Google</button>}
          <button type="button" onClick={copy} disabled={!r} className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"><ClipboardCopy className="h-3.5 w-3.5" />Copy as email</button>
          {staff && (sent
            ? <span className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-200 text-xs font-semibold" title={sent.to}>Sent {new Date(sent.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
            : <button type="button" onClick={send} disabled={!r || sending || !client} className="px-3 py-1.5 rounded-lg bg-[hsl(211,96%,55%)] hover:opacity-90 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40">{sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}Send to client</button>)}
          <button type="button" onClick={() => window.print()} disabled={!r} className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"><Printer className="h-3.5 w-3.5" />Print / PDF</button>
        </div>
      </div>

      {!client && (
        <div className={card}>
          <ExampleRows note="No live clients yet. Each client's report shows like this:" rows={[
            { primary: "Website visitors 1,240 · leads 31 · meetings booked 9", secondary: "Pipeline generated $186,000 · cost per booked meeting $92", meta: "Nov 2026" },
            { primary: "\"retirement planner austin\" climbed to #4 (+5)", secondary: "Named in 6 of 20 AI-assistant answers checked", meta: "Highlight" },
            { primary: "90-day return: Day 64 of 90 · 82% of the return", secondary: "On track", meta: "Guarantee" },
          ]} />
        </div>
      )}
      {client && busy && <div className={`${card} text-sm text-white/60 inline-flex items-center gap-2`}><Loader2 className="h-4 w-4 animate-spin" />Building the report…</div>}

      {client && r && !busy && (
        <>
          <div className={card}>
            <p className="text-[11px] uppercase tracking-wider text-white/45">Results report</p>
            <h3 className="text-2xl font-semibold text-white">{r.title}</h3>
            {r.empty && <p className="text-sm text-amber-200/90 mt-2">No data for this month yet. Numbers appear as the tracker, Search Console and the team's entries come in.</p>}
            {r.highlights.length > 0 && (
              <ul className="mt-3 space-y-1">{r.highlights.map((h) => <li key={h} className="text-sm text-white/85 inline-flex items-start gap-2 w-full"><Sparkles className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />{h}</li>)}</ul>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {r.kpis.map((k) => (
              <div key={k.k} className={card}>
                <p className="text-[11px] text-white/55">{k.label}</p>
                <p className="text-2xl font-bold text-white tabular-nums">{fmt(k.value, k.unit)}</p>
                <Delta k={k} />
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-3">
            <div className={card}>
              <p className="text-sm font-semibold text-white mb-2">90-day return</p>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden"><div className={`h-full ${r.guarantee.state === "behind" ? "bg-red-400" : "bg-emerald-400"}`} style={{ width: `${Math.min(100, r.guarantee.pct)}%` }} /></div>
              <p className="text-xs text-white/70 mt-2">{r.guarantee.label}</p>
              {r.guarantee.target > 0 && <p className="text-[11px] text-white/45">${Math.round(r.guarantee.generated).toLocaleString()} generated of ${Math.round(r.guarantee.target).toLocaleString()}</p>}
            </div>
            <div className={card}>
              <p className="text-sm font-semibold text-white mb-2">Where visitors came from</p>
              {r.channels.length ? (
                <div className="space-y-1.5">{(() => { const max = Math.max(...r.channels.map((c) => c.visits), 1); return r.channels.map((c) => (
                  <div key={c.channel}>
                    <div className="flex justify-between text-xs text-white/75"><span>{c.channel}</span><span className="tabular-nums">{c.visits} visitors · {c.leads} leads</span></div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full bg-sky-400" style={{ width: `${(c.visits / max) * 100}%` }} /></div>
                  </div>)); })()}</div>
              ) : <ExampleRows note="Appears once the NewLight tracker is on their site:" rows={[{ primary: "Google search", secondary: "48% of visitors", meta: "410" }]} />}
            </div>
            <div className={card}>
              <p className="text-sm font-semibold text-white mb-2">Top search rankings</p>
              {r.topKeywords.length ? (
                <table className="w-full text-xs"><tbody>{r.topKeywords.map((k) => (
                  <tr key={k.keyword} className="border-t border-white/5"><td className="py-1 text-white/80">{k.keyword}</td><td className="py-1 text-right tabular-nums text-white">#{k.position}</td>
                    <td className={`py-1 pl-2 text-right tabular-nums ${(k.change || 0) > 0 ? "text-emerald-300" : (k.change || 0) < 0 ? "text-red-300" : "text-white/40"}`}>{k.change ? (k.change > 0 ? `+${k.change}` : k.change) : "—"}</td>
                    <td className="py-1 pl-2 text-right tabular-nums text-white/50">{k.clicks} clicks</td></tr>))}</tbody></table>
              ) : <ExampleRows note="Appears once Search Console is connected (syncs nightly):" rows={[{ primary: "retirement planner near me", secondary: "#4 · +3 · 22 clicks", meta: "Ranking" }]} />}
            </div>
            <div className={card}>
              <p className="text-sm font-semibold text-white mb-2">AI assistant answers</p>
              {r.ai.checks ? (
                <p className="text-sm text-white/80">Named in <b className="text-white">{r.ai.cited}</b> of {r.ai.checks} answers checked ({r.ai.share}%) across ChatGPT, Gemini and others.</p>
              ) : <ExampleRows note="Weekly AI visibility checks show here:" rows={[{ primary: "Named in 6 of 20 answers", secondary: "30% share", meta: "Weekly" }]} />}
              <p className="text-[11px] text-white/45 mt-3">Compliance checks run this month: {r.compliance.checks}{r.compliance.blocked ? ` (${r.compliance.blocked} blocked and fixed before use)` : ""}</p>
            </div>
          </div>

          {r.modules.length > 0 && (
            <div className={card}>
              <p className="text-sm font-semibold text-white mb-2">By service</p>
              <div className="grid md:grid-cols-2 gap-x-6 gap-y-3">
                {r.modules.map((m) => (
                  <div key={m.slug}>
                    <p className="text-xs font-semibold text-white/80">{m.title}</p>
                    {m.rows.map((k) => <div key={k.k} className="flex justify-between text-xs text-white/65 border-t border-white/5 py-1"><span>{k.label}</span><span className="tabular-nums text-white">{fmt(k.value, k.unit)} <Delta k={k} /></span></div>)}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className={card}>
            <p className="text-sm font-semibold text-white mb-2">Work finished in {r.period}</p>
            {r.work.length ? <ul className="space-y-1">{r.work.map((w, i) => <li key={i} className="flex justify-between text-xs text-white/75 border-t border-white/5 py-1"><span>{w.title}</span><span className="text-white/45">{w.module} · {new Date(w.date).toLocaleDateString()}</span></li>)}</ul>
              : <ExampleRows note="Nothing marked done this month. Finished work lists like this:" rows={[{ primary: "Published 4 LinkedIn posts", secondary: "Social Media", meta: "Nov 18" }]} />}
          </div>
          <p className="text-[11px] text-white/40">Figures come from tracked website activity, connected Google accounts and results entered by the NewLight team. Past results don't guarantee future results.</p>
        </>
      )}
    </div>
  );
}
