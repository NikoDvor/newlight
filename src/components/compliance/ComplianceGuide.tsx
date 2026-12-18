import { useEffect, useMemo, useState } from "react";
import { BookOpen, ClipboardList, Database, ExternalLink, FileCheck2, Globe, Search, Send, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CATEGORIES, CITES, DISCLOSURES, RULES, SEV_LABEL, REGIMES, type Severity, type Category } from "@/lib/compliance/rules";
import { GUIDE, GUIDE_UPDATED, type GuidePage } from "@/lib/compliance/guide";
import { NOT_APPROVAL, RULES_VERSION, VERDICT_LABEL, type Verdict } from "@/lib/compliance/scan";
import { ComplianceChecker } from "./ComplianceChecker";
import { SiteScanner } from "./SiteScanner";

/**
 * Compliance Center (Dec 17 2026): the interactive compliance guide, the checker, the banned-terms database,
 * the disclosure library and the compliance log, in one place. Lives in AI Growth Advisor → Compliance.
 */
const db = supabase as any;
const SEV_CHIP: Record<Severity, string> = { block: "bg-red-500 text-white", fix: "bg-amber-400 text-black", review: "bg-sky-400 text-black" };
const V_CHIP: Record<Verdict, string> = { blocked: "bg-red-500 text-white", needs_fixes: "bg-amber-400 text-black", review: "bg-sky-400 text-black", clear: "bg-emerald-400 text-black" };
const card = "rounded-2xl border border-white/10 bg-white/[0.03] p-4";

type Tab = "check" | "terms" | "disclosures" | "log" | "sources" | string;

