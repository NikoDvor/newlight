// Compliance Center (Dec 16 2026): approval queue, pre-approved library, disclosures, contact rules, reviews policy
// and exam export. Nothing a firm publishes or sends should skip the queue; every decision is kept.
import { DoneForYou } from "@/components/firm/DoneForYou";
import { ExampleRows } from "@/components/ui/ExampleRows";
import { zipFiles } from "@/lib/zip";
import { consentCsv, toCsv as csvOf } from "@/lib/firmDialerExtras";
import { VoiceSetupPanel } from "@/components/admin/VoiceSetupPanel";
import { endorsementItems, endorsementMissing, reReviewDue, secLinks } from "@/lib/endorsementRules";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ClipboardCheck, Copy, Download, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { getAccountScope } from "@/lib/accountScope";
import { useFirmSession } from "@/lib/firmTeam";
import { approvalStage, approvePatch, canDecide, KINDS, kindLabel, libraryItems, starterDisclosures, toCsv, twoStepDefault, type Approval, type Disclosure } from "@/lib/firmCompliance";
import { normalizePhone } from "@/lib/firmDialRules";
import { card, input, primary } from "./FirmLeadSourcing";
import { runComplianceCheck, ScanResultView, type CheckOutcome } from "@/components/compliance/ComplianceChecker";
import { channelForKind, regimeFor } from "@/lib/compliance/rules";

/** Columns saved on an approval row from a compliance check (Dec 17 2026). */
const scanCols = (o: CheckOutcome) => ({
  compliance_verdict: o.verdict, compliance_hash: o.hash, compliance_checked_at: new Date().toISOString(),
  compliance_scan: { verdict: o.verdict, rulesVersion: o.result.rulesVersion, channel: o.result.channel, regime: o.result.regime, counts: o.result.counts,
    hits: o.result.hits.map(({ why, fix, ...h }) => ({ ...h, why, fix })), ai: o.ai },
});
/** Rebuilds a saved scan for display. */
const savedOutcome = (a: Approval): CheckOutcome | null => {
  const sc = a.compliance_scan;
  if (!sc || !a.content) return null;
  const result = { verdict: sc.verdict, hits: sc.hits || [], counts: sc.counts || { block: 0, fix: 0, review: 0 }, channel: sc.channel, regime: sc.regime, scannedAt: a.compliance_checked_at || "", length: a.content.length, rulesVersion: sc.rulesVersion };
  return { result, ai: sc.ai || null, verdict: (a.compliance_verdict || sc.verdict) as any, text: a.content, hash: a.compliance_hash || "" };
};
const VERDICT_TONE: Record<string, string> = { blocked: "bg-red-500 text-white", needs_fixes: "bg-amber-400 text-black", review: "bg-sky-400 text-black", clear: "bg-emerald-400 text-black" };
const VERDICT_SHORT: Record<string, string> = { blocked: "Compliance: BLOCKED", needs_fixes: "Compliance: needs fixes", review: "Compliance: review", clear: "Compliance: nothing flagged" };

const db = supabase as any;
const TONE: Record<string, string> = { amber: "text-amber-200 border-amber-400/30", emerald: "text-emerald-300 border-emerald-400/30", rose: "text-rose-300 border-rose-400/30", slate: "text-white/50 border-white/10", sky: "text-sky-300 border-sky-400/30" };

interface Settings { two_step_approval: boolean; disclosures: Disclosure[]; calling_start: string; calling_end: string; a2p_status: string | null; review_policy: string | null; review_sites: string[] }
function useSettings() {
  const scope = getAccountScope()!;
  const [s, setS] = useState<Settings | null>(null);
  const [exists, setExists] = useState(false);
  const load = useCallback(async () => {
    const { data } = await db.from("firm_compliance_settings").select("*").maybeSingle();
    setExists(!!data);
    setS({
      two_step_approval: data ? !!data.two_step_approval : twoStepDefault(scope.firmType),
      disclosures: data?.disclosures?.length ? data.disclosures : starterDisclosures(scope.firmType),
      calling_start: data?.calling_start || "08:00", calling_end: data?.calling_end || "21:00",
      a2p_status: data?.a2p_status || null, review_policy: data?.review_policy || null, review_sites: data?.review_sites || [],
    });
  }, [scope.firmType]);
  useEffect(() => { load(); }, [load]);
  const save = async (patch: Partial<Settings>) => {
    const next = { ...(s as Settings), ...patch };
    const { error } = await db.from("firm_compliance_settings").upsert({ ...next, updated_at: new Date().toISOString() }, { onConflict: "client_id" });
    if (error) { toast.error(error.message); return false; }
    setS(next); setExists(true); toast.success("Saved"); return true;
  };
  return { s, exists, save, reload: load };
}

function useMe() {
  const { isAdmin, user, employeeProfile } = useWorkspace();
  const { myPosition } = useFirmSession();
  return { isAdmin, uid: user?.id || null, name: employeeProfile?.full_name || (user?.user_metadata as any)?.full_name || user?.email || "Reviewer", decide: canDecide({ isAdmin, position: myPosition }), position: myPosition };
}

