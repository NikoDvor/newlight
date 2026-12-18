/**
 * The compliance scanner (Dec 17 2026). Pure functions, no network: scanContent() runs every rule and disclosure
 * check over a piece of content and returns highlighted hits, a verdict and a plain-text report.
 * Tested in src/test/complianceScan.test.ts. Rules live in ./rules.ts.
 *
 * Verdict:
 *   blocked      — at least one "block" hit. Can't be approved, published or used until it's fixed (hard stop).
 *   needs_fixes  — "fix" hits (missing disclosure / substantiation).
 *   review       — only "review" hits: a compliance officer has to look.
 *   clear        — nothing found by the automatic check. NOT "compliant": the CCO / principal still approves.
 */
import { RULES, DISCLOSURES, SEV_RANK, SEV_LABEL, CITES, MASS_CHANNELS, type Channel, type Regime, type Rule, type Severity, type Category } from "./rules";

export interface Hit {
  ruleId: string; cat: Category | "disclosure"; sev: Severity; label: string;
  /** Matched text and its position (-1 for whole-text disclosure checks). */
  text: string; start: number; end: number;
  why: string; fix: string; cites: string[];
  replace?: string; insert?: string;
}
export type Verdict = "blocked" | "needs_fixes" | "review" | "clear";
export interface ScanResult {
  verdict: Verdict; hits: Hit[];
  counts: Record<Severity, number>;
  channel: Channel; regime: Regime; scannedAt: string; length: number;
  /** Version of the rule set, saved with every approval. */
  rulesVersion: string;
}
export interface ScanOptions { channel: Channel; regime: Regime; firmName?: string; bdName?: string; disabledRules?: string[] }

export const RULES_VERSION = "2026-12-17";

export const VERDICT_LABEL: Record<Verdict, string> = {
  blocked: "Blocked: not allowed as written",
  needs_fixes: "Needs fixes before approval",
  review: "Needs compliance review",
  clear: "No issues found by the automatic check",
};
/** Shown under every clean result: the checker never approves anything. */
export const NOT_APPROVAL = "The automatic check is a screening aid, not legal or compliance advice and not an approval. Your firm's chief compliance officer or registered principal must review and approve every piece before it's used.";

function effectiveSev(r: Rule, o: ScanOptions): Severity {
  return r.sevByChannel?.[o.channel] || r.sevByRegime?.[o.regime] || r.sev;
}

/** Runs every rule over the text. Overlapping hits keep the most severe (then the longest). */
export function scanContent(raw: string, o: ScanOptions): ScanResult {
  const text = String(raw || "");
  const disabled = new Set(o.disabledRules || []);
  const found: Hit[] = [];

  for (const r of RULES) {
    if (disabled.has(r.id)) continue;
    if (r.regimes && !r.regimes.includes(o.regime)) continue;
    if (r.unlessText && r.unlessText.test(text)) continue;
    const sev = effectiveSev(r, o);
    for (const p of r.patterns) {
      p.lastIndex = 0;
      let m: RegExpExecArray | null;
      let guard = 0;
      while ((m = p.exec(text)) && guard++ < 200) {
        if (!m[0]) { p.lastIndex++; continue; }
        found.push({ ruleId: r.id, cat: r.cat, sev, label: r.label, text: m[0].trim(), start: m.index, end: m.index + m[0].length,
          why: r.why, fix: r.fix, cites: r.cites, replace: r.replace });
      }
    }
  }

  // Overlaps: sort by severity desc, then length desc; keep a hit only if it doesn't overlap a kept one.
  found.sort((a, b) => SEV_RANK[b.sev] - SEV_RANK[a.sev] || (b.end - b.start) - (a.end - a.start) || a.start - b.start);
  const kept: Hit[] = [];
  for (const h of found) if (!kept.some((k) => h.start < k.end && k.start < h.end)) kept.push(h);
  kept.sort((a, b) => a.start - b.start);

  // Whole-text disclosure checks.
  const disc: Hit[] = [];
  if (text.trim().length >= 20 && o.channel !== "research") {
    for (const d of DISCLOSURES) {
      if (disabled.has(d.id)) continue;
      if (d.regimes && !d.regimes.includes(o.regime)) continue;
      if (d.channels && !d.channels.includes(o.channel)) continue;
      if (d.when && !d.when.test(text)) continue;
      if (d.present.test(text)) continue;
      disc.push({ ruleId: d.id, cat: "disclosure", sev: d.sev, label: d.label, text: "", start: -1, end: -1, why: d.why, fix: d.fix, cites: d.cites,
        insert: d.insert.replace(/\{firm\}/g, o.firmName || "[Firm]").replace(/\{bd\}/g, o.bdName || "[Broker-dealer]") });
    }
  }

  const hits = [...kept, ...disc];
  const counts: Record<Severity, number> = { block: 0, fix: 0, review: 0 };
  hits.forEach((h) => { counts[h.sev]++; });
  const verdict: Verdict = counts.block ? "blocked" : counts.fix ? "needs_fixes" : counts.review ? "review" : "clear";
  return { verdict, hits, counts, channel: o.channel, regime: o.regime, scannedAt: new Date().toISOString(), length: text.length, rulesVersion: RULES_VERSION };
}

