import { useState } from "react";
import { AlertOctagon, ChevronDown, ClipboardCopy, Globe, Loader2, Printer, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { REGIMES, SEV_LABEL, regimeFor, type Regime, type Severity } from "@/lib/compliance/rules";
import { NOT_APPROVAL, contentHash, scanSite, siteReportText, type SiteScan } from "@/lib/compliance/scan";
import { ScanResultView } from "./ComplianceChecker";

/**
 * Website compliance scanner (Dec 17 2026): paste any firm's website; site-compliance-crawl reads up to 25 public
 * pages and every page runs through the compliance rules (scanSite). Works for clients' own sites (monthly re-scan)
 * and prospects' sites (a sales hook: "we found 7 Marketing Rule issues on your site"). Logged to compliance_scan_log.
 */
const db = supabase as any;
const SEV_CHIP: Record<Severity, string> = { block: "bg-red-500 text-white", fix: "bg-amber-400 text-black", review: "bg-sky-400 text-black" };
const scoreTone = (n: number) => (n >= 85 ? "text-emerald-300" : n >= 60 ? "text-amber-300" : "text-red-300");

export function SiteScanner({ clientId, firmType, defaultUrl = "" }: { clientId?: string | null; firmType?: string | null; defaultUrl?: string }) {
  const [url, setUrl] = useState(defaultUrl);
  const [regime, setRegime] = useState<Regime>(regimeFor(firmType));
  const [pagesMax, setPagesMax] = useState(15);
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState<SiteScan | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const run = async () => {
    if (!url.trim()) return toast.error("Type the website address");
    setBusy(true); setScan(null);
    try {
      const { data, error } = await supabase.functions.invoke("site-compliance-crawl", { body: { url: url.trim(), max_pages: pagesMax } });
      if (error || (data as any)?.error) { toast.error((data as any)?.error || error?.message || "Couldn't read that site"); return; }
      const d = data as any;
      const s = scanSite(d.site, d.pages || [], d.site_links || {}, regime);
      setScan(s);
      const worst = s.pages.find((p) => p.result?.verdict === "blocked");
      if (worst) setOpen(worst.url);
      const summary = siteReportText(s);
      db.from("compliance_scan_log").insert({
        client_id: clientId || null, module: "site-scan", channel: "website", regime, verdict: s.verdict, counts: s.counts,
        hits: [...s.siteHits, ...s.pages.flatMap((p) => (p.result?.hits || []).map((h) => ({ ...h, page: p.url })))].map(({ why, fix, ...h }: any) => h).slice(0, 500),
        content: summary.slice(0, 20000), content_hash: contentHash(summary), rules_version: s.pages.find((p) => p.result)?.result?.rulesVersion || "", title: `Website scan: ${d.host}`,
      }).then(() => {});
    } finally { setBusy(false); }
  };

  const copy = async () => { if (scan) { await navigator.clipboard.writeText(siteReportText(scan)).catch(() => {}); toast.success("Report copied"); } };
  const print = () => {
    if (!scan) return;
    const w = window.open("", "_blank");
    if (!w) return toast.error("Allow pop-ups to print the report");
    const esc = (t: string) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
    w.document.write(`<html><head><title>Website compliance scan</title><style>body{font:14px/1.5 system-ui;max-width:820px;margin:32px auto;color:#111}pre{white-space:pre-wrap;font:13px/1.5 system-ui}</style></head><body><pre>${esc(siteReportText(scan))}</pre></body></html>`);
    w.document.close(); w.focus(); w.print();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
        <div>
          <h2 className="text-xl font-semibold text-white inline-flex items-center gap-2"><Globe className="h-5 w-5" />Scan a website</h2>
          <p className="text-sm text-white/60 mt-1">Reads up to 25 public pages of any firm's website and checks every one against the same SEC, FINRA, state, FTC and insurance rules. Use it on a client's site every month, or on a prospect's site before a call.</p>
        </div>
        <div className="grid sm:grid-cols-[1fr_200px_120px] gap-2">
          <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && run()} placeholder="examplewealth.com"
            className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/30" />
          <select value={regime} onChange={(e) => setRegime(e.target.value as Regime)} className="bg-white/5 border border-white/10 rounded-lg px-2 py-2 text-xs text-white">
            {REGIMES.map((r) => <option key={r.k} value={r.k}>{r.l}</option>)}
          </select>
          <select value={pagesMax} onChange={(e) => setPagesMax(Number(e.target.value))} className="bg-white/5 border border-white/10 rounded-lg px-2 py-2 text-xs text-white">
            {[5, 10, 15, 25].map((n) => <option key={n} value={n}>{n} pages</option>)}
          </select>
        </div>
        <button type="button" onClick={run} disabled={busy} className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}{busy ? "Reading the site… (up to a minute)" : "Scan website"}
        </button>
      </div>

      {!scan && !busy && (
        <div className="rounded-2xl border border-dashed border-white/15 p-4 opacity-60 select-none">
          <p className="text-[11px] text-white/45 mb-2">A scan looks like this <span className="rounded bg-white/10 px-1 text-[9px] uppercase">Example</span></p>
          <div className="flex flex-wrap items-center gap-4"><span className="text-3xl font-bold text-red-300">58</span><span className="text-sm text-white/70">examplewealth.com · 12 pages · 3 not allowed · 6 need disclosure</span></div>
          <p className="text-xs text-white/60 mt-2">Home: "the best financial advisor in Austin" · Reviews: star ratings without testimonial disclosures · About: "conflict-free advice"</p>
        </div>
      )}

      {scan && (
        <div className="space-y-3">
          <div className={`rounded-2xl border-2 p-4 ${scan.verdict === "blocked" ? "border-red-500 bg-red-600/15" : scan.verdict === "clear" ? "border-emerald-400/50 bg-emerald-400/10" : "border-amber-400/50 bg-amber-400/10"}`}>
            <div className="flex flex-wrap items-center gap-4">
              <div><p className={`text-4xl font-bold ${scoreTone(scan.score)}`}>{scan.score}</p><p className="text-[10px] uppercase tracking-wider text-white/50">screening score</p></div>
              <div className="min-w-0">
                <p className="text-white font-semibold inline-flex items-center gap-2">{scan.verdict === "blocked" && <AlertOctagon className="h-5 w-5 text-red-300" />}{scan.site}</p>
                <p className="text-xs text-white/70">{scan.pages.length} pages · {scan.counts.block} not allowed · {scan.counts.fix} need disclosure/proof · {scan.counts.review} to review</p>
              </div>
              <div className="ml-auto flex gap-2">
                <button type="button" onClick={copy} className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5"><ClipboardCopy className="h-3.5 w-3.5" />Copy report</button>
                <button type="button" onClick={print} className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5"><Printer className="h-3.5 w-3.5" />Print / PDF</button>
              </div>
            </div>
          </div>

          {scan.siteHits.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">Whole-site disclosures</p>
              {scan.siteHits.map((h) => (
                <div key={h.ruleId} className="text-xs text-white/80"><span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded mr-2 ${SEV_CHIP[h.sev]}`}>{SEV_LABEL[h.sev]}</span>{h.label}. <span className="text-white/55">{h.fix}</span>{h.insert && <span className="block mt-1 italic text-emerald-200/90">“{h.insert}”</span>}</div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] divide-y divide-white/5">
            {[...scan.pages].sort((a, b) => (b.result?.counts.block || 0) - (a.result?.counts.block || 0) || (b.result?.counts.fix || 0) - (a.result?.counts.fix || 0)).map((p) => (
              <div key={p.url} className="px-4 py-2.5">
                <button type="button" onClick={() => setOpen(open === p.url ? null : p.url)} className="w-full text-left flex flex-wrap items-center gap-2">
                  <span className="text-sm text-white truncate max-w-[50%]">{p.title}</span>
                  <span className="text-[11px] text-white/40 truncate max-w-[40%]">{p.url}</span>
                  <span className="ml-auto flex items-center gap-1.5">
                    {p.error ? <span className="text-[11px] text-white/45">{p.error}</span> : <>
                      {(["block", "fix", "review"] as Severity[]).map((s) => p.result!.counts[s] ? <span key={s} className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${SEV_CHIP[s]}`}>{p.result!.counts[s]}</span> : null)}
                      {p.result!.verdict === "clear" && <span className="text-[11px] text-emerald-300">Nothing flagged</span>}
                    </>}
                    <ChevronDown className={`h-4 w-4 text-white/40 transition-transform ${open === p.url ? "rotate-180" : ""}`} />
                  </span>
                </button>
                {open === p.url && p.result && <div className="mt-3"><ScanResultView out={{ result: p.result, ai: null, verdict: p.result.verdict, text: p.text || "", hash: "" }} aiRequested={false} snippets /></div>}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-white/45">{NOT_APPROVAL} The score is a screening signal, not a rating of the firm.</p>
        </div>
      )}
    </div>
  );
}
