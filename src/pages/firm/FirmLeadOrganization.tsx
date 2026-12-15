import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Save, MapPin, Users, Database, Bot } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useFirm } from "./FirmLayout";
import { PageHeader, card, db, inputCls, NotReady, Stat } from "./firmUi";

// Firm admin sets each salesman's lead sources and territory (like NewLight's Lead Organization).
// Salesmen pull and dial inside these rules from their own accounts; the admin only sets rules and watches supply.
const SOURCES = [{ k: "npi", l: "Doctors & clinics" }, { k: "sos", l: "New businesses" }, { k: "form_5500", l: "Retirement plans" }, { k: "csv", l: "Uploaded lists" }, { k: "vendor", l: "Lead vendors" }];
interface Rule { auto_refill?: boolean; refill_below?: number | null; rep_user_id?: string | null; id?: string; rep_email: string; rep_name: string; sources: string[]; cities: string[]; zips: string[]; states: string[]; specialties: string[]; daily_dials: number | null; weekly_meetings: number | null; pull_size: number; active: boolean }
const blank = (email = "", name = ""): Rule => ({ rep_email: email, rep_name: name, sources: [], cities: [], zips: [], states: [], specialties: [], daily_dials: 60, weekly_meetings: 5, pull_size: 100, active: true });
const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

