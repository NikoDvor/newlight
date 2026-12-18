import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, Plus, ShieldCheck, Target, Trash2, Video } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ExistingTools } from "@/components/service/ExistingTools";
import { AdminDealPlan } from "@/components/packages/PlanAccount";
import { moduleTitle } from "@/lib/serviceOps";
import { CONTENT_KINDS, DELIVERABLE_KINDS, STAGES, contentText, deliverableProgress, stageOf, type Deliverable, type VaultStage } from "@/lib/contentVault";

/**
 * One client, everything in one place (Dec 18 2026): shown when a client row is opened in AI Growth Advisor → Clients,
 * under the goal / 90-day return / work panels. Adds the monthly deliverables (targets Jordan sets, counted from the
 * Content Vault's final approvals), the client's Content Vault by stage, upcoming check-ins, and the billing and
 * guarantee controls (AdminDealPlan, previously only in Packages & Pricing).
 */
const db = supabase as any;
const box = "rounded-xl border border-white/10 p-3";
const monthNow = () => new Date().toISOString().slice(0, 7);

export function ClientExtras({ clientId, dealId, services, userId }: { clientId: string; dealId: string | null; services: string[]; userId?: string }) {
  const [targets, setTargets] = useState<Deliverable[] | null>(null);
  const [items, setItems] = useState<{ module: string; kind: string; meta: any; status: string; text: string }[]>([]);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [add, setAdd] = useState<Deliverable>({ module: services[0] || "social-media", kind: "post", per_month: 4 });
  const [showBilling, setShowBilling] = useState(false);
  const [access, setAccess] = useState<string | null>(null);
  const [showTools, setShowTools] = useState(false);

  const load = useCallback(async () => {
    const [{ data: plan }, { data: rs }, { data: as }, { data: ev }] = await Promise.all([
      db.from("svc_client_plan").select("deliverables").eq("client_id", clientId).maybeSingle(),
      db.from("svc_records").select("module, kind, title, status, data").eq("client_id", clientId).in("kind", CONTENT_KINDS).neq("status", "archived").limit(1000),
      db.from("svc_assets").select("module, kind, name, status, note, meta").eq("client_id", clientId).neq("status", "archived").is("parent_id", null).limit(1000),
      db.from("bdr_calendar_events").select("id, title, starts_at, zoom_join_url, outcome").eq("client_id", clientId).gte("starts_at", new Date().toISOString()).order("starts_at").limit(3),
    ]);
    setTargets(Array.isArray(plan?.deliverables) ? plan.deliverables : []);
    setItems([
      ...((rs || []) as any[]).map((r) => ({ module: r.module, kind: r.kind, meta: r.data || {}, status: r.status, text: contentText({ title: r.title, data: r.data }) })),
      ...((as || []) as any[]).map((a) => ({ module: a.module, kind: a.kind, meta: a.meta || {}, status: a.status, text: contentText({ title: a.name, data: { caption: a.meta?.caption, copy: a.meta?.copy, alt: a.meta?.alt }, note: a.note }) })),
    ]);
    setMeetings(ev || []);
    const { data: sv } = await db.from("svc_client_services").select("client_access").eq("client_id", clientId);
    const levels = [...new Set(((sv || []) as any[]).map((x) => x.client_access))];
    setAccess(levels.length === 1 ? levels[0] : levels.length ? "mixed" : null);
  }, [clientId]);
  // Dec 18 2026: one switch for what the firm may do in its account across every service (per-service levels
  // stay editable in each Outreach module). View = see only; Approve = see + approve; Edit = make changes too.
  const setAll = async (a: "view" | "approve" | "collaborate") => {
    const { error } = await db.from("svc_client_services").update({ client_access: a, updated_at: new Date().toISOString() }).eq("client_id", clientId);
    if (error) return toast.error(error.message);
    setAccess(a); toast.success(a === "collaborate" ? "The firm can now edit its services" : a === "approve" ? "The firm can view and approve" : "The firm can view only");
  };
  useEffect(() => { load(); }, [load]);

  const saveTargets = async (next: Deliverable[]) => {
    const { error } = await db.from("svc_client_plan").upsert({ client_id: clientId, deliverables: next, updated_by: userId || null, updated_at: new Date().toISOString() }, { onConflict: "client_id" });
    if (error) return toast.error(error.message);
    setTargets(next);
  };

  const progress = deliverableProgress(targets || [], items, monthNow());
  const counts = STAGES.map((s) => ({ ...s, n: items.filter((i) => stageOf(i) === s.k).length }));
  const tone: Record<VaultStage, string> = { fix: "text-red-300", pending: "text-white/70", checked: "text-sky-300", firm_approved: "text-violet-300", approved: "text-emerald-300" };

  return (
    <>
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 px-3 py-2">
      <p className="text-[11px] font-semibold text-white/55">Firm access in their account</p>
      {access === null ? <span className="text-[11px] text-white/40">No services started yet</span> : (["view", "approve", "collaborate"] as const).map((a) => (
        <button key={a} type="button" onClick={() => setAll(a)} className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${access === a ? "bg-[hsl(211,96%,55%)] text-white" : "border border-white/15 text-white/70 hover:bg-white/5"}`}>
          {a === "view" ? "View only" : a === "approve" ? "View + approve" : "Can edit"}
        </button>
      ))}
      {access === "mixed" && <span className="text-[10.5px] text-amber-200">Different per service</span>}
      <button type="button" onClick={() => setShowTools(!showTools)} className="ml-auto rounded-md border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white/75 hover:bg-white/5">{showTools ? "Hide" : "Their tools: connect or build"}</button>
    </div>
    {showTools && <div className="mt-3"><ExistingTools clientId={clientId} /></div>}
    <div className="mt-3 grid gap-3 lg:grid-cols-3">
      <div className={box}>
        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-white/55"><Target className="h-3.5 w-3.5" />Deliverables this month</p>
        {targets === null ? <p className="text-[12px] text-white/40">Loading…</p> : progress.length === 0
          ? <p className="text-[12px] text-white/40">No targets yet. Add what this client gets each month.</p>
          : progress.map((p, n) => (
            <div key={n} className="flex items-center gap-2 py-1 text-[12px]">
              <span className="flex-1 text-white/80">{DELIVERABLE_KINDS.find((k) => k.k === p.kind)?.l || p.kind} <span className="text-white/40">· {moduleTitle(p.module)}</span></span>
              <span className={p.behind ? "text-amber-200" : "text-emerald-300"}>{p.done}/{p.per_month}</span>
              <button type="button" onClick={() => saveTargets((targets || []).filter((_, k) => k !== n))} className="text-white/30 hover:text-red-300" title="Remove"><Trash2 className="h-3 w-3" /></button>
            </div>
          ))}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
          <select value={add.module} onChange={(e) => setAdd({ ...add, module: e.target.value })} className="rounded-md border border-white/10 bg-[#0b1220] px-1.5 py-1 text-[11px] text-white">
            {services.map((m) => <option key={m} value={m}>{moduleTitle(m)}</option>)}
          </select>
          <select value={add.kind} onChange={(e) => setAdd({ ...add, kind: e.target.value })} className="rounded-md border border-white/10 bg-[#0b1220] px-1.5 py-1 text-[11px] text-white">
            {DELIVERABLE_KINDS.map((k) => <option key={k.k} value={k.k}>{k.l}</option>)}
          </select>
          <input inputMode="numeric" value={add.per_month} onChange={(e) => setAdd({ ...add, per_month: Math.max(1, Math.min(99, Number(e.target.value.replace(/\D/g, "")) || 1)) })} className="w-10 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-1 text-[11px] text-white" />
          <span className="text-[10px] text-white/40">/mo</span>
          <button type="button" onClick={() => saveTargets([...(targets || []), add])} className="ml-auto inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[11px] text-white"><Plus className="h-3 w-3" />Add</button>
        </div>
        <p className="mt-1.5 text-[10px] text-white/35">Counted when NewLight gives the final approval in the Content Vault.</p>
      </div>

      <div className={box}>
        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-white/55"><ShieldCheck className="h-3.5 w-3.5" />Content Vault</p>
        <div className="grid grid-cols-5 gap-1 text-center">
          {counts.map((c) => <div key={c.k} className="rounded-lg bg-white/[0.03] py-1.5"><p className={`text-base font-bold ${tone[c.k]}`}>{c.n}</p><p className="text-[9px] leading-tight text-white/45">{c.l}</p></div>)}
        </div>
        <Link to="/admin/growth-advisor/compliance/approvals" className="mt-2 inline-block text-[11px] text-sky-300 hover:underline">Open the Content Vault</Link>
        <p className="mt-3 mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-white/55"><CalendarClock className="h-3.5 w-3.5" />Next check-ins</p>
        {meetings.length === 0 ? <p className="text-[12px] text-white/40">None booked.</p> : meetings.map((m) => (
          <p key={m.id} className="flex items-center gap-1.5 py-0.5 text-[12px] text-white/80">
            {new Date(m.starts_at).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
            {m.zoom_join_url ? <a href={m.zoom_join_url} target="_blank" rel="noreferrer" className="text-sky-300" title="Zoom"><Video className="h-3 w-3" /></a> : <span className="text-[10px] text-amber-200">no Zoom yet</span>}
          </p>
        ))}
      </div>

      <div className={box}>
        <p className="mb-2 text-[11px] font-semibold text-white/55">Billing & guarantee</p>
        {!dealId ? <p className="text-[12px] text-white/40">No deal on file for this client.</p>
          : showBilling ? <AdminDealPlan dealId={dealId} />
          : <button type="button" onClick={() => setShowBilling(true)} className="rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white/80 hover:bg-white/5">Show payments, guarantee and made-back controls</button>}
      </div>
    </div>
    </>
  );
}
