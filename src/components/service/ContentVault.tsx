import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertOctagon, Check, CheckCheck, FileText, Film, Globe, Image as ImageIcon, Loader2, RefreshCw, ScanSearch, Send, ShieldCheck, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { ExampleRows } from "@/components/ui/ExampleRows";
import { runComplianceCheck } from "@/components/compliance/ComplianceChecker";
import { regimeFor, type Channel } from "@/lib/compliance/rules";
import { contentHash, scanContent } from "@/lib/compliance/scan";
import { moduleTitle, MODULE_SLUGS } from "@/lib/serviceOps";
import { CONTENT_KINDS, STAGES, contentText, fixReasons, needsManualCheck, stageOf, type VaultCompliance, type VaultItem, type VaultStage } from "@/lib/contentVault";

/**
 * Content Vault (Dec 17 2026): every post, article, page, ad, landing page, email, form, video and image for a client
 * moves Fix ← Pending → Checked ✓ → Firm approved → Approved ✓✓. Scan runs the compliance check (rules + AI; web
 * pages are read live from their URL); video and images get a manual check. NewLight staff give the final approval.
 * Rules in src/lib/contentVault.ts. Used in AI Growth Advisor → Content Vault and in each module (filtered).
 */
const db = supabase as any;
const card = "rounded-2xl border border-white/10 bg-white/[0.03]";
const CHANNEL: Record<string, Channel> = { "social-media": "social", ads: "ads", website: "website", "landing-pages": "landing", seo: "seo", "ai-visibility": "seo", funnels: "email", "market-research": "research" };
const STAGE_TONE: Record<VaultStage, string> = { fix: "border-red-500/50", pending: "border-white/15", checked: "border-sky-400/40", firm_approved: "border-violet-400/40", approved: "border-emerald-400/50" };
const STAGE_HEAD: Record<VaultStage, string> = { fix: "text-red-300", pending: "text-white/70", checked: "text-sky-300", firm_approved: "text-violet-300", approved: "text-emerald-300" };
const PAGE_KINDS = new Set(["page", "landing_page", "site"]);
const urlOf = (d: Record<string, any>) => [d?.url, d?.page_url, d?.link, d?.live_url, d?.landing_url].find((u) => typeof u === "string" && /^https?:\/\//i.test(u)) || null;

export function ContentVault({ clientId, module, compact = false }: { clientId?: string | null; module?: string; compact?: boolean }) {
  const scope = getAccountScope();
  const staff = !scope;
  const { user } = useWorkspace() as any;
  const [items, setItems] = useState<VaultItem[] | null>(null);
  const [clients, setClients] = useState<Map<string, { name: string; firm_type: string | null }>>(new Map());
  const [fClient, setFClient] = useState<string>(clientId || "");
  const [fModule, setFModule] = useState<string>(module || "");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [useAi, setUseAi] = useState(true);
  const [me, setMe] = useState<string>("NewLight");

  useEffect(() => { if (user?.id) db.from("employee_profiles").select("full_name").eq("user_id", user.id).maybeSingle().then(({ data }: any) => data?.full_name && setMe(String(data.full_name).replace(/\s*\(.*?\)\s*$/, ""))); }, [user?.id]);

  const load = useCallback(async () => {
    let r = db.from("svc_records").select("id, client_id, module, kind, title, status, data, created_at, updated_at").in("kind", CONTENT_KINDS).neq("status", "archived").order("updated_at", { ascending: false }).limit(1000);
    let a = db.from("svc_assets").select("id, client_id, module, kind, name, status, url, note, meta, mime, storage_path, created_at, updated_at").neq("status", "archived").is("parent_id", null).order("updated_at", { ascending: false }).limit(1000);
    const cid = clientId || fClient, mod = module || fModule;
    if (cid) { r = r.eq("client_id", cid); a = a.eq("client_id", cid); }
    if (mod) { r = r.eq("module", mod); a = a.eq("module", mod); }
    const [{ data: rs }, { data: as }] = await Promise.all([r, a]);
    const list: VaultItem[] = [
      ...((rs || []) as any[]).map((x) => ({ id: x.id, source: "record" as const, client_id: x.client_id, module: x.module, kind: x.kind, title: x.title, status: x.status, url: urlOf(x.data || {}),
        text: contentText({ title: x.title, data: x.data }), media: false, meta: x.data || {}, created_at: x.created_at, updated_at: x.updated_at })),
      ...((as || []) as any[]).map((x) => ({ id: x.id, source: "asset" as const, client_id: x.client_id, module: x.module, kind: x.kind, title: x.name, status: x.status, url: x.kind === "page" ? x.url : null,
        text: contentText({ title: x.name, data: { caption: x.meta?.caption, copy: x.meta?.copy, alt: x.meta?.alt }, note: x.note }), media: ["image", "video", "audio", "design"].includes(x.kind),
        meta: x.meta || {}, created_at: x.created_at, updated_at: x.updated_at, mime: x.mime, storage_path: x.storage_path })),
    ];
    setItems(list);
    const ids = Array.from(new Set(list.map((i) => i.client_id)));
    if (staff && !clients.size) {
      const { data: cl } = await db.from("clients").select("id, business_name, firm_type").neq("status", "archived").order("business_name").limit(500);
      setClients(new Map(((cl || []) as any[]).map((c) => [c.id, { name: c.business_name, firm_type: c.firm_type }])));
    } else if (!staff && ids.length) {
      setClients(new Map([[scope!.clientId, { name: scope!.name || "Your firm", firm_type: scope!.firmType || null }]]));
    }
  }, [clientId, module, fClient, fModule, staff]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  const save = async (i: VaultItem, patch: Record<string, any>, extra: Record<string, any> = {}) => {
    const merged = { ...(i.meta || {}), ...patch };
    const q = i.source === "record" ? db.from("svc_records").update({ data: merged, updated_at: new Date().toISOString(), ...extra }).eq("id", i.id)
      : db.from("svc_assets").update({ meta: merged, updated_at: new Date().toISOString(), ...extra }).eq("id", i.id);
    const { error } = await q;
    if (error) throw new Error(error.message);
  };

  const scan = async (i: VaultItem, quiet = false) => {
    if (needsManualCheck(i)) { if (!quiet) toast("Video and image files need a manual check: open it and press Pass or Fail."); return; }
    setBusy(i.id);
    try {
      const firm = clients.get(i.client_id);
      const regime = regimeFor(firm?.firm_type);
      let text = i.text, pageUrl: string | null = null;
      if (i.url && (PAGE_KINDS.has(i.kind) || i.source === "asset")) {
        const { data } = await supabase.functions.invoke("site-compliance-crawl", { body: { url: i.url, max_pages: 1 } });
        const pg = (data as any)?.pages?.[0];
        if (pg?.text) { text = `${i.text}\n${pg.description || ""}\n${pg.text}`; pageUrl = pg.url; }
      }
      const o = await runComplianceCheck({ text, channel: CHANNEL[i.module] || "other", regime, clientId: i.client_id, module: "content-vault", title: i.title, firmName: firm?.name, ai: useAi });
      const c: VaultCompliance = {
        verdict: o.verdict, hash: contentHash(i.text), checked_at: new Date().toISOString(), checked_by: user?.id || null, checked_name: staff ? me : (scope?.name || "Firm"),
        hits: o.result.hits.map((h) => ({ sev: h.sev, label: h.label, text: h.text, fix: h.fix })), ai: (o.ai || []).map((a) => ({ severity: a.severity, label: a.label, quote: a.quote, fix: a.fix })), url: pageUrl,
      };
      await save(i, { compliance: c });
      if (!quiet) (o.verdict === "blocked" || o.verdict === "needs_fixes") ? toast.error(`"${i.title}" failed the check: moved to Fix`) : toast.success(`"${i.title}" passed the check ✓`);
    } catch (e: any) { toast.error(e?.message || "Scan failed"); } finally { setBusy(null); }
  };

  const scanAll = async () => {
    const pend = (items || []).filter((i) => stageOf(i) === "pending" && !needsManualCheck(i));
    if (!pend.length) return toast("Nothing waiting for a scan");
    for (const i of pend) await scan(i, true);
    toast.success(`Scanned ${pend.length} item${pend.length === 1 ? "" : "s"}`);
    load();
  };

  const act = async (i: VaultItem, fn: () => Promise<any>, ok: string) => {
    setBusy(i.id);
    try { await fn(); toast.success(ok); await load(); } catch (e: any) { toast.error(e?.message || "Couldn't save"); } finally { setBusy(null); }
  };
  const manual = (i: VaultItem, pass: boolean) => {
    const note = window.prompt(pass ? "Manual check passed. Anything to note? (optional)" : "What has to change?") ?? null;
    if (note === null) return;
    if (!pass && !note.trim()) return toast.error("Say what has to change");
    act(i, () => save(i, { compliance: { verdict: pass ? "manual_pass" : "manual_fail", manual: true, note: note.trim() || null, hash: contentHash(i.text), checked_at: new Date().toISOString(), checked_by: user?.id || null, checked_name: me } }), pass ? "Marked checked ✓" : "Moved to Fix");
  };
  const sendToFirm = (i: VaultItem) => act(i, () => (i.source === "record" ? db.from("svc_records").update({ status: "in_review", client_visible: true }).eq("id", i.id) : db.from("svc_assets").update({ status: "in_review", client_visible: true }).eq("id", i.id)).then(({ error }: any) => { if (error) throw error; }), "Sent to the firm for approval");
  const firmDecide = (i: VaultItem, d: "approved" | "changes") => {
    const note = d === "changes" ? window.prompt("What should change?") : (staff ? window.prompt("Firm approved: how? (e.g. by email from their CCO)") : "");
    if (note === null || (d === "changes" && !note?.trim())) return;
    act(i, async () => { const { error } = await db.rpc("svc_client_review", { p_kind: i.source, p_id: i.id, p_decision: d, p_note: note || null, p_client_id: i.client_id }); if (error) throw error; }, d === "approved" ? "Firm approval recorded" : "Sent back with notes");
  };
  const finalApprove = (i: VaultItem) => act(i, () => save(i, { final_approved_at: new Date().toISOString(), final_approved_by: user?.id || null, final_approved_name: me, final_hash: contentHash(i.text) }), "Final approval given ✓✓ Good to go");
  const reopen = (i: VaultItem) => act(i, () => save(i, { final_approved_at: null, final_approved_by: null, final_approved_name: null, final_hash: null }), "Final approval removed");

  const byStage = useMemo(() => {
    const m: Record<VaultStage, VaultItem[]> = { fix: [], pending: [], checked: [], firm_approved: [], approved: [] };
    (items || []).forEach((i) => m[stageOf(i)].push(i));
    return m;
  }, [items]);
  const clientName = (id: string) => clients.get(id)?.name || "Client";
  const Icon = (i: VaultItem) => i.kind === "video" ? Film : i.kind === "image" || i.kind === "design" ? ImageIcon : i.url || PAGE_KINDS.has(i.kind) ? Globe : FileText;

  return (
    <div className="space-y-3">
      <div className={`${card} p-3 flex flex-wrap items-center gap-2`}>
        <ShieldCheck className="h-4 w-4 text-sky-300" />
        <p className="text-sm font-semibold text-white mr-2">Content Vault{module ? ` · ${moduleTitle(module)}` : ""}</p>
        {staff && !clientId && (
          <select value={fClient} onChange={(e) => setFClient(e.target.value)} className="bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-white">
            <option value="">All clients</option>{[...clients.entries()].map(([id, c]) => <option key={id} value={id}>{c.name}</option>)}
          </select>
        )}
        {!module && (
          <select value={fModule} onChange={(e) => setFModule(e.target.value)} className="bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-white">
            <option value="">All services</option>{MODULE_SLUGS.map((m) => <option key={m} value={m}>{moduleTitle(m)}</option>)}
          </select>
        )}
        <label className="text-[11px] text-white/60 inline-flex items-center gap-1.5"><input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />AI review</label>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={scanAll} disabled={!!busy} className="rounded-lg bg-sky-500 hover:bg-sky-400 px-3 py-1.5 text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"><ScanSearch className="h-3.5 w-3.5" />Scan all pending ({byStage.pending.filter((i) => !needsManualCheck(i)).length})</button>
          <button type="button" onClick={load} className="rounded-lg p-1.5 text-white/50 hover:text-white" title="Refresh"><RefreshCw className="h-4 w-4" /></button>
        </div>
      </div>

      {items === null ? <p className="text-sm text-white/50">Loading…</p> : (
        <div className={`grid gap-3 ${compact ? "md:grid-cols-2 xl:grid-cols-5" : "lg:grid-cols-5"}`}>
          {STAGES.map((st) => (
            <div key={st.k} className={`${card} p-2.5 border-t-2 ${STAGE_TONE[st.k]}`}>
              <div className="px-1 pb-2">
                <p className={`text-xs font-bold uppercase tracking-wider ${STAGE_HEAD[st.k]}`}>{st.l} <span className="text-white/40">{byStage[st.k].length}</span></p>
                <p className="text-[10px] text-white/40">{st.blurb}</p>
              </div>
              <div className="space-y-1.5">
                {byStage[st.k].length === 0 && <ExampleRows note="Nothing here." rows={[{ primary: st.k === "fix" ? "\"Guaranteed income\" ad" : st.k === "approved" ? "December LinkedIn post" : "Retirement checklist article", secondary: "Cedar Point Wealth · Social Media", meta: st.k === "approved" ? "✓✓" : st.k === "checked" ? "✓" : "" }]} />}
                {byStage[st.k].map((i) => {
                  const I = Icon(i);
                  const c = i.meta?.compliance as VaultCompliance | undefined;
                  const isOpen = open === i.id;
                  return (
                    <div key={`${i.source}-${i.id}`} className={`rounded-lg border ${st.k === "fix" ? "border-red-500/40 bg-red-500/[0.06]" : "border-white/10 bg-white/[0.02]"}`}>
                      <button type="button" onClick={() => setOpen(isOpen ? null : i.id)} className="w-full text-left px-2.5 py-2">
                        <p className="text-xs text-white font-medium flex items-start gap-1.5"><I className="h-3.5 w-3.5 mt-0.5 shrink-0 text-white/50" /><span className="min-w-0 break-words">{i.title}</span>
                          {st.k === "checked" && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-sky-300" />}
                          {st.k === "approved" && <CheckCheck className="ml-auto h-3.5 w-3.5 shrink-0 text-emerald-300" />}
                          {st.k === "fix" && <AlertOctagon className="ml-auto h-3.5 w-3.5 shrink-0 text-red-300" />}</p>
                        <p className="text-[10px] text-white/45 mt-0.5">{staff ? `${clientName(i.client_id)} · ` : ""}{moduleTitle(i.module)} · {i.kind.replace(/_/g, " ")}</p>
                      </button>
                      {isOpen && (
                        <div className="px-2.5 pb-2.5 space-y-2 border-t border-white/10 pt-2">
                          {st.k === "fix" && <ul className="space-y-1">{fixReasons(i).map((r, n) => <li key={n} className="text-[11px] text-red-100/90">• {r}</li>)}</ul>}
                          {c && <p className="text-[10px] text-white/45">Checked {new Date(c.checked_at).toLocaleString()}{c.checked_name ? ` by ${c.checked_name}` : ""}{c.manual ? " (manual)" : c.ai ? " (rules + AI)" : " (rules)"}{c.url ? ` · read ${c.url}` : ""}</p>}
                          {i.meta?.final_approved_at && <p className="text-[10px] text-emerald-300/90">Final approval: {i.meta.final_approved_name || "NewLight"} · {new Date(i.meta.final_approved_at).toLocaleString()}</p>}
                          {i.url && <a href={i.url} target="_blank" rel="noreferrer" className="text-[11px] text-sky-300 hover:underline break-all">{i.url}</a>}
                          {!i.media && <p className="text-[11px] text-white/65 whitespace-pre-wrap line-clamp-6">{i.text}</p>}
                          {i.media && !i.text.trim().includes(" ") && <p className="text-[11px] text-white/50">Media file: check it by eye, then press Pass or Fail.</p>}
                          <div className="flex flex-wrap gap-1.5">
                            {(st.k === "pending" || st.k === "fix" || st.k === "checked") && !needsManualCheck(i) && <button type="button" disabled={busy === i.id} onClick={() => scan(i).then(load)} className="rounded-md bg-sky-500/80 px-2 py-1 text-[11px] font-semibold text-white inline-flex items-center gap-1 disabled:opacity-50">{busy === i.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <ScanSearch className="h-3 w-3" />}{st.k === "pending" ? "Scan" : "Scan again"}</button>}
                            {staff && (st.k === "pending" || st.k === "fix") && <>
                              <button type="button" onClick={() => manual(i, true)} className="rounded-md bg-white/10 px-2 py-1 text-[11px] text-white inline-flex items-center gap-1"><Check className="h-3 w-3" />Pass (manual)</button>
                              <button type="button" onClick={() => manual(i, false)} className="rounded-md bg-white/10 px-2 py-1 text-[11px] text-red-200 inline-flex items-center gap-1"><X className="h-3 w-3" />Fail (manual)</button>
                            </>}
                            {staff && st.k === "checked" && i.status !== "in_review" && <button type="button" onClick={() => sendToFirm(i)} className="rounded-md bg-violet-500/70 px-2 py-1 text-[11px] font-semibold text-white inline-flex items-center gap-1"><Send className="h-3 w-3" />Send to firm</button>}
                            {st.k === "checked" && (!staff || i.status === "in_review") && <>
                              <button type="button" onClick={() => firmDecide(i, "approved")} className="rounded-md bg-emerald-600/80 px-2 py-1 text-[11px] font-semibold text-white inline-flex items-center gap-1"><ThumbsUp className="h-3 w-3" />{staff ? "Record firm approval" : "Approve"}</button>
                              <button type="button" onClick={() => firmDecide(i, "changes")} className="rounded-md bg-white/10 px-2 py-1 text-[11px] text-amber-200 inline-flex items-center gap-1"><ThumbsDown className="h-3 w-3" />Ask for changes</button>
                            </>}
                            {staff && st.k === "firm_approved" && <button type="button" disabled={busy === i.id} onClick={() => finalApprove(i)} className="rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white inline-flex items-center gap-1"><CheckCheck className="h-3 w-3" />Final approve · good to go</button>}
                            {staff && st.k === "approved" && <button type="button" onClick={() => reopen(i)} className="rounded-md bg-white/10 px-2 py-1 text-[11px] text-white/70">Undo final approval</button>}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="text-[11px] text-white/40">Scan runs the compliance check (SEC, FINRA, state, FTC and insurance rules{useAi ? " plus an AI review" : ""}); web pages are read live from their link. Video and image files are checked by hand. A passed check isn't legal approval: the firm approves, then NewLight gives the final approval.{!staff && " Marketing your own team writes goes through Compliance → Approval Queue instead."}</p>
    </div>
  );
}

// Live check helper for previews elsewhere (rules only).
export const quickVerdict = (text: string, module: string) => scanContent(text, { channel: CHANNEL[module] || "other", regime: "ria" }).verdict;