// ── Approval Queue ──
export function ApprovalQueue() {
  const scope = getAccountScope()!;
  const me = useMe();
  const { s } = useSettings();
  const [rows, setRows] = useState<Approval[] | null>(null);
  const [tab, setTab] = useState<"open" | "approved" | "closed" | "all">("open");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ title: "", kind: "post", channel: "", content: "", link: "", ai_tool: "" });
  const [note, setNote] = useState<Record<string, string>>({});
  const [checking, setChecking] = useState<string | null>(null);
  const [draftCheck, setDraftCheck] = useState<CheckOutcome | null>(null);
  const [openScan, setOpenScan] = useState<string | null>(null);
  const regime = regimeFor(scope.firmType);
  const check = (text: string, kind: string, where: string | null, title: string) =>
    runComplianceCheck({ text, channel: channelForKind(kind, where), regime, clientId: scope.clientId, module: "approval-queue", title, firmName: scope.name });
  const load = useCallback(async () => {
    const { data } = await db.from("firm_marketing_approvals").select("*").eq("archived", false).order("submitted_at", { ascending: false }).limit(500);
    setRows((data || []) as Approval[]);
  }, []);
  useEffect(() => { load(); }, [load]);
  const twoStep = !!s?.two_step_approval;
  const shown = useMemo(() => (rows || []).filter((r) => tab === "all" ? true : tab === "open" ? ["in_review", "changes_requested", "draft"].includes(r.status) : tab === "approved" ? r.status === "approved" || r.status === "published" : r.status === "rejected"), [rows, tab]);

  const submit = async () => {
    if (!draft.title.trim() || !draft.content.trim()) { toast.error("Add a title and the exact wording"); return; }
    // Dec 17 2026: every submission is checked first; anything Block-level can't be sent in (hard stop).
    setChecking("draft");
    const o = await check(draft.content, draft.kind, draft.channel, draft.title.trim()).finally(() => setChecking(null));
    setDraftCheck(o);
    if (o.verdict === "blocked") { toast.error("Blocked by the compliance check. Fix the red items, then send it again."); return; }
    const { error } = await db.from("firm_marketing_approvals").insert({ title: draft.title.trim(), kind: draft.kind, channel: draft.channel.trim() || kindLabel(draft.kind), content: draft.content, link: draft.link.trim() || null, status: "in_review", submitted_by: me.name, created_by: me.uid, ai_assisted: !!draft.ai_tool, ai_tool: draft.ai_tool || null, ...scanCols(o) });
    if (error) { toast.error(error.message); return; }
    toast.success("Sent for approval"); setAdding(false); setDraftCheck(null); setDraft({ title: "", kind: "post", channel: "", content: "", link: "", ai_tool: "" }); load();
  };
  /** Re-runs the check on a saved item and stores the result. */
  const recheck = async (a: Approval) => {
    if (!a.content) { toast.error("There's no wording to check"); return null; }
    setChecking(a.id);
    const o = await check(a.content, a.kind, a.channel, a.title).finally(() => setChecking(null));
    await db.from("firm_marketing_approvals").update(scanCols(o)).eq("id", a.id);
    setRows((rs) => (rs || []).map((x) => (x.id === a.id ? { ...x, ...scanCols(o) } : x)));
    setOpenScan(a.id);
    return o;
  };
  // Dec 23 2026 (Phase 5): testimonials, endorsements and third-party ratings need their checklist before approval.
  const tickEndorsement = async (a: Approval, k: string, on: boolean) => {
    const next = { ...(((a as any).endorsement_check || {}) as Record<string, boolean>), [k]: on };
    const { error } = await db.from("firm_marketing_approvals").update({ endorsement_check: next }).eq("id", a.id);
    if (error) { toast.error(error.message); return; }
    setRows((rs) => (rs || []).map((x) => (x.id === a.id ? ({ ...x, endorsement_check: next } as any) : x)));
  };
  const decide = async (a: Approval, action: "approve" | "changes" | "reject", library = true) => {
    const n = (note[a.id] || "").trim();
    if (action === "approve") {
      const miss = endorsementMissing(a.kind, a.content, (a as any).endorsement_check);
      if (miss.length) { toast.error(`Tick the testimonial / rating checklist first (${miss.length} left)`); return; }
    }
    if (action !== "approve" && !n) { toast.error("Add a note saying why"); return; }
    let scan: Record<string, unknown> = {};
    if (action === "approve") {
      // Hard stop (Dec 17 2026): re-check the exact wording now; Block-level findings can't be approved.
      const o = await recheck(a);
      if (!o) return;
      if (o.verdict === "blocked") { toast.error("Can't approve: the compliance check blocked this. Send it back for changes."); return; }
      scan = scanCols(o);
    }
    const patch = action === "approve" ? { ...approvePatch(a, twoStep, me.name), in_library: library, decision_note: n || a.decision_note, ...scan }
      : { status: action === "changes" ? "changes_requested" : "rejected", reviewer: me.name, decision_note: n };
    const { error } = await db.from("firm_marketing_approvals").update(patch).eq("id", a.id);
    if (error) { toast.error(error.message); return; }
    toast.success(action === "approve" ? (twoStep && !a.approved_at ? "Approved by the firm: now waiting on the broker-dealer" : "Approved") : action === "changes" ? "Sent back for changes" : "Rejected");
    load();
  };
  const resubmit = async (a: Approval) => {
    if (!a.content) return;
    setChecking(a.id);
    const o = await check(a.content, a.kind, a.channel, a.title).finally(() => setChecking(null));
    if (o.verdict === "blocked") {
      setRows((rs) => (rs || []).map((x) => (x.id === a.id ? { ...x, ...scanCols(o) } : x))); setOpenScan(a.id);
      toast.error("Still blocked by the compliance check. Fix the red items first."); return;
    }
    const { error } = await db.from("firm_marketing_approvals").update({ status: "in_review", content: a.content, approved_at: null, bd_approved_at: null, ...scanCols(o) }).eq("id", a.id);
    if (error) toast.error(error.message); else { toast.success("Sent back for review"); load(); }
  };

  return (
    <div className="space-y-6">
      <NewLightHero title="Approval Queue" subtitle={`Every ad, page, post and message is approved here before it goes out${twoStep ? ": firm compliance first, then the broker-dealer" : ""}. Every decision is kept.`}>
        <button onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white" style={primary}><Plus className="h-3.5 w-3.5" /> Submit for approval</button>
      </NewLightHero>
      {/* Dec 18 2026: two approval places, said plainly so a firm never wonders which one to use. */}
      <p className="text-[12px] text-white/50">This queue is for marketing your own team writes, reviewed by your compliance officer. Content NewLight makes for you (posts, articles, pages, ads, videos) is approved in each Outreach service's <span className="text-white/75">Approvals vault</span>.</p>
      {adding && (
        <div className="rounded-2xl border border-[hsl(211,96%,60%)]/30 p-4 sm:p-5" style={card}>
          <div className="mb-3 flex items-center justify-between"><p className="text-sm font-semibold text-white">Submit for approval</p><button onClick={() => setAdding(false)} aria-label="Close"><X className="h-4 w-4 text-white/50" /></button></div>
          <div className="grid gap-2 sm:grid-cols-2">
            <input className={input} placeholder="Title, e.g. Year-end tax post" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            <select className={input} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}>{KINDS.map((k) => <option key={k.k} value={k.k}>{k.l}</option>)}</select>
            <input className={input} placeholder="Where it runs, e.g. LinkedIn, Google Ads" value={draft.channel} onChange={(e) => setDraft({ ...draft, channel: e.target.value })} />
            <input className={input} placeholder="Link to the draft (optional)" value={draft.link} onChange={(e) => setDraft({ ...draft, link: e.target.value })} />
            {/* Dec 23 2026: AI-written drafts are labelled for the reviewer and the exam export (FINRA RN 24-09, SEC exam priorities). */}
            <select className={input} value={draft.ai_tool} onChange={(e) => setDraft({ ...draft, ai_tool: e.target.value })}>
              <option value="">Written by a person</option>
              {["NewLight AI", "ChatGPT", "Claude", "Gemini", "Copilot", "Other AI tool"].map((t) => <option key={t} value={t}>AI helped write it: {t}</option>)}
            </select>
          </div>
          <textarea className={`${input} mt-2 min-h-[140px]`} placeholder="The exact wording that will go out" value={draft.content} onChange={(e) => { setDraft({ ...draft, content: e.target.value }); setDraftCheck(null); }} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button onClick={submit} disabled={checking === "draft"} className="rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50" style={primary}>{checking === "draft" ? "Running compliance check…" : "Check & send for approval"}</button>
            <span className="text-[11px] text-white/45">Every submission runs the compliance check first. Anything not allowed is blocked.</span>
          </div>
          {draftCheck && <div className="mt-3"><ScanResultView out={draftCheck} /></div>}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {([["open", "Waiting"], ["approved", "Approved"], ["closed", "Rejected"], ["all", "All"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-lg px-3 py-1.5 text-xs ${tab === k ? "bg-white/10 text-white" : "text-white/55 hover:text-white"}`}>{l}{k === "open" && rows ? ` · ${(rows || []).filter((r) => ["in_review", "changes_requested", "draft"].includes(r.status)).length}` : ""}</button>
        ))}
      </div>
      {rows === null ? <p className="text-sm text-white/40">Loading…</p> : shown.length === 0 ? <ExampleRows note="Nothing here. Submissions show like this:" rows={[{ primary: "Year-end tax planning post", secondary: "Social post · LinkedIn · from Jordan", meta: "Waiting" }]} /> : (
        <div className="space-y-3">
          {shown.map((a) => {
            const st = approvalStage(a, twoStep);
            const mine = a.created_by === me.uid;
            return (
              <div key={a.id} className="rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{a.title}</p>
                    <p className="text-xs text-white/45">{kindLabel(a.kind)} · {a.channel} · from {a.submitted_by || "—"} · {new Date(a.submitted_at).toLocaleDateString()}{(a as any).ai_assisted && <span className="ml-1 rounded bg-violet-400/15 px-1.5 py-0.5 text-[10px] text-violet-200">AI-drafted{(a as any).ai_tool ? ` · ${(a as any).ai_tool}` : ""}</span>}</p>
                  </div>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${TONE[st.tone]}`}>{st.label}</span>
                </div>
                {a.content && <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-white/[0.03] p-3 font-sans text-sm text-white/80">{a.content}</pre>}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {a.compliance_verdict
                    ? <button type="button" onClick={() => setOpenScan(openScan === a.id ? null : a.id)} className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${VERDICT_TONE[a.compliance_verdict] || "bg-white/10 text-white"}`}>{VERDICT_SHORT[a.compliance_verdict] || a.compliance_verdict}</button>
                    : <span className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase bg-white/10 text-white/70">Compliance: not checked</span>}
                  {a.compliance_checked_at && <span className="text-[10px] text-white/40">checked {new Date(a.compliance_checked_at).toLocaleString()}</span>}
                  <button type="button" onClick={() => recheck(a)} disabled={checking === a.id} className="text-[11px] text-[hsl(197,92%,68%)] hover:underline disabled:opacity-50">{checking === a.id ? "Checking…" : "Run compliance check"}</button>
                </div>
                {openScan === a.id && savedOutcome(a) && <div className="mt-2"><ScanResultView out={savedOutcome(a)!} /></div>}
                {a.link && <a href={a.link} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs text-[hsl(197,92%,68%)] underline">Open the draft</a>}
                {endorsementItems(a.kind, a.content).length > 0 && (
                  <div className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/[0.04] p-3">
                    <p className="text-[11px] font-semibold text-amber-200">Testimonial / endorsement / rating checklist (SEC Marketing Rule)</p>
                    {endorsementItems(a.kind, a.content).map((it) => (
                      <label key={it.k} className="mt-1 flex items-start gap-2 text-[11px] text-white/70">
                        <input type="checkbox" disabled={!me.decide || !["in_review", "changes_requested"].includes(a.status)} checked={!!(a as any).endorsement_check?.[it.k]} onChange={(e) => tickEndorsement(a, it.k, e.target.checked)} className="mt-0.5" />{it.l}
                      </label>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-[11px] text-white/40">
                  {a.approved_at && `Firm approval: ${a.reviewer} · ${new Date(a.approved_at).toLocaleString()}`}
                  {a.bd_approved_at && ` · Broker-dealer: ${a.bd_reviewer} · ${new Date(a.bd_approved_at).toLocaleString()}`}
                  {a.decision_note && ` · Note: ${a.decision_note}`}
                </p>
                {me.decide && ["in_review", "changes_requested"].includes(a.status) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input className={`${input} max-w-sm`} placeholder="Note (required to send back or reject)" value={note[a.id] || ""} onChange={(e) => setNote({ ...note, [a.id]: e.target.value })} />
                    <button onClick={() => decide(a, "approve")} className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-white" style={{ background: "hsl(152 60% 36%)" }}><Check className="h-3.5 w-3.5" /> {twoStep && a.approved_at ? "Broker-dealer approved" : "Approve"}</button>
                    <button onClick={() => decide(a, "changes")} className="rounded-lg border border-amber-400/30 px-3 py-2 text-xs text-amber-200">Request changes</button>
                    <button onClick={() => decide(a, "reject")} className="rounded-lg border border-rose-400/30 px-3 py-2 text-xs text-rose-300">Reject</button>
                  </div>
                )}
                {mine && a.status === "changes_requested" && (
                  <div className="mt-3">
                    <textarea className={`${input} min-h-[100px]`} value={a.content || ""} onChange={(e) => setRows((rs) => (rs || []).map((x) => (x.id === a.id ? { ...x, content: e.target.value } : x)))} />
                    <button onClick={() => resubmit(a)} className="mt-2 rounded-lg px-3 py-2 text-xs font-semibold text-white" style={primary}>Resubmit</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {!me.decide && <p className="text-[11px] text-white/40">Only compliance, the owner or operations can approve. You can submit and track your items.</p>}
      <p className="text-[11px] text-white/35">Scope: {scope.name}. Not legal advice; your compliance officer sets the rules.</p>
    </div>
  );
}

// ── Pre-approved Library ──
export function ApprovedLibrary() {
  const [rows, setRows] = useState<Approval[] | null>(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  useEffect(() => { db.from("firm_marketing_approvals").select("*").eq("status", "approved").eq("in_library", true).order("approved_at", { ascending: false }).limit(500).then(({ data }: any) => setRows(libraryItems((data || []) as Approval[]))); }, []);
  const shown = (rows || []).filter((r) => (!kind || r.kind === kind) && (!q || `${r.title} ${r.content}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="space-y-6">
      <NewLightHero title="Pre-approved Library" subtitle="Approved replies, scripts, ads and pages your team can use right away. Use the wording exactly as approved." />
      <div className="flex flex-wrap gap-2">
        <input className={`${input} max-w-xs`} placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={`${input} max-w-xs`} value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Everything</option>{KINDS.map((k) => <option key={k.k} value={k.k}>{k.l}</option>)}</select>
      </div>
      {rows === null ? <p className="text-sm text-white/40">Loading…</p> : shown.length === 0 ? <ExampleRows note="Nothing approved for the library yet. Items approved in the Approval Queue land here:" rows={[{ primary: "Retirement review ad (approved)", secondary: "Ad · Google Ads · expires Jun 30", meta: "Use it" }]} /> : (
        <div className="grid gap-3 lg:grid-cols-2">
          {shown.map((a) => (
            <div key={a.id} className="rounded-2xl border border-white/10 p-4" style={card}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><p className="text-sm font-semibold text-white">{a.title}</p><p className="text-xs text-white/45">{kindLabel(a.kind)} · approved {a.approved_at ? new Date(a.bd_approved_at || a.approved_at).toLocaleDateString() : ""}{a.expires_at ? ` · until ${a.expires_at}` : ""}</p></div>
                <button onClick={() => { navigator.clipboard?.writeText(a.content || ""); toast.success("Copied"); }} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-white/75"><Copy className="h-3.5 w-3.5" /> Copy</button>
              </div>
              <pre className="mt-3 whitespace-pre-wrap font-sans text-sm text-white/80">{a.content}</pre>
              {/* Dec 23 2026 (Phase 5): first and last use for books and records, and a yearly re-review. */}
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-white/50">
                <span>First used {(a as any).first_used_at || "—"} · last used {(a as any).last_used_at || "—"}</span>
                <button onClick={async () => { const d = new Date().toISOString().slice(0, 10); const { error } = await db.from("firm_marketing_approvals").update({ last_used_at: d, first_used_at: (a as any).first_used_at || d }).eq("id", a.id); if (error) toast.error(error.message); else { toast.success("Use logged"); setRows((rs) => (rs || []).map((x) => (x.id === a.id ? ({ ...x, last_used_at: d, first_used_at: (x as any).first_used_at || d } as any) : x))); } }} className="rounded border border-white/15 px-2 py-0.5 text-white/70">Used today</button>
                {reReviewDue(a as any) && <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-amber-200">Re-review due: send it through the queue again</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Disclosures ──
export function Disclosures() {
  const me = useMe();
  const { s, save } = useSettings();
  const [list, setList] = useState<Disclosure[] | null>(null);
  useEffect(() => { if (s) setList(s.disclosures); }, [s]);
  if (!list) return <p className="text-sm text-white/40">Loading…</p>;
  const edit = (i: number, p: Partial<Disclosure>) => setList(list.map((d, j) => (j === i ? { ...d, ...p } : d)));
  return (
    <div className="space-y-6">
      <NewLightHero title="Disclosures" subtitle="The disclaimers that go on approved content, by type. Fill in the brackets with your firm's details." />
      <DoneForYou does="we fill in every disclosure from your Form ADV / CRS, licenses and carriers." you="your compliance lead checks them." />
      <SecLinksCard canEdit={me.decide} />
      <div className="space-y-3">
        {list.map((d, i) => (
          <div key={i} className="rounded-2xl border border-white/10 p-4" style={card}>
            <div className="flex gap-2">
              <input className={input} value={d.label} disabled={!me.decide} onChange={(e) => edit(i, { label: e.target.value })} />
              {me.decide && <button aria-label="Remove" onClick={() => setList(list.filter((_, j) => j !== i))} className="px-2 text-white/40 hover:text-rose-300"><Trash2 className="h-4 w-4" /></button>}
            </div>
            <textarea className={`${input} mt-2 min-h-[70px]`} value={d.text} disabled={!me.decide} onChange={(e) => edit(i, { text: e.target.value })} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {KINDS.map((k) => {
                const on = d.applies.includes(k.k);
                return <button key={k.k} disabled={!me.decide} onClick={() => edit(i, { applies: on ? d.applies.filter((x) => x !== k.k) : [...d.applies, k.k] })} className={`rounded-md px-2 py-1 text-[11px] ${on ? "bg-[hsl(211,96%,60%)]/20 text-white" : "bg-white/5 text-white/45"}`}>{k.l}</button>;
              })}
            </div>
          </div>
        ))}
      </div>
      {me.decide && (
        <div className="flex gap-2">
          <button onClick={() => setList([...list, { label: "New disclosure", text: "", applies: ["ad", "page"] }])} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/75">Add disclosure</button>
          <button onClick={() => save({ disclosures: list })} className="rounded-lg px-3 py-2 text-xs font-semibold text-white" style={primary}>Save</button>
        </div>
      )}
    </div>
  );
}

// Dec 23 2026 (Phase 5): the firm's live Form ADV and Form CRS on the SEC's adviser search, from its CRD number.
function SecLinksCard({ canEdit }: { canEdit: boolean }) {
  const [crd, setCrd] = useState("");
  useEffect(() => { db.from("firm_compliance_settings").select("firm_crd").maybeSingle().then(({ data }: any) => setCrd(data?.firm_crd || ""), () => {}); }, []);
  const links = secLinks(crd);
  const saveCrd = async () => {
    const { error } = await db.from("firm_compliance_settings").upsert({ firm_crd: crd.replace(/\D/g, "") || null, updated_at: new Date().toISOString() }, { onConflict: "client_id" });
    if (error) toast.error(error.message); else toast.success("Saved");
  };
  return (
    <div className="rounded-2xl border border-white/10 p-4" style={card}>
      <p className="text-sm font-semibold text-white">Form ADV and Form CRS</p>
      <p className="mt-1 text-xs text-white/45">Your SEC CRD number links your current filings, so delivered copies always match what's on file. Broker-dealers: use your firm's BrokerCheck CRS.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input className={`${input} max-w-[180px]`} placeholder="Firm CRD number" disabled={!canEdit} value={crd} onChange={(e) => setCrd(e.target.value)} />
        {canEdit && <button onClick={saveCrd} className="rounded-lg px-3 py-2 text-xs font-semibold text-white" style={primary}>Save</button>}
        {links && <><a href={links.adv} target="_blank" rel="noreferrer" className="text-xs text-[hsl(197,92%,68%)] underline">Form ADV (SEC)</a><a href={links.crs} target="_blank" rel="noreferrer" className="text-xs text-[hsl(197,92%,68%)] underline">Form CRS (PDF)</a></>}
      </div>
    </div>
  );
}

// ── Contact Rules ──
export function ContactRules() {
  const me = useMe();
  const { s, save } = useSettings();
  const [dnc, setDnc] = useState<{ id: string; phone_normalized: string | null; email_normalized: string | null; channel: string | null; reason: string | null; created_at: string }[] | null>(null);
  const [team, setTeam] = useState<{ full_name: string | null; email: string; position: string; states: string | null }[]>([]);
  const [add, setAdd] = useState("");
  const [hours, setHours] = useState({ start: "08:00", end: "21:00", a2p: "" });
  const load = useCallback(async () => {
    const [{ data: d }, { data: t }] = await Promise.all([
      db.from("firm_dnc").select("id, phone_normalized, email_normalized, channel, reason, created_at").order("created_at", { ascending: false }).limit(2000),
      db.from("firm_team_members").select("full_name, email, position, states").neq("status", "removed"),
    ]);
    setDnc(d || []); setTeam(t || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (s) setHours({ start: s.calling_start, end: s.calling_end, a2p: s.a2p_status || "" }); }, [s]);
  const addNumbers = async () => {
    const parts = add.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
    const nums = [...new Set(parts.filter((x) => !x.includes("@")).map((x) => normalizePhone(x)).filter((x) => x.length === 10))];
    const mails = [...new Set(parts.filter((x) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(x)).map((x) => x.toLowerCase()))];
    if (!nums.length && !mails.length) { toast.error("Enter 10-digit numbers or email addresses"); return; }
    if (nums.length) {
      const { error } = await db.from("firm_dnc").upsert(nums.map((n) => ({ phone_normalized: n, reason: "Added in Contact Rules", channel: "manual", added_by: me.uid })), { onConflict: "client_id,phone_normalized", ignoreDuplicates: true });
      if (error) { toast.error(error.message); return; }
    }
    const have = new Set((dnc || []).map((d) => d.email_normalized).filter(Boolean));
    const newMails = mails.filter((m) => !have.has(m));
    if (newMails.length) {
      const { error } = await db.from("firm_dnc").insert(newMails.map((m) => ({ email_normalized: m, reason: "Added in Contact Rules", channel: "manual", added_by: me.uid })));
      if (error) { toast.error(error.message); return; }
    }
    toast.success(`${nums.length + mails.length} added: no calls, texts or emails`); setAdd(""); load();
  };
  return (
    <div className="space-y-6">
      <NewLightHero title="Contact Rules" subtitle="Do-not-call, calling hours, licensed states and texting registration in one place. The Dialer checks these on every call." />
      <DoneForYou does="we run the Do Not Call registry check every month, register your texting, and set calling hours and your phone numbers." you="your registry account login, entered with us on a call." />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
          <p className="text-sm font-semibold text-white">Calling hours and texting</p>
          <p className="mt-1 text-xs text-white/45">In the called person's time zone. Federal rules allow 8 AM to 9 PM; the Dialer also applies each state's stricter hours, Sunday and holiday bans, and 3 calls per person per 24 hours.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="text-[11px] text-white/50">Start<input type="time" className={input} disabled={!me.decide} value={hours.start} onChange={(e) => setHours({ ...hours, start: e.target.value })} /></label>
            <label className="text-[11px] text-white/50">End<input type="time" className={input} disabled={!me.decide} value={hours.end} onChange={(e) => setHours({ ...hours, end: e.target.value })} /></label>
          </div>
          <label className="mt-2 block text-[11px] text-white/50">Texting registration (A2P 10DLC)
            <select className={input} disabled={!me.decide} value={hours.a2p} onChange={(e) => setHours({ ...hours, a2p: e.target.value })}>
              <option value="">Not started</option><option value="submitted">Submitted</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
            </select>
          </label>
          {me.decide && <button onClick={() => save({ calling_start: hours.start, calling_end: hours.end, a2p_status: hours.a2p || null })} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-white" style={primary}>Save</button>}
          {hours.a2p !== "approved" && <p className="mt-2 text-[11px] text-amber-200/80">Business texting stays off until registration is approved.</p>}
        </div>
        <div className="rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
          <p className="text-sm font-semibold text-white">Licensed states by person</p>
          <div className="mt-2 divide-y divide-white/5">
            {team.length === 0 ? <p className="text-sm text-white/45">Add your team in Positions & Access.</p> : team.map((t) => (
              <div key={t.email} className="flex justify-between gap-2 py-2 text-sm"><span className="truncate text-white/80">{t.full_name || t.email}</span><span className="shrink-0 text-white/50">{t.states || "Not set"}</span></div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-white/40">Set states on each person in Positions & Access. Salespeople can't dial states they aren't licensed in.</p>
        </div>
      </div>
      <DncRegistryCard canEdit={me.decide} />
      <MessagesCard canEdit={me.decide} uid={me.uid} />
      <SendingDomainCard />
      <VoiceSetupPanel clientId={getAccountScope()!.clientId} title="In-app calling (NewLight staff)" />
      <div className="rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
        <p className="text-sm font-semibold text-white">Do-not-contact list <span className="text-white/40">· {dnc?.length ?? "…"}</span></p>
        <p className="mt-1 text-xs text-white/45">One list for calls, texts and email. A STOP reply, an email unsubscribe or "don't call me" on a call adds the person here, with their other numbers and addresses.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <textarea className={`${input} min-h-[60px] max-w-md`} placeholder="Paste numbers or emails, one per line" value={add} onChange={(e) => setAdd(e.target.value)} />
          <button onClick={addNumbers} className="self-start rounded-lg px-3 py-2 text-xs font-semibold text-white" style={primary}>Add to do-not-contact</button>
        </div>
        <div className="mt-3 max-h-72 overflow-auto">
          {(dnc || []).slice(0, 300).map((d) => (
            <div key={d.id} className="flex justify-between border-t border-white/5 py-1.5 text-xs text-white/65"><span>{d.phone_normalized ? `(${d.phone_normalized.slice(0, 3)}) ${d.phone_normalized.slice(3, 6)}-${d.phone_normalized.slice(6)}` : d.email_normalized}</span><span className="text-white/40">{d.reason || ""} · {new Date(d.created_at).toLocaleDateString()}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── The firm's own sending domain (Dec 23 2026): NewLight staff add it; the firm adds the DNS records. ──
function SendingDomainCard() {
  const { isAdmin } = useWorkspace();
  const [s, setS] = useState<{ sending_domain: string | null; sending_domain_status: string | null; sending_domain_records: any[] | null; sending_local: string | null } | null>(null);
  const [domain, setDomain] = useState(""); const [local, setLocal] = useState("team"); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await db.from("firm_compliance_settings").select("sending_domain, sending_domain_status, sending_domain_records, sending_local").maybeSingle();
    setS(data || null); if (data?.sending_domain) setDomain(data.sending_domain); if (data?.sending_local) setLocal(data.sending_local);
  }, []);
  useEffect(() => { load(); }, [load]);
  const call = async (action: string) => {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("firm-sending-domain", { body: { client_id: getAccountScope()!.clientId, action, domain, local } });
    setBusy(false);
    if (error || data?.error) toast.error(data?.error || error?.message); else { toast.success(action === "check" ? `Status: ${data.status}` : "Saved"); load(); }
  };
  const st = s?.sending_domain_status;
  return (
    <div className="rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
      <p className="text-sm font-semibold text-white">Your own email address</p>
      <p className="mt-1 text-xs text-white/45">{st === "verified" ? `Meeting emails come from ${s?.sending_local || "team"}@${s?.sending_domain}.` : "Meeting emails come from NewLight's address under your firm's name until your domain is verified. NewLight sets this up with you."}</p>
      {s?.sending_domain && <p className="mt-2 text-xs text-white/70">{s.sending_domain} · {st === "verified" ? "Verified" : st === "pending" || st === "not_started" ? "Waiting for the DNS records" : st || "Not set up"}</p>}
      {Array.isArray(s?.sending_domain_records) && st !== "verified" && s!.sending_domain_records!.length > 0 && (
        <div className="mt-2 overflow-x-auto"><table className="text-[11px] text-white/70"><tbody>
          {s!.sending_domain_records!.map((r: any, i: number) => <tr key={i}><td className="pr-3">{r.type}</td><td className="pr-3 break-all">{r.name}</td><td className="break-all">{r.value}</td></tr>)}
        </tbody></table><p className="mt-1 text-[11px] text-white/40">Add these at the firm's domain provider (GoDaddy, Cloudflare…), then check again.</p></div>
      )}
      {isAdmin && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input className={`${input} max-w-[110px]`} value={local} onChange={(e) => setLocal(e.target.value)} placeholder="team" />
          <span className="text-white/40">@</span>
          <input className={`${input} max-w-[220px]`} value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="theirfirm.com" />
          <button disabled={busy} onClick={() => call("add")} className="rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50" style={primary}>{s?.sending_domain ? "Update" : "Add domain"}</button>
          {s?.sending_domain && <button disabled={busy} onClick={() => call("check")} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/80">Check now</button>}
        </div>
      )}
    </div>
  );
}

// ── Meeting messages: sender, replies, archive copy and video rooms (Dec 23 2026, Phase 2) ──
// Every confirmation, moved, cancelled and reminder email goes out under the firm's name from NewLight's verified
// address, replies go to the salesperson (or the firm's address), and a copy goes to the firm's archive vendor.
export const validEmail = (x: string) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i.test(x.trim());
export const validRoom = (x: string) => /^https:\/\/([\w-]+\.)*(zoom\.us|teams\.microsoft\.com|teams\.live\.com|meet\.google\.com|webex\.com)\//i.test(x.trim());
function MessagesCard({ canEdit, uid }: { canEdit: boolean; uid: string | null }) {
  const [f, setF] = useState({ sender_name: "", reply_to_email: "", archive_email: "" });
  const [team, setTeam] = useState<{ id: string; user_id: string | null; full_name: string | null; email: string; meeting_room_url: string | null }[]>([]);
  const [rooms, setRooms] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    const [{ data: c }, { data: t }] = await Promise.all([
      db.from("firm_compliance_settings").select("sender_name, reply_to_email, archive_email").maybeSingle(),
      db.from("firm_team_members").select("id, user_id, full_name, email, meeting_room_url").neq("status", "removed").order("full_name"),
    ]);
    setF({ sender_name: c?.sender_name || "", reply_to_email: c?.reply_to_email || "", archive_email: c?.archive_email || "" });
    setTeam(t || []); setRooms(Object.fromEntries((t || []).map((x: any) => [x.id, x.meeting_room_url || ""])));
  }, []);
  useEffect(() => { load(); }, [load]);
  const saveFirm = async () => {
    for (const k of ["reply_to_email", "archive_email"] as const) if (f[k] && !validEmail(f[k])) { toast.error("Check the email addresses"); return; }
    const { error } = await db.from("firm_compliance_settings").upsert({ sender_name: f.sender_name.trim() || null, reply_to_email: f.reply_to_email.trim() || null, archive_email: f.archive_email.trim() || null, updated_at: new Date().toISOString() }, { onConflict: "client_id" });
    if (error) toast.error(error.message); else toast.success("Saved");
  };
  const saveRoom = async (id: string) => {
    const v = (rooms[id] || "").trim();
    if (v && !validRoom(v)) { toast.error("Use a Zoom, Teams, Google Meet or Webex link starting with https://"); return; }
    const mine = team.find((t) => t.id === id)?.user_id === uid;
    const { error } = canEdit
      ? await db.from("firm_team_members").update({ meeting_room_url: v || null }).eq("id", id)
      : mine ? await db.rpc("firm_set_my_room", { p_client_id: getAccountScope()!.clientId, p_url: v || null }) : { error: { message: "Managers only" } };
    if (error) toast.error(error.message); else toast.success("Meeting link saved");
  };
  return (
    <div className="rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
      <p className="text-sm font-semibold text-white">Meeting messages</p>
      <p className="mt-1 text-xs text-white/45">Confirmations, moved and cancelled notices and reminders use only wording approved in your library. Approved wording can use {"{meeting_link}"}. Forms are filled by your salespeople on the call, never sent to prospects.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <label className="text-[11px] text-white/50">Sender name<input className={input} disabled={!canEdit} placeholder="Your firm's name" value={f.sender_name} onChange={(e) => setF({ ...f, sender_name: e.target.value })} /></label>
        <label className="text-[11px] text-white/50">Replies go to<input className={input} disabled={!canEdit} placeholder="Each salesperson's own email" value={f.reply_to_email} onChange={(e) => setF({ ...f, reply_to_email: e.target.value })} /></label>
        <label className="text-[11px] text-white/50">Archive copy (Smarsh, Global Relay…)<input className={input} disabled={!canEdit} placeholder="journal address from your archive vendor" value={f.archive_email} onChange={(e) => setF({ ...f, archive_email: e.target.value })} /></label>
      </div>
      {canEdit && <button onClick={saveFirm} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-white" style={primary}>Save</button>}
      <p className="mt-4 text-xs font-semibold text-white/70">Video link for each person's meetings</p>
      <p className="text-[11px] text-white/40">Their fixed Zoom, Teams or Google Meet room. A meeting with its own Zoom link uses that one instead.</p>
      <div className="mt-2 divide-y divide-white/5">
        {team.map((t) => (canEdit || t.user_id === uid) && (
          <div key={t.id} className="flex flex-wrap items-center gap-2 py-2">
            <span className="w-40 truncate text-sm text-white/80">{t.full_name || t.email}</span>
            <input className={`${input} min-w-[240px] flex-1`} placeholder="https://zoom.us/j/… or https://meet.google.com/…" value={rooms[t.id] || ""} onChange={(e) => setRooms({ ...rooms, [t.id]: e.target.value })} />
            <button onClick={() => saveRoom(t.id)} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/80">Save</button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── National Do Not Call registry (Dec 16 2026) ──
// Each firm keeps its own registry subscription (SAN) and checks its lead lists at least every 31 days. The
// Dialer blocks consumer calls once that date is older than 31 days, unless the firm only calls businesses.
export const registryFresh = (checkedOn: string | null | undefined, now = new Date()) =>
  !!checkedOn && (now.getTime() - new Date(`${checkedOn}T12:00:00Z`).getTime()) / 86400000 <= 31;

function DncRegistryCard({ canEdit }: { canEdit: boolean }) {
  const [v, setV] = useState<{ san: string; checked: string; bizOnly: boolean } | null>(null);
  useEffect(() => {
    db.from("firm_compliance_settings").select("dnc_registry_san, dnc_registry_checked_on, calls_businesses_only").maybeSingle()
      .then(({ data }: any) => setV({ san: data?.dnc_registry_san || "", checked: data?.dnc_registry_checked_on || "", bizOnly: !!data?.calls_businesses_only }));
  }, []);
  // Dec 26 2026: every hook sits above the early return (a hook after it crashed Contact Rules, React #310).
  const [up, setUp] = useState<{ done: number; total: number } | null>(null);
  if (!v) return null;
  const fresh = registryFresh(v.checked);
  const days = v.checked ? Math.floor((Date.now() - new Date(`${v.checked}T12:00:00Z`).getTime()) / 86400000) : null;
  // Dec 23 2026: upload the registry's number files (area codes you call). Every number lands on the firm's
  // do-not-call list, which the Dialer, the lead pool and the signal-lead import all skip; the check date becomes today.
  const uploadRegistry = async (files: FileList | null) => {
    if (!files?.length) return;
    const nums = new Set<string>();
    for (const f of Array.from(files)) for (const n of registryNumbers(await f.text())) nums.add(n);
    const list = [...nums];
    if (!list.length) { toast.error("No 10-digit phone numbers found in that file."); return; }
    setUp({ done: 0, total: list.length });
    for (let i = 0; i < list.length; i += 1000) {
      const { error } = await db.from("firm_dnc").upsert(list.slice(i, i + 1000).map((n) => ({ phone_normalized: n, reason: "National DNC registry" })), { onConflict: "client_id,phone_normalized", ignoreDuplicates: true });
      if (error) { toast.error(error.message); setUp(null); return; }
      setUp({ done: Math.min(i + 1000, list.length), total: list.length });
    }
    const today = new Date().toISOString().slice(0, 10);
    setV((x) => (x ? { ...x, checked: today } : x));
    await db.from("firm_compliance_settings").upsert({ dnc_registry_checked_on: today, updated_at: new Date().toISOString() }, { onConflict: "client_id" });
    toast.success(`${list.length.toLocaleString()} registry numbers added to your do-not-call list.`);
    setUp(null);
  };
  const saveIt = async () => {
    const { error } = await db.from("firm_compliance_settings").upsert({ dnc_registry_san: v.san.trim() || null, dnc_registry_checked_on: v.checked || null, calls_businesses_only: v.bizOnly, updated_at: new Date().toISOString() }, { onConflict: "client_id" });
    if (error) toast.error(error.message); else toast.success("Saved. The Dialer uses this right away after a page refresh.");
  };
  return (
    <div className={`rounded-2xl border p-4 sm:p-5 ${v.bizOnly || fresh ? "border-white/10" : "border-amber-400/40"}`} style={card}>
      <p className="text-sm font-semibold text-white">National Do Not Call registry</p>
      <p className="mt-1 text-xs text-white/50">
        Calling consumers? Federal rules require your firm to have its own registry subscription and to check your lists against it at least every 31 days.
        Register at telemarketing.donotcall.gov, check your lists (or have your list vendor do it), then record the date here.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="text-[11px] text-white/50">Subscription account number (SAN)<input className={input} disabled={!canEdit} value={v.san} onChange={(e) => setV({ ...v, san: e.target.value })} placeholder="From the registry site" /></label>
        <label className="text-[11px] text-white/50">Lists last checked on<input type="date" className={input} disabled={!canEdit} value={v.checked} onChange={(e) => setV({ ...v, checked: e.target.value })} /></label>
      </div>
      <label className="mt-2 flex items-center gap-2 text-xs text-white/70"><input type="checkbox" disabled={!canEdit} checked={v.bizOnly} onChange={(e) => setV({ ...v, bizOnly: e.target.checked })} /> We only call businesses, not consumers</label>
      <p className={`mt-2 text-[11px] ${v.bizOnly || fresh ? "text-emerald-300/80" : "text-amber-200/90"}`}>
        {v.bizOnly ? "Business-only calling: registry checks aren't enforced. Make sure this is true." : fresh ? `Checked ${days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`}. Next check due within ${31 - (days || 0)} days.` : v.checked ? `Last check was ${days} days ago: consumer calls are blocked until you check again.` : "No registry check recorded: consumer calls are blocked."}
      </p>
      {canEdit && <button onClick={saveIt} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-white" style={primary}>Save</button>}
      {canEdit && <label className="mt-3 block text-[11px] text-white/55">Upload the registry's number files (text or CSV, the area codes you call). Numbers are added to your do-not-call list and today becomes the check date.
        <input type="file" accept=".txt,.csv" multiple disabled={!!up} onChange={(e) => uploadRegistry(e.target.files)} className="mt-1 block text-xs text-white/70" /></label>}
      {up && <p className="mt-1 text-[11px] text-white/60">Adding numbers… {up.done.toLocaleString()} of {up.total.toLocaleString()}</p>}
    </div>
  );
}

/** Registry download → 10-digit numbers (one per line or comma-separated; "805,5551234" area-code splits too). */
export function registryNumbers(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const digits = line.replace(/\D/g, "");
    if (digits.length === 10) out.push(digits);
    else if (digits.length === 11 && digits.startsWith("1")) out.push(digits.slice(1));
    else for (const m of line.match(/\d{10}/g) || []) out.push(m);
  }
  return out;
}

// ── Reviews & Testimonials ──
export function ReviewsPolicy() {
  const me = useMe();
  const { s, save } = useSettings();
  const [policy, setPolicy] = useState("");
  const [sites, setSites] = useState("");
  useEffect(() => { if (s) { setPolicy(s.review_policy || ""); setSites((s.review_sites || []).join(", ")); } }, [s]);
  return (
    <div className="space-y-6">
      <NewLightHero title="Reviews & Testimonials" subtitle="Which review sites you use, how reviews may be shown, and the disclosures that go with them." />
      <div className="rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
        <label className="text-[11px] text-white/50">Review sites compliance allows<input className={input} disabled={!me.decide} value={sites} onChange={(e) => setSites(e.target.value)} placeholder="Google, Wealthtender, SmartAsset" /></label>
        <label className="mt-3 block text-[11px] text-white/50">Our policy
          <textarea className={`${input} min-h-[160px]`} disabled={!me.decide} value={policy} onChange={(e) => setPolicy(e.target.value)} placeholder="e.g. We ask every client for a review without scripting it. We never pay for reviews. Displayed reviews carry the testimonial disclosure. We show all reviews, not just good ones." />
        </label>
        {me.decide && <button onClick={() => save({ review_policy: policy, review_sites: sites.split(",").map((x) => x.trim()).filter(Boolean) })} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-white" style={primary}>Save</button>}
      </div>
      <p className="text-[11px] text-white/40">Reminder: testimonials need client/non-client and compensation disclosures (SEC Marketing Rule); insurance referral rewards must be a fixed amount not tied to a sale (NAIC 880). Not legal advice.</p>
    </div>
  );
}

// ── Exam Export ──
// Dec 23 2026 (Phase 1): every record type an examiner asks for, one CSV each or all of them in one zip per date range.
const EXAM_ITEMS: [string, string, string][] = [
  ["approvals", "Approvals log", "Every submission with its wording, who approved it and when."],
  ["messages", "Emails & texts sent", "Every email and text the app sent for the firm, with the full wording."],
  ["calls", "Call log", "Every call outcome by salesperson."],
  ["meetings", "Meetings", "Every meeting with attendance and outcome."],
  ["forms", "Form answers", "Every form a prospect or client filled in, with their answers."],
  ["changes", "Record changes", "Who changed or deleted which record, when, before and after."],
  ["logins", "Sign-ins", "Every sign-in with whether the authenticator step was passed."],
  ["ai", "AI & compliance checks", "Every draft checked by the rules and AI review, with the verdict."],
  ["documents", "Document index", "Every stored document with its category, hold and keep-until date."],
  ["voice", "In-app calls", "Every call placed from the browser: who, to which number, when, how long, whether it was recorded and any warnings."],
  ["intake", "Lead arrivals & consent", "Every lead that came in (webhook, CSV, vendors) with its consent wording, certificate and what happened to it."],
  ["dnc", "Do-not-call list", "Every number on the firm's list and when it was added."],
  ["team", "Team & access", "Everyone with access, their position and licensed states."],
];

export function ExamExport() {
  const scope = getAccountScope()!;
  const [from, setFrom] = useState(() => new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState<string | null>(null);
  const base = `${scope.name.replace(/[^\w]+/g, "-")}`;
  const save = (name: string, blob: Blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const end = `${to}T23:59:59`;
  const build = async (k: string): Promise<[string, string]> => {
    if (k === "approvals") {
      const { data } = await db.from("firm_marketing_approvals").select("*").gte("submitted_at", from).lte("submitted_at", end).order("submitted_at");
      return ["approvals", toCsv(data || [], ["submitted_at", "title", "kind", "channel", "status", "submitted_by", "ai_assisted", "ai_tool", "reviewer", "approved_at", "bd_reviewer", "bd_approved_at", "first_used_at", "last_used_at", "decision_note", "content", "link"])];
    }
    if (k === "messages") {
      const { data } = await db.rpc("firm_sent_messages", { p_client_id: scope.clientId, p_from: from, p_to: end });
      return ["emails-and-texts", toCsv(data || [], ["sent_at", "channel", "template", "recipient", "status", "subject", "body"])];
    }
    if (k === "calls") {
      const { data } = await db.from("bdr_call_outcomes").select("logged_at, bdr_user_id, lead_id, outcome, objection_type").gte("logged_at", from).lte("logged_at", end).order("logged_at").limit(50000);
      return ["call-log", toCsv(data || [], ["logged_at", "bdr_user_id", "lead_id", "outcome", "objection_type"])];
    }
    if (k === "meetings") {
      const { data } = await db.from("bdr_calendar_events").select("starts_at, ends_at, user_id, lead_id, title, meeting_kind, attendance, outcome, metadata").gte("starts_at", from).lte("starts_at", end).order("starts_at").limit(20000);
      const rows = (data || []).map((r: any) => { const c = r.metadata?.recording_consent; return { ...r, recording_consent: c ? `${c.answer} (${c.how}, ${c.at})` : "" }; });
      return ["meetings", toCsv(rows, ["starts_at", "ends_at", "user_id", "lead_id", "title", "meeting_kind", "attendance", "outcome", "recording_consent"])];
    }
    if (k === "forms") {
      const { data } = await db.from("firm_form_submissions").select("created_at, form_id, household_id, lead_id, contact_name, email, phone, answers, filled_by, fill_method, recording_ref, agreed_at").gte("created_at", from).lte("created_at", end).order("created_at").limit(20000);
      return ["form-answers", toCsv((data || []).map((r: any) => ({ ...r, answers: JSON.stringify(r.answers ?? {}) })), ["created_at", "form_id", "household_id", "lead_id", "contact_name", "email", "phone", "filled_by", "fill_method", "recording_ref", "agreed_at", "answers"])];
    }
    if (k === "changes") {
      const { data } = await db.from("firm_change_log").select("changed_at, table_name, row_id, action, changed_by, before, after").eq("internal", false).gte("changed_at", from).lte("changed_at", end).order("changed_at").limit(50000);
      return ["record-changes", toCsv((data || []).map((r: any) => ({ ...r, before: r.before ? JSON.stringify(r.before) : "", after: r.after ? JSON.stringify(r.after) : "" })), ["changed_at", "table_name", "row_id", "action", "changed_by", "before", "after"])];
    }
    if (k === "logins") {
      const { data } = await db.from("firm_login_log").select("signed_in_at, user_id, aal, user_agent").gte("signed_in_at", from).lte("signed_in_at", end).order("signed_in_at").limit(50000);
      return ["sign-ins", toCsv((data || []).map((r: any) => ({ ...r, two_step: r.aal === "aal2" ? "yes" : "no" })), ["signed_in_at", "user_id", "two_step", "user_agent"])];
    }
    if (k === "ai") {
      const { data } = await db.from("compliance_scan_log").select("created_at, user_id, module, channel, regime, title, verdict, rules_version, content").gte("created_at", from).lte("created_at", end).order("created_at").limit(20000);
      return ["ai-and-compliance-checks", toCsv(data || [], ["created_at", "user_id", "module", "channel", "regime", "title", "verdict", "rules_version", "content"])];
    }
    if (k === "documents") {
      const { data } = await db.from("firm_vault_items").select("created_at, title, category, household_id, mime_type, size_bytes, legal_hold, retain_until, uploaded_by, storage_path").order("created_at").limit(20000);
      return ["document-index", toCsv(data || [], ["created_at", "title", "category", "household_id", "mime_type", "size_bytes", "legal_hold", "retain_until", "uploaded_by", "storage_path"])];
    }
    if (k === "voice") {
      const { data } = await db.from("voice_calls").select("created_at, user_id, lead_id, to_number, from_number, status, duration_sec, record, consent_need, recording_sid, warnings").eq("client_id", scope.clientId).gte("created_at", from).lte("created_at", end).neq("status", "prepared").order("created_at").limit(50000);
      return ["in-app-calls", csvOf(["placed_at", "salesperson", "lead_id", "to", "from", "status", "seconds", "recorded", "consent_need", "recording_id", "warnings"], (data || []).map((r: any) => [r.created_at, r.user_id, r.lead_id, r.to_number, r.from_number, r.status, r.duration_sec, r.record ? "yes" : "", r.consent_need, r.recording_sid, (r.warnings || []).join("; ")]))];
    }
    if (k === "intake") {
      const { data } = await db.from("firm_lead_intake").select("received_at, pipe, vendor, vendor_lead_id, status, note, is_test, normalized").eq("client_id", scope.clientId).gte("received_at", from).lte("received_at", end).order("received_at").limit(50000);
      return ["lead-arrivals-and-consent", consentCsv(data || [])];
    }
    if (k === "dnc") {
      const { data } = await db.from("firm_dnc").select("phone_normalized, email_normalized, channel, reason, created_at").order("created_at");
      return ["do-not-contact", toCsv(data || [], ["phone_normalized", "email_normalized", "channel", "reason", "created_at"])];
    }
    const { data } = await db.from("firm_team_members").select("full_name, email, position, license, states, status, invited_at, created_at");
    return ["team-and-access", toCsv(data || [], ["full_name", "email", "position", "license", "states", "status", "invited_at", "created_at"])];
  };
  const pull = async (k: string) => {
    setBusy(k);
    try {
      const [name, csv] = await build(k);
      save(`${base}-${name}-${from}-to-${to}.csv`, new Blob([csv], { type: "text/csv" }));
    } catch (e) { toast.error("Export failed", { description: (e as Error).message }); } finally { setBusy(null); }
  };
  const pullAll = async () => {
    setBusy("all");
    try {
      const files = [];
      for (const [k] of EXAM_ITEMS) { const [name, csv] = await build(k); files.push({ name: `${name}.csv`, data: csv }); }
      files.push({ name: "README.txt", data: `${scope.name} records, ${from} to ${to}.\nExported ${new Date().toISOString()}.\nEach CSV is one record type; times are UTC.\n` });
      save(`${base}-exam-records-${from}-to-${to}.zip`, new Blob([zipFiles(files) as BlobPart], { type: "application/zip" }));
    } catch (e) { toast.error("Export failed", { description: (e as Error).message }); } finally { setBusy(null); }
  };
  return (
    <div className="space-y-6">
      <NewLightHero title="Exam Export" subtitle="Download your records for an exam or audit." />
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-[11px] text-white/50">From<input type="date" className={input} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-[11px] text-white/50">To<input type="date" className={input} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button disabled={!!busy} onClick={pullAll} className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50" style={primary}><Download className="h-3.5 w-3.5" /> {busy === "all" ? "Building…" : "Everything (.zip)"}</button>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {EXAM_ITEMS.map(([k, l, d]) => (
          <div key={k} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 p-4" style={card}>
            <div className="min-w-0"><p className="text-sm font-semibold text-white">{l}</p><p className="text-xs text-white/45">{d}</p></div>
            <button disabled={!!busy} onClick={() => pull(k)} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 px-3 py-2 text-xs text-white/80 disabled:opacity-50"><Download className="h-3.5 w-3.5" /> {busy === k ? "…" : "CSV"}</button>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-white/40"><ClipboardCheck className="mr-1 inline h-3 w-3" />Regulated records (approvals, form answers, calls, meetings, documents) can't be deleted for 6 years; every other change keeps its before-and-after in Record changes.</p>
    </div>
  );
}