export default function FirmLeadOrganization() {
  const { firm } = useFirm();
  const { user } = useWorkspace();
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [pool, setPool] = useState<any[]>([]);
  const [dirty, setDirty] = useState<Set<number>>(new Set());
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<{ claimed: number; pulled: number; report: any[] } | null>(null);
  /** Run the lead autopilot for this firm now (the same top-up that runs every weeknight at 4 AM Pacific). */
  const runAutopilot = async () => {
    setRunning(true);
    const { data, error } = await supabase.functions.invoke("firm-lead-autopilot", { body: { client_id: firm.id } });
    setRunning(false);
    if (error || data?.error) return toast.error(/not found|404|Failed to send/i.test(String(error?.message || data?.error)) ? "Autopilot isn't switched on yet." : String(data?.error || error?.message));
    setLastRun(data); toast.success(`Autopilot: ${data.claimed} claimed, ${data.pulled} new leads pulled`); load();
  };

  const load = useCallback(async () => {
    const [{ data, error }, { data: draft }, { data: p }] = await Promise.all([
      db.from("firm_lead_rules").select("*").eq("client_id", firm.id).order("rep_name"),
      db.from("activation_drafts").select("form_data").eq("client_id", firm.id).eq("draft_name", "firm-form-4").maybeSingle(),
      db.from("firm_lead_pool").select("status, city, source, assigned_to").eq("client_id", firm.id).limit(20000),
    ]);
    if (error && /does not exist|schema cache/i.test(error.message)) return setMissing(true);
    const saved: Rule[] = data || [];
    // Anyone on the Form 4 team roster without rules yet shows up ready to set.
    const team = (draft?.form_data?.firm4?.team || []).filter((t: any) => t.email && !/compliance|operations|paraplanner|client service|cco|contracting|commissions|marketing|supervising|customer service/i.test(t.role || ""));
    const extra = team.filter((t: any) => !saved.some((r) => r.rep_email.toLowerCase() === t.email.toLowerCase())).map((t: any) => blank(t.email, t.name));
    setRules([...saved, ...extra]); setPool(p || []); setDirty(new Set());
  }, [firm.id]);
  useEffect(() => { load(); }, [load]);

  const stats = useMemo(() => ({
    fresh: pool.filter((x) => x.status === "new").length,
    working: pool.filter((x) => ["working", "callback"].includes(x.status)).length,
    booked: pool.filter((x) => x.status === "booked").length,
    byCity: Object.entries(pool.filter((x) => x.status === "new").reduce((a: Record<string, number>, x) => ({ ...a, [x.city || "Unknown"]: (a[x.city || "Unknown"] || 0) + 1 }), {})).sort((a, b) => (b[1] as number) - (a[1] as number)).slice(0, 8),
    cities: (Object.values(pool.reduce((a: Record<string, { c: string; fresh: number; working: number; booked: number; other: number }>, x) => {
      const c = x.city || "Unknown"; const r = a[c] || (a[c] = { c, fresh: 0, working: 0, booked: 0, other: 0 });
      if (x.status === "new") r.fresh++; else if (["working", "callback"].includes(x.status)) r.working++; else if (x.status === "booked") r.booked++; else r.other++;
      return a;
    }, {})) as { c: string; fresh: number; working: number; booked: number; other: number }[]).sort((a, b) => (b.fresh + b.working + b.booked + b.other) - (a.fresh + a.working + a.booked + a.other)).slice(0, 12),
  }), [pool]);
  if (missing) return <><PageHeader title="Lead Organization" /><NotReady /></>;

  const upd = (i: number, p: Partial<Rule>) => { setRules((r) => r && r.map((x, j) => (j === i ? { ...x, ...p } : x))); setDirty((d) => new Set(d).add(i)); };
  const save = async (i: number) => {
    const r = rules![i];
    if (!r.rep_email.trim()) return toast.error("Add the salesman's email");
    const { id: _id, ...row } = r;
    const { error } = await db.from("firm_lead_rules").upsert({ ...row, client_id: firm.id, updated_by: user?.id, updated_at: new Date().toISOString() }, { onConflict: "client_id,rep_email" });
    if (error) return toast.error(error.message);
    toast.success("Saved"); load();
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Lead Organization" sub="Set where each salesman's leads come from and their territory. They pull and dial from their own accounts." />
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3 mb-4">
        <Stat label="Fresh leads in pool" value={stats.fresh} hint={stats.fresh < 50 ? "Running low: widen territories" : undefined} />
        <Stat label="Being worked" value={stats.working} /><Stat label="Booked from pool" value={stats.booked} />
      </div>
      {stats.cities.length > 0 && (
        <div className={`${card} p-4 mb-4`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70"><MapPin className="h-3.5 w-3.5 text-[hsl(197,92%,68%)]" /> Lead pool by city</p>
            <p className="flex gap-3 text-[10px] text-white/50">{[["Fresh", "hsl(214,85%,66%)"], ["Being worked", "hsl(38,95%,58%)"], ["Booked", "hsl(152,62%,50%)"], ["Done / not interested", "hsla(0,0%,100%,.25)"]].map(([l, c]) => <span key={l} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{l}</span>)}</p>
          </div>
          <div className="space-y-1.5">
            {stats.cities.map((r) => { const t = r.fresh + r.working + r.booked + r.other; const max = Math.max(...stats.cities.map((x) => x.fresh + x.working + x.booked + x.other)); return (
              <div key={r.c} className="grid grid-cols-[140px_1fr_60px] items-center gap-3 text-xs">
                <span className="truncate text-white/80">{r.c}</span>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-white/[0.05]" style={{ width: `${Math.max(4, (t / max) * 100)}%` }}>
                  {[[r.fresh, "hsl(214,85%,66%)"], [r.working, "hsl(38,95%,58%)"], [r.booked, "hsl(152,62%,50%)"], [r.other, "hsla(0,0%,100%,.25)"]].map(([n, c], i) => <div key={i} style={{ width: `${((n as number) / t) * 100}%`, background: c as string }} />)}
                </div>
                <span className="text-right tabular-nums text-white/55">{r.fresh} fresh</span>
              </div>
            ); })}
          </div>
        </div>
      )}
      <div className={`${card} mb-4 p-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70"><Bot className="h-3.5 w-3.5 text-[hsl(152,62%,55%)]" /> Lead autopilot</p>
            <p className="mt-1 text-sm text-white/75">Every weeknight at 4 AM Pacific, each salesman whose list is low gets topped back up to their leads-per-pull: first from unclaimed leads in their territory, then fresh ones from public registries for their sources (doctors and clinics nationwide; new businesses in Colorado and Connecticut). Nobody has to pull leads by hand.</p>
            <p className="mt-1 text-[11px] text-white/45">A list counts as low below about two days of dialing. Salesmen need a state set for registry pulls. Turn it off per salesman below.</p>
          </div>
          <Button onClick={runAutopilot} disabled={running} className="bg-[hsl(152,62%,42%)] text-white hover:bg-[hsl(152,62%,38%)]">{running ? "Running…" : "Run now"}</Button>
        </div>
        {lastRun && (
          <div className="mt-3 space-y-1 border-t border-white/[0.06] pt-3 text-[12px]">
            {lastRun.report.map((x, k) => <p key={k} className="text-white/70"><b className="text-white">{x.rep}</b>: {x.error ? <span className="text-rose-300">{x.error}</span> : x.need ? `${x.claimed} claimed, ${x.pulled} pulled (had ${x.fresh})` : `list is full (${x.fresh} fresh)`}{x.notes?.length ? <span className="text-amber-300"> · {x.notes.join("; ")}</span> : null}</p>)}
            {!lastRun.report.length && <p className="text-white/50">No active salesmen with a portal login yet.</p>}
          </div>
        )}
      </div>
      <div className="space-y-3">
        {rules === null ? <p className="text-sm text-white/40">Loading…</p> : rules.length === 0 && <p className="text-sm text-white/45">No salesmen yet. Add one below, or add them to the team on Form 4.</p>}
        {rules?.map((r, i) => (
          <div key={r.id || `${r.rep_email}-${i}`} className={`${card} p-4`}>
            <div className="flex flex-wrap items-center gap-2">
              <Users className="h-4 w-4 text-white/40" />
              <Input className={`w-44 ${inputCls}`} placeholder="Name" value={r.rep_name} onChange={(e) => upd(i, { rep_name: e.target.value })} />
              <Input className={`w-56 ${inputCls}`} placeholder="Email" value={r.rep_email} onChange={(e) => upd(i, { rep_email: e.target.value })} />
              {"auto_refill" in r && <label className="ml-auto flex items-center gap-1.5 text-xs text-white/60" title="Nightly top-up of this salesman's list"><input type="checkbox" checked={r.auto_refill !== false} onChange={(e) => upd(i, { auto_refill: e.target.checked })} /> Autopilot</label>}
              <label className={`${"auto_refill" in r ? "" : "ml-auto "}flex items-center gap-1.5 text-xs text-white/60`}><input type="checkbox" checked={r.active} onChange={(e) => upd(i, { active: e.target.checked })} /> Active</label>
              {!r.id && <span className="text-[10px] rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-300">Not saved</span>}
            </div>
            {r.rep_user_id && (() => { const mine = pool.filter((x) => x.assigned_to === r.rep_user_id); return (
              <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                {[["In their list", mine.filter((x) => x.status === "new").length, "hsl(214,85%,66%)"], ["Working", mine.filter((x) => ["working", "callback"].includes(x.status)).length, "hsl(38,95%,58%)"], ["Booked", mine.filter((x) => x.status === "booked").length, "hsl(152,62%,50%)"]].map(([l, n, c]) => (
                  <span key={l as string} className="rounded-full border px-2.5 py-0.5 text-white/75" style={{ borderColor: c as string }}><b className="tabular-nums" style={{ color: c as string }}>{n as number}</b> {l as string}</span>
                ))}
              </div>
            ); })()}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Database className="h-4 w-4 text-white/35 mt-1" />
              {SOURCES.map((s) => { const on = r.sources.includes(s.k); return <button key={s.k} onClick={() => upd(i, { sources: on ? r.sources.filter((x) => x !== s.k) : [...r.sources, s.k] })} className={`rounded-full border px-2.5 py-1 text-[11px] ${on ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.18)] text-white" : "border-white/10 text-white/55"}`}>{s.l}</button>; })}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-4">
              <label className="text-[11px] text-white/50">States<Input className={`mt-1 ${inputCls}`} placeholder="TX, OK" defaultValue={r.states.join(", ")} onBlur={(e) => upd(i, { states: list(e.target.value.toUpperCase()) })} /></label>
              <label className="text-[11px] text-white/50">Cities<Input className={`mt-1 ${inputCls}`} placeholder="Austin, Round Rock" defaultValue={r.cities.join(", ")} onBlur={(e) => upd(i, { cities: list(e.target.value) })} /></label>
              <label className="text-[11px] text-white/50">ZIPs<Input className={`mt-1 ${inputCls}`} placeholder="78701, 78704" defaultValue={r.zips.join(", ")} onBlur={(e) => upd(i, { zips: list(e.target.value) })} /></label>
              <label className="text-[11px] text-white/50">Specialties / industries<Input className={`mt-1 ${inputCls}`} placeholder="Dentist, Family Medicine" defaultValue={r.specialties.join(", ")} onBlur={(e) => upd(i, { specialties: list(e.target.value) })} /></label>
              <label className="text-[11px] text-white/50">Suggested dials / day<Input type="number" className={`mt-1 ${inputCls}`} value={r.daily_dials ?? ""} onChange={(e) => upd(i, { daily_dials: e.target.value ? Number(e.target.value) : null })} /></label>
              <label className="text-[11px] text-white/50">Suggested meetings / week<Input type="number" className={`mt-1 ${inputCls}`} value={r.weekly_meetings ?? ""} onChange={(e) => upd(i, { weekly_meetings: e.target.value ? Number(e.target.value) : null })} /></label>
              <label className="text-[11px] text-white/50">Leads per pull<Input type="number" className={`mt-1 ${inputCls}`} value={r.pull_size} onChange={(e) => upd(i, { pull_size: Number(e.target.value) || 100 })} /></label>
              <div className="flex items-end"><Button disabled={!dirty.has(i) && !!r.id} onClick={() => save(i)} className="w-full bg-[hsl(211,96%,55%)]"><Save className="h-4 w-4 mr-1" /> Save</Button></div>
            </div>
          </div>
        ))}
        <Button variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => setRules((r) => [...(r || []), blank()])}><Plus className="h-4 w-4 mr-1" /> Add salesman</Button>
      </div>
    </div>
  );
}
