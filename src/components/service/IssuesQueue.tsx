import { lastWeeks } from "@/lib/periodReport";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertOctagon, CheckCheck, FileBarChart2, Globe, Megaphone, Target } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CONTENT_KINDS, contentText, deliverableProgress, stageOf, type Deliverable } from "@/lib/contentVault";

/**
 * One issues queue (Dec 18 2026) at the top of AI Growth Advisor → Today, instead of five separate lists: content that
 * failed its check or came back from the firm (Content Vault → Fix), content waiting on NewLight's final approval,
 * clients behind on their monthly deliverables, and open website issues / website and ad recommendations. Live clients only.
 */
const db = supabase as any;
interface Issue { key: string; tone: "red" | "amber" | "sky" | "violet"; icon: any; text: string; client: string; go: () => void }
const TONE = { red: "text-red-300", amber: "text-amber-200", sky: "text-sky-300", violet: "text-violet-300" };

export function IssuesQueue({ clientIds, name, onOpenView }: { clientIds: string[]; name: (id: string) => string; onOpenView: (v: any, slug?: string) => void }) {
  const navigate = useNavigate();
  const [issues, setIssues] = useState<Issue[] | null>(null);
  useEffect(() => {
    if (!clientIds.length) { setIssues([]); return; }
    (async () => {
      const month = new Date().toISOString().slice(0, 7);
      const now = new Date();
      const lastMonthStart = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1)).toISOString();
      const lastWeek = lastWeeks(1)[0];
      const lastWeekStart = new Date(`${lastWeek.start}T00:00:00`).toISOString();
      const [{ data: rs }, { data: as }, { data: plans }, { data: wi }, { data: wr }, { data: ar }, { data: sentReports }, { data: svcRows }, { data: sentWeekly }] = await Promise.all([
        db.from("svc_records").select("id, client_id, module, kind, title, status, data").in("client_id", clientIds).in("kind", CONTENT_KINDS).neq("status", "archived").limit(2000),
        db.from("svc_assets").select("id, client_id, module, kind, name, status, note, meta").in("client_id", clientIds).neq("status", "archived").is("parent_id", null).limit(2000),
        db.from("svc_client_plan").select("client_id, deliverables").in("client_id", clientIds),
        db.from("website_issues").select("id, client_id, issue_title, severity").in("client_id", clientIds).eq("status", "open").limit(200),
        db.from("website_recommendations").select("id, client_id, title, priority").in("client_id", clientIds).eq("status", "open").limit(200),
        db.from("ad_recommendations").select("id, client_id, title, priority").in("client_id", clientIds).eq("status", "open").limit(200),
        db.from("client_reports").select("client_id").in("client_id", clientIds).eq("report_type", "monthly").eq("status", "sent").eq("period_start", lastMonthStart),
        db.from("svc_client_services").select("client_id").in("client_id", clientIds),
        db.from("client_reports").select("client_id").in("client_id", clientIds).eq("report_type", "weekly").eq("status", "sent").eq("period_start", lastWeekStart),
      ]);
      const items = [
        ...((rs || []) as any[]).map((r) => ({ id: r.id, client_id: r.client_id, module: r.module, kind: r.kind, title: r.title, status: r.status, meta: r.data || {}, text: contentText({ title: r.title, data: r.data }) })),
        ...((as || []) as any[]).map((a) => ({ id: a.id, client_id: a.client_id, module: a.module, kind: a.kind, title: a.name, status: a.status, meta: a.meta || {}, text: contentText({ title: a.name, data: { caption: a.meta?.caption, copy: a.meta?.copy, alt: a.meta?.alt }, note: a.note }) })),
      ];
      const vault = () => onOpenView("vault");
      const out: Issue[] = [];
      for (const i of items) {
        const st = stageOf(i);
        if (st === "fix") out.push({ key: `fix-${i.id}`, tone: "red", icon: AlertOctagon, text: `Fix: "${i.title}"${i.status === "changes" ? " (firm asked for changes)" : " (failed the compliance check)"}`, client: i.client_id, go: vault });
        if (st === "firm_approved") out.push({ key: `fa-${i.id}`, tone: "violet", icon: CheckCheck, text: `Final approval waiting: "${i.title}"`, client: i.client_id, go: vault });
      }
      for (const p of (plans || []) as any[]) {
        const targets: Deliverable[] = Array.isArray(p.deliverables) ? p.deliverables : [];
        for (const d of deliverableProgress(targets, items.filter((i) => i.client_id === p.client_id), month).filter((x) => x.behind))
          out.push({ key: `d-${p.client_id}-${d.module}-${d.kind}`, tone: "amber", icon: Target, text: `Behind this month: ${d.done}/${d.per_month} ${d.kind.replace(/_/g, " ")}s (${d.module.replace(/-/g, " ")})`, client: p.client_id, go: () => onOpenView("clients") });
      }
      for (const w of (wi || []) as any[]) out.push({ key: `wi-${w.id}`, tone: /high|critical/i.test(w.severity || "") ? "red" : "amber", icon: Globe, text: `Website issue: ${w.issue_title}`, client: w.client_id, go: () => navigate("/admin/outreach/website") });
      for (const w of (wr || []) as any[]) out.push({ key: `wr-${w.id}`, tone: "sky", icon: Globe, text: `Website recommendation: ${w.title}`, client: w.client_id, go: () => navigate("/admin/outreach/website") });
      for (const a of (ar || []) as any[]) out.push({ key: `ar-${a.id}`, tone: "sky", icon: Megaphone, text: `Ad recommendation: ${a.title}`, client: a.client_id, go: () => navigate("/admin/outreach/ads") });
      // Dec 18 2026: from the 3rd (Google's data lags 2–3 days), last month's report is ready to review and send.
      if (now.getDate() >= 3) {
        const done = new Set(((sentReports || []) as any[]).map((x) => x.client_id));
        const served = new Set(((svcRows || []) as any[]).map((x) => x.client_id)); // Command Center-only clients get no report
        for (const id of clientIds) if (!done.has(id) && served.has(id)) out.push({ key: `rep-${id}`, tone: "sky", icon: FileBarChart2, text: `Monthly report ready: review and send`, client: id, go: () => onOpenView("reports") });
      }
      // Dec 18 2026 (Niko): every week the draft for last week is ready to edit, upload, present and send.
      {
        const doneW = new Set(((sentWeekly || []) as any[]).map((x) => x.client_id));
        const served = new Set(((svcRows || []) as any[]).map((x) => x.client_id));
        for (const id of clientIds) if (!doneW.has(id) && served.has(id)) out.push({ key: `wrep-${id}`, tone: "sky", icon: FileBarChart2, text: `Weekly report ready (${lastWeek.label}): edit, upload and send`, client: id, go: () => onOpenView("reports") });
      }
      const rank = { red: 0, violet: 1, amber: 2, sky: 3 };
      setIssues(out.sort((a, b) => rank[a.tone] - rank[b.tone]));
    })();
  }, [clientIds.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4 flex flex-col">
      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/60">Issues & approvals {issues ? <span className="text-white/35">{issues.length}</span> : null}</p>
      {issues === null ? <p className="text-[12px] text-white/40">Loading…</p> : issues.length === 0
        ? <p className="text-[12px] text-white/40">Nothing waiting. Failed checks, firm change requests, final approvals, missed deliverables and website/ad issues show up here.</p>
        : <div className="max-h-[300px] overflow-y-auto">{issues.slice(0, 60).map((x) => (
          <button key={x.key} type="button" onClick={x.go} className="flex w-full items-center gap-2 border-t border-white/[0.06] py-1.5 text-left hover:bg-white/[0.03]">
            <x.icon className={`h-3.5 w-3.5 shrink-0 ${TONE[x.tone]}`} />
            <span className="min-w-0 flex-1 truncate text-[12.5px] text-white/85">{x.text}</span>
            <span className="shrink-0 text-[11px] text-white/40">{name(x.client)}</span>
          </button>
        ))}</div>}
    </div>
  );
}
