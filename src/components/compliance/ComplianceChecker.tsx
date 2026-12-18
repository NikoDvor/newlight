import { useEffect, useMemo, useRef, useState } from "react";
import { AlertOctagon, AlertTriangle, CheckCircle2, ClipboardCopy, Eye, Loader2, ShieldCheck, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { CHANNELS, CITES, REGIMES, SEV_LABEL, regimeFor, type Channel, type Regime, type Severity } from "@/lib/compliance/rules";
import { NOT_APPROVAL, VERDICT_LABEL, applyFix, contentHash, reportText, scanContent, segments, type Hit, type ScanResult, type Verdict } from "@/lib/compliance/scan";

/**
 * "Run compliance check" (Dec 17 2026, Niko). Drop-in panel used in the AI Growth Advisor, every Outreach module,
 * firm Google Business Profile / LinkedIn and the Approval Queue. Two passes: the keyword/pattern rules
 * (src/lib/compliance, instant) and an AI review (compliance-ai-review edge function). Problems are highlighted in
 * the text; anything Block-level is a hard stop. Every check is reported to compliance_scan_log.
 * Never calls content "compliant": the firm's CCO / principal approves.
 */
const db = supabase as any;
export interface AiIssue { quote: string; severity: Severity; label: string; why: string; fix: string; cite: string }
export interface CheckOutcome { result: ScanResult; ai: AiIssue[] | null; verdict: Verdict; text: string; hash: string }

const SEV_STYLE: Record<Severity, { mark: string; card: string; chip: string }> = {
  block: { mark: "bg-red-500/35 text-red-50 underline decoration-red-400 decoration-2 underline-offset-2 rounded-sm", card: "border-red-500/50 bg-red-500/[0.08]", chip: "bg-red-500 text-white" },
  fix: { mark: "bg-amber-400/30 text-amber-50 underline decoration-amber-300 decoration-dotted underline-offset-2 rounded-sm", card: "border-amber-400/40 bg-amber-400/[0.06]", chip: "bg-amber-400 text-black" },
  review: { mark: "bg-sky-400/25 text-sky-50 underline decoration-sky-300 decoration-dotted underline-offset-2 rounded-sm", card: "border-sky-400/30 bg-sky-400/[0.05]", chip: "bg-sky-400 text-black" },
};
const VERDICT_STYLE: Record<Verdict, string> = {
  blocked: "border-red-500 bg-red-600/20 text-red-50",
  needs_fixes: "border-amber-400/60 bg-amber-400/10 text-amber-50",
  review: "border-sky-400/50 bg-sky-400/10 text-sky-50",
  clear: "border-emerald-400/50 bg-emerald-400/10 text-emerald-50",
};
const rank: Record<Severity, number> = { block: 3, fix: 2, review: 1 };

/** Combines rule verdict with AI findings (an AI "block" also blocks). */
export function combinedVerdict(r: ScanResult, ai: AiIssue[] | null): Verdict {
  const sevs = [...r.hits.map((h) => h.sev), ...(ai || []).map((i) => i.severity)];
  return sevs.includes("block") ? "blocked" : sevs.includes("fix") ? "needs_fixes" : sevs.includes("review") ? "review" : "clear";
}

/** Runs both passes and reports the result. Used by the panel and by the Approval Queue. */
export async function runComplianceCheck(opts: { text: string; channel: Channel; regime: Regime; clientId?: string | null; module: string; title?: string; firmName?: string; ai?: boolean }): Promise<CheckOutcome> {
  const result = scanContent(opts.text, { channel: opts.channel, regime: opts.regime, firmName: opts.firmName });
  let ai: AiIssue[] | null = null;
  if (opts.ai !== false && opts.text.trim().length >= 10) {
    try {
      const { data, error } = await supabase.functions.invoke("compliance-ai-review", {
        body: { content: opts.text, channel: opts.channel, regime: opts.regime, already: result.hits.map((h) => `${h.label}${h.text ? `: ${h.text}` : ""}`) },
      });
      if (error || (data as any)?.error) toast.error(`AI review didn't run: ${(data as any)?.error || error?.message}. The rule check still ran.`);
      else ai = ((data as any)?.issues || []) as AiIssue[];
    } catch { toast.error("AI review didn't run. The rule check still ran."); }
  }
  const verdict = combinedVerdict(result, ai);
  const hash = contentHash(opts.text);
  // Report every check (who, what, when, result) so blocked content is on record.
  db.from("compliance_scan_log").insert({
    client_id: opts.clientId || null, module: opts.module, channel: opts.channel, regime: opts.regime, verdict,
    counts: result.counts, hits: result.hits.map(({ why, fix, ...h }) => h), ai_issues: ai, content: opts.text.slice(0, 20000),
    content_hash: hash, rules_version: result.rulesVersion, title: opts.title || null,
  }).then(({ error }: any) => { if (error && !/relation .* does not exist/i.test(error.message)) console.warn("compliance log", error.message); });
  return { result, ai, verdict, text: opts.text, hash };
}

interface Props {
  module: string;
  clientId?: string | null;
  /** clients.firm_type; loaded from clientId when not given. */
  firmType?: string | null;
  firmName?: string | null;
  defaultChannel?: Channel;
  initialText?: string;
  title?: string;
  /** Hide the text box (the caller supplies text) — used inside the Approval Queue. */
  embedded?: boolean;
  onChecked?: (o: CheckOutcome) => void;
  onTextChange?: (t: string) => void;
}

export function ComplianceChecker({ module, clientId, firmType, firmName, defaultChannel = "social", initialText = "", title, embedded, onChecked, onTextChange }: Props) {
  const [text, setText] = useState(initialText);
  const [channel, setChannel] = useState<Channel>(defaultChannel);
  const [regime, setRegime] = useState<Regime>(regimeFor(firmType));
  const [name, setName] = useState<string>(firmName || "");
  const [useAi, setUseAi] = useState(true);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<CheckOutcome | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setText(initialText); }, [initialText]);
  useEffect(() => { if (firmType) setRegime(regimeFor(firmType)); }, [firmType]);
  useEffect(() => {
    if (!clientId || firmType) return;
    db.from("clients").select("firm_type, business_name").eq("id", clientId).maybeSingle().then(({ data }: any) => {
      if (data?.firm_type) setRegime(regimeFor(data.firm_type));
      if (data?.business_name && !firmName) setName(data.business_name);
    });
  }, [clientId, firmType, firmName]);

  const stale = !!out && contentHash(text) !== out.hash;
  const edit = (t: string) => { setText(t); onTextChange?.(t); };

  const run = async () => {
    if (!text.trim()) return toast.error("Paste or type the content to check");
    setBusy(true);
    try {
      const o = await runComplianceCheck({ text, channel, regime, clientId, module, title, firmName: name || undefined, ai: useAi });
      setOut(o); onChecked?.(o);
      if (o.verdict === "blocked") toast.error("Blocked: this content isn't allowed as written. Fix the red items.");
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
    } finally { setBusy(false); }
  };

  const fix = (h: Hit) => {
    const next = applyFix(text, h);
    edit(next);
    const r = scanContent(next, { channel, regime, firmName: name || undefined });
    const o = { ...(out as CheckOutcome), result: r, text: next, hash: contentHash(next), verdict: combinedVerdict(r, out?.ai || null) };
    setOut(o);
    toast.success("Applied. Run the check again before submitting.");
  };

  const copyReport = async () => {
    if (!out) return;
    const ai = out.ai?.length ? "\n\nAI REVIEW:\n" + out.ai.map((i, n) => `${n + 1}. [${SEV_LABEL[i.severity].toUpperCase()}] ${i.label}${i.quote ? `: "${i.quote}"` : ""}\n   Why: ${i.why}\n   Fix: ${i.fix}${i.cite ? `\n   Rule: ${i.cite}` : ""}`).join("\n") : "";
    await navigator.clipboard.writeText(reportText(out.result, out.text, title) + ai).catch(() => {});
    toast.success("Report copied");
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-white/60 inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" />Compliance check{title ? ` · ${title}` : ""}</p>
        <span className="text-[10px] text-white/40">SEC · FINRA · state · FTC · NAIC rules + AI review</span>
      </div>

      <div className="grid sm:grid-cols-3 gap-2">
        <label className="text-[11px] text-white/50">Where it will be used
          <select value={channel} onChange={(e) => setChannel(e.target.value as Channel)} className="mt-1 w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white">
            {CHANNELS.map((c) => <option key={c.k} value={c.k}>{c.l}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-white/50">Firm type
          <select value={regime} onChange={(e) => setRegime(e.target.value as Regime)} className="mt-1 w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white">
            {REGIMES.map((r) => <option key={r.k} value={r.k}>{r.l}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-white/50 flex items-end gap-2 pb-1.5 cursor-pointer">
          <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} className="h-4 w-4" />
          <span className="inline-flex items-center gap-1 text-white/70"><Sparkles className="h-3.5 w-3.5" />Include AI review</span>
        </label>
      </div>

      {!embedded && (
        <textarea value={text} onChange={(e) => edit(e.target.value)} rows={6}
          placeholder="Paste the post, ad, page copy, email, review reply or script here, then run the check."
          className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/30" />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={run} disabled={busy}
          className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}Run compliance check
        </button>
        {out && <button type="button" onClick={copyReport} className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5"><ClipboardCopy className="h-3.5 w-3.5" />Copy report</button>}
        {stale && <span className="text-[11px] text-amber-300">Text changed since the last check. Run it again.</span>}
      </div>

      {out && <div ref={resultRef}><ScanResultView out={out} onFix={embedded ? undefined : fix} aiRequested={useAi} /></div>}
    </div>
  );
}

/** The result of a check: verdict banner, highlighted text and every finding. Also used for saved scans. */
export function ScanResultView({ out, onFix, aiRequested = true, snippets = false }: { out: CheckOutcome; onFix?: (h: Hit) => void; aiRequested?: boolean; snippets?: boolean }) {
  // AI quotes also get highlighted when they appear verbatim.
  const allHits = useMemo(() => {
    const base = out.result.hits;
    const extra: Hit[] = [];
    (out.ai || []).forEach((i, n) => {
      if (!i.quote) return;
      const at = out.text.toLowerCase().indexOf(i.quote.toLowerCase());
      if (at >= 0 && !base.some((h) => h.start >= 0 && at < h.end && h.start < at + i.quote.length))
        extra.push({ ruleId: `AI-${n}`, cat: "comparisons", sev: i.severity, label: `AI: ${i.label}`, text: i.quote, start: at, end: at + i.quote.length, why: i.why, fix: i.fix, cites: [] });
    });
    return [...base, ...extra];
  }, [out]);
  const counts = useMemo(() => {
    const c: Record<Severity, number> = { block: 0, fix: 0, review: 0 };
    out.result.hits.forEach((h) => c[h.sev]++); out.ai?.forEach((i) => c[i.severity]++);
    return c;
  }, [out]);
  return (
    <div className="space-y-3">

          <div className={`rounded-xl border-2 px-4 py-3 ${VERDICT_STYLE[out.verdict]}`}>
            <p className="font-semibold inline-flex items-center gap-2">
              {out.verdict === "blocked" ? <AlertOctagon className="h-5 w-5" /> : out.verdict === "clear" ? <CheckCircle2 className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
              {out.verdict === "blocked" ? "BLOCKED: not allowed as written" : VERDICT_LABEL[out.verdict]}
            </p>
            <p className="text-xs mt-1 opacity-90">
              {out.verdict === "blocked" ? "This can't be approved, published or used until every red item is fixed and the check is run again. This result has been reported to the compliance log." :
                out.verdict === "needs_fixes" ? "Add the required disclosures or proof, then run the check again." :
                out.verdict === "review" ? "Nothing prohibited was found, but a compliance officer needs to look at the items below." :
                "Nothing was flagged. It still needs your compliance officer's approval."}
            </p>
            <p className="text-[11px] mt-1.5 opacity-80">{counts.block} not allowed · {counts.fix} need disclosure/proof · {counts.review} to review{out.ai ? ` · AI review ran (${out.ai.length} finding${out.ai.length === 1 ? "" : "s"})` : aiRequested ? " · AI review didn't run" : ""}</p>
          </div>

          {snippets && allHits.some((h) => h.start >= 0) && (
            <div className="space-y-1">
              <p className="text-[11px] text-white/50 inline-flex items-center gap-1"><Eye className="h-3 w-3" />Where it appears on the page</p>
              {allHits.filter((h) => h.start >= 0).slice(0, 30).map((h, i) => (
                <p key={i} className="rounded-lg border border-white/10 bg-black/20 px-3 py-1.5 text-xs text-white/75 break-words">
                  …{out.text.slice(Math.max(0, h.start - 90), h.start).replace(/\s+/g, " ")}<span className={SEV_STYLE[h.sev].mark}>{out.text.slice(h.start, h.end)}</span>{out.text.slice(h.end, h.end + 90).replace(/\s+/g, " ")}…
                </p>
              ))}
            </div>
          )}
          {!snippets && allHits.some((h) => h.start >= 0) && (
            <div>
              <p className="text-[11px] text-white/50 mb-1 inline-flex items-center gap-1"><Eye className="h-3 w-3" />Your text with the problems highlighted</p>
              <div className="rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white/85 whitespace-pre-wrap break-words leading-relaxed">
                {segments(out.text, allHits).map((s, i) => s.hit
                  ? <a key={i} href={`#hit-${s.hit.ruleId}-${s.hit.start}`} title={`${SEV_LABEL[s.hit.sev]}: ${s.hit.label}`} className={SEV_STYLE[s.hit.sev].mark}>{s.t}</a>
                  : <span key={i}>{s.t}</span>)}
              </div>
            </div>
          )}

          <div className="space-y-2">
            {[...allHits].sort((a, b) => rank[b.sev] - rank[a.sev]).map((h) => (
              <div key={`${h.ruleId}-${h.start}`} id={`hit-${h.ruleId}-${h.start}`} className={`rounded-xl border px-3 py-2.5 ${SEV_STYLE[h.sev].card}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded ${SEV_STYLE[h.sev].chip}`}>{SEV_LABEL[h.sev]}</span>
                  <span className="text-sm font-semibold text-white">{h.label}</span>
                  {h.text && <span className="text-xs text-white/70">“{h.text}”</span>}
                </div>
                <p className="text-xs text-white/75 mt-1.5">{h.why}</p>
                <p className="text-xs text-white mt-1"><span className="text-white/50">Instead: </span>{h.fix}</p>
                {h.insert && <p className="text-xs text-emerald-200/90 mt-1 italic">“{h.insert}”</p>}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
                  {h.cites.map((c) => CITES[c] ? <a key={c} href={CITES[c].url} target="_blank" rel="noreferrer" className="text-[11px] text-sky-300 hover:underline">{CITES[c].l}</a> : <span key={c} className="text-[11px] text-white/45">{c}</span>)}
                  {(h.replace !== undefined || h.insert) && onFix && (
                    <button type="button" onClick={() => onFix(h)} className="ml-auto text-[11px] font-semibold px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white inline-flex items-center gap-1">
                      <Wand2 className="h-3 w-3" />{h.insert ? "Add this disclosure" : h.replace ? `Replace with “${h.replace}”` : "Remove phrase"}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {(out.ai || []).filter((i, n) => !allHits.some((h) => h.ruleId === `AI-${n}`)).map((i, n) => (
              <div key={`ai-${n}`} className={`rounded-xl border px-3 py-2.5 ${SEV_STYLE[i.severity].card}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded ${SEV_STYLE[i.severity].chip}`}>{SEV_LABEL[i.severity]}</span>
                  <span className="text-sm font-semibold text-white inline-flex items-center gap-1"><Sparkles className="h-3.5 w-3.5" />AI: {i.label}</span>
                  {i.quote && <span className="text-xs text-white/70">“{i.quote}”</span>}
                </div>
                <p className="text-xs text-white/75 mt-1.5">{i.why}</p>
                {i.fix && <p className="text-xs text-white mt-1"><span className="text-white/50">Instead: </span>{i.fix}</p>}
                {i.cite && <p className="text-[11px] text-white/45 mt-1">{i.cite}</p>}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-white/45">{NOT_APPROVAL}</p>
    </div>
  );
}