/** True when the content may move on to a human approver (no hard-stop hits). */
export const canApprove = (r: ScanResult | null | undefined) => !!r && r.verdict !== "blocked";

/** Splits text into plain and highlighted segments for display. */
export function segments(text: string, hits: Hit[]): { t: string; hit?: Hit }[] {
  const spans = hits.filter((h) => h.start >= 0).sort((a, b) => a.start - b.start);
  const out: { t: string; hit?: Hit }[] = [];
  let i = 0;
  for (const h of spans) {
    if (h.start < i) continue;
    if (h.start > i) out.push({ t: text.slice(i, h.start) });
    out.push({ t: text.slice(h.start, h.end), hit: h });
    i = h.end;
  }
  if (i < text.length) out.push({ t: text.slice(i) });
  return out;
}

/** Applies one hit's one-click fix: replace the matched phrase, or append a disclosure. */
export function applyFix(text: string, h: Hit): string {
  if (h.start >= 0 && h.replace !== undefined) {
    let next = text.slice(0, h.start) + h.replace + text.slice(h.end);
    return next.replace(/[ \t]{2,}/g, " ").replace(/\s+([.,!?;:])/g, "$1");
  }
  if (h.insert) return `${text.replace(/\s+$/, "")}\n\n${h.insert}`;
  return text;
}

/** A short fingerprint of the content, saved with approvals so an edit after approval is detectable. */
export function contentHash(text: string): string {
  let h1 = 0x811c9dc5, h2 = 0;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = (h2 * 31 + c) | 0; }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

/** Plain-text report for copying, emailing to a CCO, or the exam file. */
export function reportText(r: ScanResult, content: string, title?: string): string {
  const lines: string[] = [];
  lines.push(`COMPLIANCE CHECK REPORT${title ? ` — ${title}` : ""}`);
  lines.push(`Checked: ${new Date(r.scannedAt).toLocaleString()} · Channel: ${r.channel} · Firm type: ${r.regime} · Rule set ${r.rulesVersion}`);
  lines.push(`Result: ${VERDICT_LABEL[r.verdict]} (${r.counts.block} not allowed, ${r.counts.fix} need disclosure/proof, ${r.counts.review} need review)`);
  lines.push("");
  r.hits.forEach((h, i) => {
    lines.push(`${i + 1}. [${SEV_LABEL[h.sev].toUpperCase()}] ${h.label}${h.text ? `: "${h.text}"` : ""}`);
    lines.push(`   Why: ${h.why}`);
    lines.push(`   Fix: ${h.fix}`);
    if (h.insert) lines.push(`   Add: ${h.insert}`);
    lines.push(`   Rules: ${h.cites.map((c) => CITES[c]?.l || c).join("; ")}`);
  });
  if (!r.hits.length) lines.push("No issues found by the automatic check.");
  lines.push("");
  lines.push("CONTENT CHECKED:");
  lines.push(content);
  lines.push("");
  lines.push(NOT_APPROVAL);
  return lines.join("\n");
}

/** Mass-audience channel? (hypothetical performance never OK there). */
export const isMass = (c: Channel) => MASS_CHANNELS.includes(c);