/** approvals (Dec 18 2026): the Content Vault, shown as the first tab ("what needs to be approved"). */
export function ComplianceGuide({ clientId, firmType, defaultTab = "check", approvals }: { clientId?: string | null; firmType?: string | null; defaultTab?: Tab; approvals?: React.ReactNode }) {
  const [tab, setTab] = useState<Tab>(defaultTab);
  const [q, setQ] = useState("");
  const groups = useMemo(() => Array.from(new Set(GUIDE.map((p) => p.group))), []);
  const hitPages = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return null;
    return GUIDE.filter((p) => JSON.stringify(p).toLowerCase().includes(s)).map((p) => p.id);
  }, [q]);
  const nav = (id: Tab, label: string, icon: any) => {
    const I = icon;
    return (
      <button key={id} type="button" onClick={() => setTab(id)}
        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs inline-flex items-center gap-2 ${tab === id ? "bg-white/15 text-white font-semibold" : "text-white/65 hover:text-white hover:bg-white/5"}`}>
        <I className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{label}</span>
      </button>
    );
  };
  const page = GUIDE.find((p) => p.id === tab);

  return (
    <div className="grid lg:grid-cols-[230px_minmax(0,1fr)] gap-4">
      <aside className={`${card} p-2 h-fit lg:sticky lg:top-4 space-y-3`}>
        <div className="relative px-1 pt-1">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-white/35" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the guide"
            className="w-full bg-white/5 border border-white/10 rounded-lg pl-7 pr-2 py-1.5 text-xs text-white placeholder:text-white/30" />
        </div>
        <div className="space-y-0.5">
          <p className="px-2.5 text-[10px] uppercase tracking-wider text-white/35">Tools</p>
          {approvals && nav("approvals", "Needs approval (Content Vault)", Send)}
          {nav("check", "Run a compliance check", ShieldCheck)}
          {nav("site", "Scan a website", Globe)}
          {nav("terms", "Banned & risky terms", Database)}
          {nav("disclosures", "Disclosure library", FileCheck2)}
          {nav("log", "Compliance log", ClipboardList)}
        </div>
        {groups.map((g) => {
          const pages = GUIDE.filter((p) => p.group === g && (!hitPages || hitPages.includes(p.id)));
          if (!pages.length) return null;
          return (
            <div key={g} className="space-y-0.5">
              <p className="px-2.5 text-[10px] uppercase tracking-wider text-white/35">{g}</p>
              {pages.map((p) => nav(p.id, p.title, BookOpen))}
            </div>
          );
        })}
        <div className="space-y-0.5">{nav("sources", "Sources & rule links", ExternalLink)}</div>
        <p className="px-2.5 pb-1 text-[10px] text-white/35">Updated {GUIDE_UPDATED} · rules {RULES_VERSION}</p>
      </aside>

      <main className="min-w-0 space-y-4">
        {tab === "check" && (
          <>
            <ComplianceChecker module="growth-advisor" clientId={clientId} firmType={firmType} defaultChannel="website" />
            <div className={`${card} text-xs text-white/60`}>{NOT_APPROVAL}</div>
          </>
        )}
        {tab === "approvals" && approvals}
        {tab === "site" && <SiteScanner clientId={clientId} firmType={firmType} />}
        {tab === "terms" && <TermsDatabase />}
        {tab === "disclosures" && <DisclosureLibrary />}
        {tab === "log" && <ComplianceLog clientId={clientId} />}
        {tab === "sources" && <Sources />}
        {page && <GuidePageView page={page} highlight={q} />}
      </main>
    </div>
  );
}

function GuidePageView({ page, highlight }: { page: GuidePage; highlight: string }) {
  const mark = (t: string) => {
    const s = highlight.trim();
    if (!s) return t;
    const i = t.toLowerCase().indexOf(s.toLowerCase());
    if (i < 0) return t;
    return <>{t.slice(0, i)}<mark className="bg-amber-300/40 text-white rounded-sm">{t.slice(i, i + s.length)}</mark>{t.slice(i + s.length)}</>;
  };
  return (
    <article className={`${card} space-y-4`}>
      <header>
        <p className="text-[10px] uppercase tracking-wider text-white/40">{page.group}</p>
        <h2 className="text-xl font-semibold text-white">{page.title}</h2>
        <p className="text-sm text-white/60 mt-1">{page.summary}</p>
      </header>
      {page.sections.map((s) => (
        <section key={s.h} className="space-y-1.5">
          <h3 className="text-sm font-semibold text-white">{s.h}</h3>
          {s.body && <p className="text-sm text-white/75 leading-relaxed">{mark(s.body)}</p>}
          {s.bullets && <ul className="list-disc pl-5 space-y-1 text-sm text-white/75">{s.bullets.map((b, i) => <li key={i}>{mark(b)}</li>)}</ul>}
          {s.table && (
            <div className="overflow-x-auto rounded-lg border border-white/10">
              <table className="w-full text-xs">
                <thead><tr className="bg-white/[0.04]">{s.table.cols.map((c) => <th key={c} className="text-left font-semibold text-white/70 px-3 py-2">{c}</th>)}</tr></thead>
                <tbody>{s.table.rows.map((r, i) => <tr key={i} className="border-t border-white/5 align-top">{r.map((c, j) => <td key={j} className={`px-3 py-2 ${j === 0 ? "text-white font-medium" : "text-white/70"}`}>{mark(c)}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
      ))}
      {page.cites?.length ? (
        <footer className="pt-2 border-t border-white/10 flex flex-wrap gap-x-4 gap-y-1">
          {page.cites.map((c) => CITES[c] && <a key={c} href={CITES[c].url} target="_blank" rel="noreferrer" className="text-[11px] text-sky-300 hover:underline inline-flex items-center gap-1"><ExternalLink className="h-3 w-3" />{CITES[c].l}</a>)}
        </footer>
      ) : null}
    </article>
  );
}

function TermsDatabase() {
  const [cat, setCat] = useState<Category | "all">("all");
  const [sev, setSev] = useState<Severity | "all">("all");
  const [q, setQ] = useState("");
  const rows = RULES.filter((r) => (cat === "all" || r.cat === cat) && (sev === "all" || r.sev === sev)
    && (!q.trim() || `${r.label} ${r.example} ${r.why} ${r.fix}`.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <div className={`${card} space-y-3`}>
      <div>
        <h2 className="text-xl font-semibold text-white">Banned & risky terms</h2>
        <p className="text-sm text-white/60 mt-1">Every rule the checker runs ({RULES.length} rules plus {DISCLOSURES.length} disclosure checks): what it catches, why, and what to say instead. Severity can be stricter in short-form channels (ads, social) and for some firm types.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <select value={cat} onChange={(e) => setCat(e.target.value as any)} className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white">
          <option value="all">All categories</option>{CATEGORIES.map((c) => <option key={c.k} value={c.k}>{c.l}</option>)}
        </select>
        <select value={sev} onChange={(e) => setSev(e.target.value as any)} className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white">
          <option value="all">All severities</option>{(["block", "fix", "review"] as Severity[]).map((s) => <option key={s} value={s}>{SEV_LABEL[s]}</option>)}
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a word or phrase, e.g. guaranteed"
          className="flex-1 min-w-[200px] bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white placeholder:text-white/30" />
      </div>
      {cat !== "all" && <p className="text-xs text-white/55">{CATEGORIES.find((c) => c.k === cat)?.blurb}</p>}
      <div className="overflow-x-auto rounded-lg border border-white/10">
        <table className="w-full text-xs">
          <thead><tr className="bg-white/[0.04] text-white/70">
            <th className="text-left px-3 py-2">Severity</th><th className="text-left px-3 py-2">What it catches</th>
            <th className="text-left px-3 py-2">Why</th><th className="text-left px-3 py-2">Say instead</th><th className="text-left px-3 py-2">Rule</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-white/5 align-top">
                <td className="px-3 py-2"><span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded whitespace-nowrap ${SEV_CHIP[r.sev]}`}>{SEV_LABEL[r.sev]}</span>
                  {r.sevByChannel && <p className="text-[10px] text-white/40 mt-1">Stricter in: {Object.keys(r.sevByChannel).join(", ")}</p>}
                  {r.regimes && <p className="text-[10px] text-white/40 mt-1">Only: {r.regimes.map((x) => REGIMES.find((y) => y.k === x)?.l.split(" (")[0]).join(", ")}</p>}
                </td>
                <td className="px-3 py-2"><p className="text-white font-medium">{r.label}</p><p className="text-white/50 mt-0.5">e.g. {r.example}</p></td>
                <td className="px-3 py-2 text-white/70 min-w-[220px]">{r.why}</td>
                <td className="px-3 py-2 text-emerald-200/90 min-w-[200px]">{r.fix}</td>
                <td className="px-3 py-2">{r.cites.map((c) => CITES[c] ? <a key={c} href={CITES[c].url} target="_blank" rel="noreferrer" className="block text-sky-300 hover:underline">{CITES[c].l}</a> : null)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="px-3 py-4 text-white/45">Nothing matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DisclosureLibrary() {
  const copy = (t: string) => navigator.clipboard.writeText(t).catch(() => {});
  return (
    <div className={`${card} space-y-3`}>
      <div>
        <h2 className="text-xl font-semibold text-white">Disclosure library</h2>
        <p className="text-sm text-white/60 mt-1">The disclosures the checker looks for, with ready-to-use wording. Fill in the bracketed parts; your compliance officer approves the final text. Firm-specific versions live under Compliance → Disclosures in each firm account.</p>
      </div>
      {DISCLOSURES.map((d) => (
        <div key={d.id} className="rounded-xl border border-white/10 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${SEV_CHIP[d.sev]}`}>{SEV_LABEL[d.sev]}</span>
            <span className="text-sm font-semibold text-white">{d.label.replace(/^Missing /, "").replace(/^No /, "")}</span>
            {d.regimes && <span className="text-[10px] text-white/45">{d.regimes.map((x) => REGIMES.find((y) => y.k === x)?.l.split(" (")[0]).join(", ")}</span>}
            {d.channels && <span className="text-[10px] text-white/45">· {d.channels.join(", ")}</span>}
          </div>
          <p className="text-xs text-white/65 mt-1">{d.why}</p>
          <div className="mt-2 rounded-lg bg-black/25 px-3 py-2 text-xs text-white/90 flex gap-2 items-start">
            <span className="flex-1">{d.insert.replace("{firm}", "[Firm]").replace("{bd}", "[Broker-dealer]")}</span>
            <button type="button" onClick={() => copy(d.insert.replace("{firm}", "[Firm]").replace("{bd}", "[Broker-dealer]"))} className="text-[11px] text-sky-300 hover:underline shrink-0">Copy</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function ComplianceLog({ clientId }: { clientId?: string | null }) {
  const [rows, setRows] = useState<any[] | null>(null);
  const [only, setOnly] = useState<"all" | "blocked">("blocked");
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let q = db.from("compliance_scan_log").select("id, client_id, module, channel, regime, verdict, counts, hits, ai_issues, content, title, user_id, created_at").order("created_at", { ascending: false }).limit(300);
    if (clientId) q = q.eq("client_id", clientId);
    if (only === "blocked") q = q.eq("verdict", "blocked");
    q.then(async ({ data }: any) => {
      const list = (data || []) as any[];
      const uids = Array.from(new Set(list.map((r) => r.user_id)));
      const cids = Array.from(new Set(list.map((r) => r.client_id).filter(Boolean)));
      const [{ data: emps }, { data: cls }] = await Promise.all([
        uids.length ? db.from("employee_profiles").select("user_id, full_name").in("user_id", uids) : { data: [] },
        cids.length ? db.from("clients").select("id, business_name").in("id", cids) : { data: [] },
      ]);
      const nm = new Map(((emps || []) as any[]).map((e) => [e.user_id, e.full_name]));
      const cn = new Map(((cls || []) as any[]).map((c) => [c.id, c.business_name]));
      setRows(list.map((r) => ({ ...r, who: nm.get(r.user_id) || "Someone", firm: r.client_id ? cn.get(r.client_id) || "A firm" : "NewLight" })));
    });
  }, [clientId, only]);
  return (
    <div className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold text-white">Compliance log</h2>
          <p className="text-sm text-white/60 mt-1">Every compliance check: who ran it, where, the text and what was found. Blocked content is reported here automatically.</p>
        </div>
        <div className="flex gap-1">
          {(["blocked", "all"] as const).map((k) => <button key={k} type="button" onClick={() => setOnly(k)} className={`px-2.5 py-1 rounded-md text-xs font-semibold ${only === k ? "bg-white/15 text-white" : "bg-white/[0.04] text-white/55"}`}>{k === "blocked" ? "Blocked only" : "All checks"}</button>)}
        </div>
      </div>
      {rows === null ? <p className="text-sm text-white/45">Loading…</p> : !rows.length ? (
        <p className="text-sm text-white/45">{only === "blocked" ? "Nothing has been blocked yet." : "No checks have been run yet."} Each check run anywhere in the app shows up here, like: <span className="text-white/70">“Social post · Acme Wealth · Blocked: 2 not allowed (guaranteed returns, best advisor in Austin) · Jordan · Dec 17”.</span></p>
      ) : (
        <ul className="divide-y divide-white/5">
          {rows.map((r) => (
            <li key={r.id} className="py-2">
              <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)} className="w-full text-left flex flex-wrap items-center gap-2">
                <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${V_CHIP[r.verdict as Verdict]}`}>{VERDICT_LABEL[r.verdict as Verdict].split(":")[0]}</span>
                <span className="text-sm text-white">{r.title || r.module}</span>
                <span className="text-[11px] text-white/45">{r.firm} · {r.channel} · {r.who} · {new Date(r.created_at).toLocaleString()}</span>
                <span className="text-[11px] text-white/45 ml-auto">{r.counts?.block || 0} not allowed · {r.counts?.fix || 0} fix · {r.counts?.review || 0} review{r.ai_issues ? ` · AI ${r.ai_issues.length}` : ""}</span>
              </button>
              {open === r.id && (
                <div className="mt-2 space-y-2 text-xs">
                  <p className="rounded-lg bg-black/25 px-3 py-2 text-white/80 whitespace-pre-wrap">{r.content}</p>
                  {(r.hits || []).map((h: any, i: number) => <p key={i} className="text-white/70"><span className={`text-[10px] font-bold uppercase px-1 rounded mr-1.5 ${SEV_CHIP[h.sev as Severity]}`}>{SEV_LABEL[h.sev as Severity]}</span>{h.label}{h.text ? `: “${h.text}”` : ""}</p>)}
                  {(r.ai_issues || []).map((h: any, i: number) => <p key={`a${i}`} className="text-white/70"><span className={`text-[10px] font-bold uppercase px-1 rounded mr-1.5 ${SEV_CHIP[h.severity as Severity]}`}>AI · {SEV_LABEL[h.severity as Severity]}</span>{h.label}{h.quote ? `: “${h.quote}”` : ""}</p>)}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Sources() {
  return (
    <div className={`${card} space-y-3`}>
      <h2 className="text-xl font-semibold text-white">Sources & rule links</h2>
      <p className="text-sm text-white/60">The primary rules, staff guidance and cases the checker is built on. Open them for the full text.</p>
      <ul className="space-y-1.5">
        {Object.entries(CITES).map(([k, c]) => <li key={k}><a href={c.url} target="_blank" rel="noreferrer" className="text-sm text-sky-300 hover:underline inline-flex items-center gap-1.5"><ExternalLink className="h-3.5 w-3.5" />{c.l}</a></li>)}
      </ul>
      <p className="text-xs text-white/45 pt-2 border-t border-white/10">Severity levels are NewLight's own risk ratings. Regulators judge on all the facts and circumstances, so a clean check is not a finding that content complies. {NOT_APPROVAL}</p>
    </div>
  );
}
