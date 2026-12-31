// Firm growth modules (Dec 16 2026): Google Business Profile, LinkedIn, Results, Referrals and Training.
// Posts and replies never go out from here: they are sent to the Compliance approval queue.
import { DoneForYou } from "@/components/firm/DoneForYou";
import { buildStarterTraining, missingStarter } from "@/lib/starterTraining";
import { annualSignOffs } from "@/lib/endorsementRules";
import { monthReport, monthReportHtml } from "@/lib/firmMonthReport";
import { currentBrand } from "@/lib/firmBrand";
import { ExampleRows } from "@/components/ui/ExampleRows";
import { ModuleCompliancePanel } from "@/components/compliance/ModuleCompliancePanel";
import { LinkedInPostVault } from "@/components/firm/LinkedInPostVault";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FirmPractice } from "@/components/employee/FirmPractice";
import { ObjectionBank, TrainingGuideSetup } from "@/components/firm/TrainingGuide";
import { CallScriptEditor } from "@/components/firm/CallScriptEditor";
import { CallButtonsEditor } from "@/components/firm/CallButtonsEditor";
import { trainingOnly } from "@/lib/trainingGuide";
import { CheckCircle2, Circle, ExternalLink, Plus, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { getAccountScope } from "@/lib/accountScope";
import { firmPositions } from "@/lib/firmModules";
import { useFirmSession } from "@/lib/firmTeam";
import { itemsFor, partnerRanking, profileTodo, REFERRAL_STAGES, results, sourceLabel, trainingProgress, type ChannelProfile } from "@/lib/firmGrowth";
import { card, input, primary } from "./FirmLeadSourcing";

const db = supabase as any;
const Box = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => <div className={`rounded-2xl border border-white/10 p-5 ${className}`} style={card}>{children}</div>;
const H = ({ children }: { children: React.ReactNode }) => <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[hsl(197,92%,68%)]/80">{children}</p>;
const Btn = ({ children, onClick, ghost }: { children: React.ReactNode; onClick: () => void; ghost?: boolean }) => (
  <button onClick={onClick} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${ghost ? "border border-white/15 text-white/80" : "text-white"}`} style={ghost ? undefined : primary}>{children}</button>
);
const today = () => new Date().toISOString().slice(0, 10);

function useRows<T>(table: string, order = "created_at") {
  const [rows, setRows] = useState<T[]>([]);
  const load = useCallback(async () => { const { data } = await db.from(table).select("*").order(order, { ascending: true }); setRows(data || []); }, [table, order]);
  useEffect(() => { load(); }, [load]);
  return { rows, load };
}

function SendForApproval({ kind, channel, onDone }: { kind: string; channel: string; onDone?: () => void }) {
  const { user } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [t, setT] = useState(""); const [c, setC] = useState("");
  if (!open) return <Btn ghost onClick={() => setOpen(true)}><Send className="h-3.5 w-3.5" /> Write a post for approval</Btn>;
  return (
    <div className="mt-3 space-y-2 rounded-xl border border-white/10 p-3">
      <input className={input} placeholder="Title (e.g. December market note)" value={t} onChange={(e) => setT(e.target.value)} />
      <textarea className={input} rows={4} placeholder="The exact wording" value={c} onChange={(e) => setC(e.target.value)} />
      <div className="flex gap-2">
        <Btn onClick={async () => {
          if (!t.trim() || !c.trim()) { toast.error("Add a title and the wording"); return; }
          const { error } = await db.from("firm_marketing_approvals").insert({ title: t.trim(), kind, channel, content: c, status: "in_review", submitted_by: user?.email || null, created_by: user?.id || null });
          if (error) { toast.error(error.message); return; }
          toast.success("Sent to Compliance for approval"); setOpen(false); setT(""); setC(""); onDone?.();
        }}>Send for approval</Btn>
        <Btn ghost onClick={() => setOpen(false)}>Cancel</Btn>
      </div>
    </div>
  );
}

/** Google Business Profile (channel gbp) or LinkedIn (channel linkedin). */
export function ChannelProfiles({ channel }: { channel: "gbp" | "linkedin" }) {
  const gbp = channel === "gbp";
  const { rows, load } = useRows<ChannelProfile & { url: string | null; notes: string | null }>("firm_channel_profiles");
  const mine = rows.filter((r) => r.channel === channel);
  const [team, setTeam] = useState<{ id: string; full_name: string }[]>([]);
  useEffect(() => { db.from("firm_team_members").select("id, full_name").neq("status", "removed").then(({ data }: any) => setTeam(data || [])); }, []);
  const [draft, setDraft] = useState({ name: "", url: "", kind: gbp ? "office" : "company", member_id: "" });
  const add = async () => {
    if (!draft.name.trim()) { toast.error("Add a name"); return; }
    const { error } = await db.from("firm_channel_profiles").insert({ channel, name: draft.name.trim(), url: draft.url.trim() || null, kind: draft.kind, member_id: draft.member_id || null });
    if (error) { toast.error(error.message); return; }
    setDraft({ ...draft, name: "", url: "", member_id: "" }); load();
  };
  const patch = async (id: string, p: Record<string, unknown>) => { const { error } = await db.from("firm_channel_profiles").update({ ...p, updated_at: new Date().toISOString() }).eq("id", id); if (error) toast.error(error.message); else load(); };
  const statuses = gbp ? ["setup", "claimed", "verified", "active", "needs_attention"] : ["setup", "active", "needs_attention"];
  return (
    <div className="space-y-6">
      <NewLightHero title={gbp ? "Google Business Profile" : "LinkedIn"} subtitle={gbp ? "Each office's listing: verified, posting and collecting reviews within your policy." : "The company page and each advisor's profile, kept active with approved posts."} />
      <DoneForYou does="we add, claim and verify each listing and page, and keep them posting." you={gbp ? "approving posts in the Approval Queue." : "reviewing each post below (Good, Not good or Edit it myself) by Sunday at 5 PM."} />
      {!gbp && <LinkedInPostVault />}
      <ModuleCompliancePanel key={channel} module={gbp ? "gbp" : "linkedin"} title={gbp ? "Google Business Profile posts & review replies" : "LinkedIn posts & profiles"} />
      <Box>
        <H>{gbp ? "Add a listing" : "Add a page or profile"}</H>
        <div className="mt-3 grid gap-2 md:grid-cols-4">
          <input className={input} placeholder={gbp ? "Listing name (office)" : "Company page or advisor name"} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input className={input} placeholder="Link" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} />
          {gbp ? <select className={input} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}><option value="office">Office</option><option value="company">Main listing</option></select>
            : <select className={input} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}><option value="company">Company page</option><option value="advisor">Advisor profile</option></select>}
          {draft.kind === "advisor" ? <select className={input} value={draft.member_id} onChange={(e) => setDraft({ ...draft, member_id: e.target.value })}><option value="">Whose profile?</option>{team.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select>
            : <Btn onClick={add}><Plus className="h-3.5 w-3.5" /> Add</Btn>}
        </div>
        {draft.kind === "advisor" && <div className="mt-2"><Btn onClick={add}><Plus className="h-3.5 w-3.5" /> Add</Btn></div>}
      </Box>
      {!mine.length && <Box><ExampleRows note={gbp ? "No listings yet. Add each office so NewLight can claim, verify and keep them posting. Listings show like this:" : "No pages yet. Add the company page and each advisor's profile. They show like this:"} rows={gbp ? [{ primary: "Main office · 123 Main St", secondary: "Verified · 4.9 rating · 2 posts this month", meta: "Active" }] : [{ primary: "Company page", secondary: "1,240 followers · 4 posts this month", meta: "Active" }]} /></Box>}
      <div className="grid gap-4 lg:grid-cols-2">
        {mine.map((p) => {
          const todo = profileTodo(p);
          return (
            <Box key={p.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-white">{p.name}</p>
                  <p className="text-xs text-white/50">{p.kind === "advisor" ? "Advisor profile" : p.kind === "office" ? "Office listing" : gbp ? "Main listing" : "Company page"}</p>
                </div>
                <div className="flex items-center gap-2">
                  {p.url && <a href={p.url} target="_blank" rel="noreferrer" className="text-white/50 hover:text-white"><ExternalLink className="h-4 w-4" /></a>}
                  <button onClick={async () => { await db.from("firm_channel_profiles").delete().eq("id", p.id); load(); }} className="text-white/30 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs md:grid-cols-4">
                <label className="text-white/50">Status<select className={input} value={p.status} onChange={(e) => patch(p.id, { status: e.target.value })}>{statuses.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select></label>
                <label className="text-white/50">Last post<input type="date" className={input} value={p.last_post_at || ""} onChange={(e) => patch(p.id, { last_post_at: e.target.value || null })} /></label>
                {gbp ? <>
                  <label className="text-white/50">Reviews<input type="number" className={input} defaultValue={p.reviews ?? ""} onBlur={(e) => patch(p.id, { reviews: e.target.value === "" ? null : Number(e.target.value) })} /></label>
                  <label className="text-white/50">Rating<input type="number" step="0.1" min="0" max="5" className={input} defaultValue={p.rating ?? ""} onBlur={(e) => patch(p.id, { rating: e.target.value === "" ? null : Number(e.target.value) })} /></label>
                </> : <>
                  <label className="text-white/50">Followers<input type="number" className={input} defaultValue={p.followers ?? ""} onBlur={(e) => patch(p.id, { followers: e.target.value === "" ? null : Number(e.target.value) })} /></label>
                  <label className="text-white/50">Posts / month<input type="number" className={input} defaultValue={p.posts_per_month} onBlur={(e) => patch(p.id, { posts_per_month: Number(e.target.value) || 0 })} /></label>
                </>}
              </div>
              <ul className="mt-3 space-y-1">
                {todo.length ? todo.map((t) => <li key={t} className="flex items-center gap-2 text-xs text-amber-200"><Circle className="h-3 w-3" />{t}</li>)
                  : <li className="flex items-center gap-2 text-xs text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" />Up to date</li>}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <SendForApproval kind="post" channel={`${gbp ? "Google Business Profile" : "LinkedIn"}: ${p.name}`} />
                <Btn ghost onClick={() => patch(p.id, { last_post_at: today() })}>Mark posted today</Btn>
              </div>
            </Box>
          );
        })}
      </div>
    </div>
  );
}

export function Results() {
  const [days, setDays] = useState(90);
  const [leads, setLeads] = useState<any[]>([]);
  const spend = useRows<{ id: string; month: string; channel: string; amount: number }>("firm_channel_spend", "month");
  useEffect(() => { db.from("firm_nl_bdr_leads").select("lead_source, source_type, outreach_channel, meeting_booked, pipeline_stage, created_at, updated_at, signal_lane").limit(10000).then(({ data }: any) => setLeads(data || [])); }, []);
  // Dec 23 2026 (Phase 6): one month as a downloadable report, measured per win (funded account / issued policy).
  const [repMonth, setRepMonth] = useState(today().slice(0, 7));
  const scopeR = getAccountScope()!;
  const winWord = scopeR.firmType === "insurance" ? "Policies issued" : scopeR.firmType === "recruiter" ? "Hiring firms won" : "Accounts funded";
  const costLabel = scopeR.firmType === "insurance" ? "Cost per issued policy" : scopeR.firmType === "recruiter" ? "Cost per hiring firm won" : "Cost per funded account";
  const downloadMonth = async () => {
    const [y, m] = repMonth.split("-").map(Number);
    const end = new Date(Date.UTC(y, m, 1)).toISOString();
    const { data: ev } = await db.from("firm_bdr_calendar_events").select("starts_at, attendance, lead_id").gte("starts_at", `${repMonth}-01`).lt("starts_at", end).not("lead_id", "is", null).limit(20000);
    const r0 = monthReport(repMonth, ev || [], leads, spend.rows);
    const r = scopeR.firmType === "recruiter" ? { ...r0, placed: r0.placed ?? 0 } : r0;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([monthReportHtml(scopeR.name, r, winWord, costLabel, currentBrand()?.firm_id === scopeR.clientId ? currentBrand()!.logo : null)], { type: "text/html" }));
    a.download = `${scopeR.name.replace(/[^\w]+/g, "-")}-results-${repMonth}.html`;
    a.click();
  };
  const since = useMemo(() => new Date(Date.now() - days * 86400000), [days]);
  const rows = useMemo(() => results(leads, spend.rows, since), [leads, spend.rows, since]);
  const tot = rows.reduce((a, r) => ({ leads: a.leads + r.leads, booked: a.booked + r.booked, won: a.won + r.won, spend: a.spend + r.spend }), { leads: 0, booked: 0, won: 0, spend: 0 });
  const [d, setD] = useState({ month: today().slice(0, 7), channel: "ads", amount: "" });
  const money = (n: number | null) => (n == null ? "—" : `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`);
  return (
    <div className="space-y-6">
      <NewLightHero title="Results" subtitle="Leads, booked meetings and wins by source, and what each booked meeting cost.">
        <select className="rounded-lg border border-white/15 bg-transparent px-2 py-1 text-xs text-white" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[30, 90, 180, 365].map((n) => <option key={n} value={n} className="bg-slate-900">Last {n} days</option>)}
        </select>
      </NewLightHero>
      <Box>
        <div className="flex flex-wrap items-center gap-2">
          <H>Monthly report</H>
          <input type="month" className="rounded-lg border border-white/15 bg-transparent px-2 py-1 text-xs text-white" value={repMonth} onChange={(e) => setRepMonth(e.target.value)} />
          <Btn onClick={downloadMonth}>Download</Btn>
          <span className="text-[11px] text-white/40">Meetings, show rate, {winWord.toLowerCase()} and cost per win, from your own records.</span>
        </div>
      </Box>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[["Leads", tot.leads], ["Meetings booked", tot.booked], [winWord, tot.won], ["Cost per booked meeting", tot.spend && tot.booked ? money(tot.spend / tot.booked) : "—"], [costLabel, tot.spend && tot.won ? money(tot.spend / tot.won) : "—"]].map(([l, v]) => (
          <Box key={String(l)} className="!p-4"><p className="text-xs text-white/50">{l}</p><p className="mt-1 text-2xl font-bold text-white">{v}</p></Box>
        ))}
      </div>
      <Box>
        <H>By source</H>
        {!rows.length ? <ExampleRows className="mt-3" note="No leads in this period yet. They show like this:" rows={[{ primary: "Google Ads", secondary: "12 leads · 4 booked · $85 per booked meeting", meta: "Dec" }]} /> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-white/50"><th className="py-2">Source</th><th>Leads</th><th>Booked</th><th>Book rate</th><th>Won</th><th>Spend</th><th>Per meeting</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.source} className="border-t border-white/5 text-white/85"><td className="py-2">{sourceLabel(r.source)}</td><td>{r.leads}</td><td>{r.booked}</td><td>{r.bookRate == null ? "—" : `${r.bookRate}%`}</td><td>{r.won}</td><td>{r.spend ? money(r.spend) : "—"}</td><td>{money(r.costPerMeeting)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Box>
      <Box>
        <H>Monthly spend</H>
        <div className="mt-3 grid gap-2 md:grid-cols-4">
          <input type="month" className={input} value={d.month} onChange={(e) => setD({ ...d, month: e.target.value })} />
          <select className={input} value={d.channel} onChange={(e) => setD({ ...d, channel: e.target.value })}>{["ads", "gbp", "linkedin", "website", "npi", "sos", "csv", "referral"].map((c) => <option key={c} value={c}>{sourceLabel(c)}</option>)}</select>
          <input type="number" className={input} placeholder="Amount ($)" value={d.amount} onChange={(e) => setD({ ...d, amount: e.target.value })} />
          <Btn onClick={async () => {
            const { error } = await db.from("firm_channel_spend").upsert({ month: `${d.month}-01`, channel: d.channel, amount: Number(d.amount) || 0, updated_at: new Date().toISOString() }, { onConflict: "client_id,month,channel" });
            if (error) toast.error(error.message); else { setD({ ...d, amount: "" }); spend.load(); }
          }}>Save</Btn>
        </div>
        <ul className="mt-3 space-y-1 text-xs text-white/70">
          {[...spend.rows].reverse().slice(0, 24).map((s) => <li key={s.id} className="flex justify-between border-b border-white/5 py-1"><span>{s.month.slice(0, 7)} · {sourceLabel(s.channel)}</span><span>{money(Number(s.amount))}</span></li>)}
        </ul>
      </Box>
    </div>
  );
}

export function Referrals() {
  const scope = getAccountScope()!;
  const sources = useRows<any>("firm_referral_sources");
  const refs = useRows<any>("firm_referrals");
  const rec = scope.firmType === "recruiter";
  const [s, setS] = useState({ name: "", kind: rec ? "client" : "cpa", company: "", email: "", phone: "" });
  const [r, setR] = useState({ person_name: "", source_id: "", status: "new", phone: "", email: "" });
  const ranked = partnerRanking(sources.rows, refs.rows);
  const name = (id: string | null) => sources.rows.find((x) => x.id === id)?.name || "—";
  return (
    <div className="space-y-6">
      <NewLightHero title="Referrals" subtitle={rec ? "Ask every placed candidate and hiring manager who else is hiring or thinking of a move." : "Ask after every win, and keep the CPAs and attorneys who send you people close."} />
      {/* Dec 23 2026 (Phase 5): referral rewards are where firms most often trip a rule. */}
      <Box>
        <p className="text-xs font-semibold text-amber-200">Before you thank anyone with a gift or payment</p>
        <ul className="mt-1 list-disc pl-4 text-[11px] text-white/60 space-y-0.5">
          {/* Dec 30 2026 (Niko): recruiters get recruiting referral rules and partner types, not RIA/insurance ones. */}
          {rec ? <>
            <li>Agree any referral bonus in writing before the referral comes in, and pay it only as agreed.</li>
            <li>Don't pay staff at a hiring firm for referrals without that firm's OK.</li>
          </> : scope.firmType === "insurance" ? <>
            <li>Rewards for referrals must be a small fixed amount, not tied to whether a policy is sold (many states follow NAIC model rules); never pay an unlicensed person a share of commission.</li>
            <li>Medicare: referral gifts to beneficiaries are capped (nominal value) and can't be cash.</li>
          </> : <>
            <li>Paying someone for referrals makes them a promoter: a written agreement and clear disclosure of the payment and any conflicts (SEC Marketing Rule).</li>
            <li>Broker-dealer reps can't share commissions with anyone unregistered (FINRA 2040); ask your BD before any reward.</li>
          </>}
          <li>Log every reward in the referral source's notes. Not legal advice: your compliance officer decides.</li>
        </ul>
      </Box>
      <div className="grid gap-4 lg:grid-cols-2">
        <Box>
          <H>Referral partners</H>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            <input className={input} placeholder="Name" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} />
            <select className={input} value={s.kind} onChange={(e) => setS({ ...s, kind: e.target.value })}>{(rec ? [["client", "Placed candidate"], ["agent", "Hiring manager"], ["other", "Other"]] : [["cpa", "CPA"], ["attorney", "Attorney"], ["client", "Client"], ["agent", "Agent"], ["other", "Other"]]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <input className={input} placeholder="Company" value={s.company} onChange={(e) => setS({ ...s, company: e.target.value })} />
            <input className={input} placeholder="Email" value={s.email} onChange={(e) => setS({ ...s, email: e.target.value })} />
            <input className={input} placeholder="Phone" value={s.phone} onChange={(e) => setS({ ...s, phone: e.target.value })} />
            <Btn onClick={async () => {
              if (!s.name.trim()) { toast.error("Add a name"); return; }
              const { error } = await db.from("firm_referral_sources").insert({ ...s, name: s.name.trim(), company: s.company || null, email: s.email || null, phone: s.phone || null });
              if (error) toast.error(error.message); else { setS({ name: "", kind: "cpa", company: "", email: "", phone: "" }); sources.load(); }
            }}><Plus className="h-3.5 w-3.5" /> Add partner</Btn>
          </div>
          <ul className="mt-4 space-y-1.5">
            {ranked.map((p: any) => (
              <li key={p.id} className="flex items-center justify-between border-b border-white/5 py-1.5 text-sm text-white/85">
                <span>{p.name} <span className="text-xs text-white/40">{p.kind?.toUpperCase()}{p.company ? ` · ${p.company}` : ""}</span></span>
                <span className="text-xs text-white/60">{p.sent} sent · {p.won} won</span>
              </li>
            ))}
            {!ranked.length && <li><ExampleRows note="No partners yet:" rows={[{ primary: "Smith & Co CPAs", secondary: "3 referrals · 1 client", meta: "CPA" }]} /></li>}
          </ul>
        </Box>
        <Box>
          <H>Referrals</H>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            <input className={input} placeholder="Person referred (or asked)" value={r.person_name} onChange={(e) => setR({ ...r, person_name: e.target.value })} />
            <select className={input} value={r.source_id} onChange={(e) => setR({ ...r, source_id: e.target.value })}><option value="">From…</option>{sources.rows.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <input className={input} placeholder="Phone" value={r.phone} onChange={(e) => setR({ ...r, phone: e.target.value })} />
            <select className={input} value={r.status} onChange={(e) => setR({ ...r, status: e.target.value })}>{REFERRAL_STAGES.map((x) => <option key={x} value={x}>{x}</option>)}</select>
            <Btn onClick={async () => {
              if (!r.person_name.trim()) { toast.error("Add a name"); return; }
              const { error } = await db.from("firm_referrals").insert({ person_name: r.person_name.trim(), source_id: r.source_id || null, status: r.status, phone: r.phone || null, email: r.email || null });
              if (error) toast.error(error.message); else { setR({ person_name: "", source_id: "", status: "new", phone: "", email: "" }); refs.load(); }
            }}><Plus className="h-3.5 w-3.5" /> Add</Btn>
          </div>
          <ul className="mt-4 space-y-1.5">
            {[...refs.rows].reverse().map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-2 border-b border-white/5 py-1.5 text-sm text-white/85">
                <span>{x.person_name} <span className="text-xs text-white/40">from {name(x.source_id)}</span></span>
                <select className="rounded border border-white/10 bg-transparent px-1 py-0.5 text-xs text-white" value={x.status} onChange={async (e) => { await db.from("firm_referrals").update({ status: e.target.value, updated_at: new Date().toISOString() }).eq("id", x.id); refs.load(); }}>
                  {REFERRAL_STAGES.map((st) => <option key={st} value={st} className="bg-slate-900">{st}</option>)}
                </select>
              </li>
            ))}
            {!refs.rows.length && <li><ExampleRows note="No referrals yet. Log every ask after a win, even before a name comes back:" rows={[{ primary: "Asked the Lees after onboarding", secondary: "Name came back: Dana Park", meta: "Dec 3" }]} /></li>}
          </ul>
        </Box>
      </div>
    </div>
  );
}

/** Dec 31 2026: one click turns the firm's own playbook into required training (src/lib/starterTraining.ts). */
// Dec 31 2026 (Niko): the AI practice prospect on the Training page too (recruiters have no Dialer board, where it also lives).
function TrainingPractice({ canManage, scenario }: { canManage: boolean; scenario?: { key: string; n: number } | null }) {
  const [cfg, setCfg] = useState<{ on: boolean; cap: number } | null>(null);
  const [open, setOpen] = useState(false);
  // Dec 31 2026: "Practice this" on an objection opens the practice prospect on its matching scenario.
  useEffect(() => { if (scenario?.key) { setOpen(true); setTimeout(() => document.getElementById("training-practice")?.scrollIntoView({ behavior: "smooth" }), 150); } }, [scenario?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { db.from("firm_compliance_settings").select("dialer_settings").maybeSingle().then(({ data }: any) => setCfg({ on: data?.dialer_settings?.practice_bot === true, cap: Number(data?.dialer_settings?.practice_daily_cap) || 5 })); }, []);
  if (!cfg?.on) return null;
  return (
    <div id="training-practice" className="scroll-mt-24"><Box>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-sm font-semibold text-white">Practice calls with an AI prospect</p><p className="text-xs text-white/50">Pick a situation, talk it through, and get a score and one tip. Up to {cfg.cap} rounds a day.</p></div>
        <button type="button" onClick={() => setOpen(!open)} className="rounded-md border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/85 hover:bg-white/5">{open ? "Close" : "Start practicing"}</button>
      </div>
      {open && <div className="mt-3"><FirmPractice key={scenario?.n || 0} cap={cfg.cap} canManage={canManage} initial={scenario?.key} /></div>}
    </Box></div>
  );
}

function StarterTrainingLoader({ existing, firmType, onDone }: { existing: string[]; firmType: string | null | undefined; onDone: () => void }) {
  const [tpl, setTpl] = useState<{ kind: string; content: unknown }[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { db.from("firm_templates").select("kind, content").then(({ data }: any) => setTpl(data || [])); }, []);
  if (!tpl) return null;
  // Dec 31 2026: a firm that already has its own training (renamed or rewritten items) isn't offered the starters again.
  if (existing.length >= 3) return null;
  const missing = missingStarter(buildStarterTraining(firmType, tpl), existing);
  if (!missing.length) return null;
  return (
    <Box>
      <p className="text-sm text-white/80">{missing.length} starter training item{missing.length === 1 ? "" : "s"} from your playbook aren't on this page yet: {missing.map((m) => m.title).join(", ")}.</p>
      <div className="mt-2"><Btn onClick={async () => {
        setBusy(true);
        const base = existing.length;
        const { error } = await db.from("firm_training_items").insert(missing.map((m, i) => ({ title: m.title, kind: m.kind, content: m.content, required: m.required, sort: base + i })));
        setBusy(false);
        if (error) toast.error(error.message); else { toast.success("Starter training added"); onDone(); }
      }}><Plus className="h-3.5 w-3.5" /> {busy ? "Adding…" : "Load starter training"}</Btn></div>
    </Box>
  );
}

export function Training() {
  const scope = getAccountScope()!;
  const session = useFirmSession();
  const { user } = useWorkspace();
  const items = useRows<any>("firm_training_items", "sort");
  // Dec 31 2026: objections live in the bank, not in the training list or its progress.
  const training = useMemo(() => trainingOnly(items.rows), [items.rows]);
  const [practice, setPractice] = useState<{ key: string; n: number } | null>(null);
  const startSetup = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("setup") === "1";
  const startScript = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("script") === "edit";
  const [done, setDone] = useState<{ item_id: string; user_id: string }[]>([]);
  const [team, setTeam] = useState<{ user_id: string | null; full_name: string; position: string }[]>([]);
  const loadDone = useCallback(async () => { const { data } = await db.from("firm_training_done").select("item_id, user_id"); setDone(data || []); }, []);
  useEffect(() => { loadDone(); db.from("firm_team_members").select("user_id, full_name, position").neq("status", "removed").then(({ data }: any) => setTeam(data || [])); }, [loadDone]);
  const manage = session.canManageTeam;
  const position = session.position;
  const mine = new Set(done.filter((d) => d.user_id === user?.id).map((d) => d.item_id));
  const list = itemsFor(training, manage && !session.previewing ? null : position);
  const prog = trainingProgress(training, position, mine);
  const [d, setD] = useState({ title: "", kind: "process", content: "", url: "", positions: [] as string[] });
  const positions = firmPositions(scope.firmType);
  return (
    <div className="space-y-6">
      <NewLightHero title="Training" subtitle="Your process, scripts and rules, plus calls with an AI practice prospect." />
      <DoneForYou does="we write your scripts, rules and yearly sign-offs from your Activation Meeting." you="your team finishes them." />
      {position && <Box><p className="text-sm text-white/80">{prog.ready ? "All required training done." : `${prog.done} of ${prog.total} required items done.`} <span className="text-white/45">Training never blocks anything: you can call and use every page before it's done.</span></p></Box>}
      {manage && <TrainingGuideSetup items={items.rows} reload={items.load} positions={positions} firmType={scope.firmType} startOpen={startSetup} />}
      {/* Dec 31 2026 (Niko): the call script and the Dialer's buttons are edited here, not in the Dialer. */}
      <CallScriptEditor canEdit={manage} startOpen={startScript} />
      {manage && <CallButtonsEditor canEdit={manage} />}
      <ObjectionBank items={items.rows} reload={items.load} canManage={manage} recruiter={scope.firmType === "recruiter"} firmType={scope.firmType} onPractice={(key) => setPractice({ key, n: Date.now() })} />
      <TrainingPractice canManage={manage} scenario={practice} />
      {manage && <StarterTrainingLoader existing={training.map((i: any) => i.title)} firmType={scope.firmType} onDone={items.load} />}
      {manage && (() => {
        // Dec 23 2026 (Phase 5): yearly attestations, one set per calendar year (annualSignOffs in endorsementRules.ts).
        const year = new Date().getFullYear();
        const want = annualSignOffs(scope.firmType).map((t) => `${year} annual sign-off: ${t}`);
        const missing = want.filter((t) => !items.rows.some((i: any) => i.title === t));
        return missing.length > 0 && (
          <Box>
            <p className="text-sm text-white/80">{missing.length} of this year's annual sign-offs aren't set up yet.</p>
            <div className="mt-2"><Btn onClick={async () => {
              const { error } = await db.from("firm_training_items").insert(missing.map((t, i) => ({ title: t, kind: "rule", content: "Read the firm's policy on this topic, then mark it done to sign off for the year.", required: true, positions: [], sort: items.rows.length + i })));
              if (error) toast.error(error.message); else items.load();
            }}><Plus className="h-3.5 w-3.5" /> Add {year} sign-offs</Btn></div>
          </Box>
        );
      })()}
      {manage && (
        <Box>
          <H>Add training</H>
          <div className="mt-3 grid gap-2 md:grid-cols-3">
            <input className={input} placeholder="Title" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
            <select className={input} value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value })}>{["process", "script", "rule", "video", "quiz"].map((k) => <option key={k} value={k}>{k}</option>)}</select>
            <input className={input} placeholder="Link (video, doc)" value={d.url} onChange={(e) => setD({ ...d, url: e.target.value })} />
          </div>
          <textarea className={`${input} mt-2`} rows={3} placeholder="What they need to know (scripts must already be approved in the Library)" value={d.content} onChange={(e) => setD({ ...d, content: e.target.value })} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {positions.map((p) => {
              const on = d.positions.includes(p);
              return <button key={p} onClick={() => setD({ ...d, positions: on ? d.positions.filter((x) => x !== p) : [...d.positions, p] })} className={`rounded-full border px-2.5 py-1 text-[11px] ${on ? "border-sky-400/50 text-sky-200" : "border-white/10 text-white/50"}`}>{p}</button>;
            })}
            <span className="self-center text-[11px] text-white/40">{d.positions.length ? "" : "None picked = everyone"}</span>
          </div>
          <div className="mt-3"><Btn onClick={async () => {
            if (!d.title.trim()) { toast.error("Add a title"); return; }
            const { error } = await db.from("firm_training_items").insert({ ...d, title: d.title.trim(), url: d.url || null, sort: items.rows.length });
            if (error) toast.error(error.message); else { setD({ title: "", kind: "process", content: "", url: "", positions: [] }); items.load(); }
          }}><Plus className="h-3.5 w-3.5" /> Add</Btn></div>
        </Box>
      )}
      <div className="space-y-3">
        {list.map((i: any) => {
          const isDone = mine.has(i.id);
          const who = done.filter((x) => x.item_id === i.id).length;
          return (
            <Box key={i.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-white">{i.title} <span className="ml-1 text-[11px] font-normal text-white/40">{i.kind}{i.required ? "" : " · optional"}</span></p>
                  <p className="text-[11px] text-white/40">{i.positions?.length ? i.positions.join(", ") : "Everyone"}{manage ? ` · ${who} of ${team.filter((t) => t.user_id).length} done` : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  {i.url && <a href={i.url} target="_blank" rel="noreferrer" className="text-white/50 hover:text-white"><ExternalLink className="h-4 w-4" /></a>}
                  {manage && <button onClick={async () => { await db.from("firm_training_items").delete().eq("id", i.id); items.load(); }} className="text-white/30 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>}
                </div>
              </div>
              {i.content && <p className="mt-2 whitespace-pre-wrap text-sm text-white/75">{i.content}</p>}
              {user && <div className="mt-3"><Btn ghost onClick={async () => {
                const { error } = isDone ? await db.from("firm_training_done").delete().eq("item_id", i.id).eq("user_id", user.id) : await db.from("firm_training_done").insert({ item_id: i.id, user_id: user.id });
                if (error) toast.error(error.message); else loadDone();
              }}>{isDone ? <><CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> Done</> : <><Circle className="h-3.5 w-3.5" /> Mark done</>}</Btn></div>}
            </Box>
          );
        })}
        {!list.length && <Box><ExampleRows note={manage ? "No training yet. Add your process, scripts and rules for each position:" : "No training assigned yet:"} rows={[{ primary: "Discovery call script", secondary: "Salesperson · 10 min", meta: "Required" }]} /></Box>}
      </div>
    </div>
  );
}
