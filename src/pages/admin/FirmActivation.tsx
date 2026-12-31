import { cleanCalendarLink } from "@/lib/calendarLinkHelp";
import { buildStarterTraining, missingStarter } from "@/lib/starterTraining";
import { CalendarLinkHelp } from "@/components/calendar/CalendarLinkHelp";
import { positionName } from "@/lib/firmModules";
import { OUTREACH_MODULES } from "@/lib/outreachModules";
import { BrandPreview, brandColorList } from "@/components/firm/BrandPreview";
import { BrandColorPicker } from "@/components/firm/BrandColorPicker";
import { appDomainOk } from "@/lib/firmBrand";
import { bareDomain } from "@/lib/siteHost";
import { markWonNoCharge } from "@/lib/dealWon";
import type { ModuleAccessLevel } from "@/lib/firmActivation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { LoxoConnectCard } from "@/components/firm/LoxoConnectCard";
import { RecruiterPaperwork } from "@/components/firm/RecruiterPaperwork";
import { Check, ChevronLeft, ChevronRight, Plus, Trash2, AlertTriangle, Rocket, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import NeuralBackground from "@/components/fx/NeuralBackground";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { FIRM_TYPES, PACKAGES, ACCOUNT_AREAS, areaIncluded } from "@/lib/subAccountPlan";
import { TEMPLATE_KINDS } from "@/lib/firmWorkspace";
import { FORM_KINDS, formSlug, type FormKind } from "@/lib/firmForms";
import { FormFieldsEditor } from "@/components/firm/FormFieldsEditor";
import { PlaybookEditor } from "@/components/firm/PlaybookEditor";
import { starterPlaybook, normalizePlaybook } from "@/lib/firmPlaybook";
import {
  emptyFirm4, stagesFor, stepsForPackage, waitingItems, prefillFirm4, payWarning, templatesFor, formsFor,
  rolesFor, crmOptions, crmSync, PAY_TYPES, firmTimezone, DNC_CHOICES, type DncChoice, type Firm4State, type AccessRow, type StageId, type TeamRow,
} from "@/lib/firmActivation";
import { demoRows, demoChildRows, DEMO_DOCS, DEMO_INSURANCE_DOCS, DEMO_RECRUITER_DOCS } from "@/lib/firmDemoSeed";
import ActivationRunSheet from "@/components/firm/ActivationRunSheet";
import { goLive, loadActivationQueue, type GoLiveReport, type QueueRow } from "@/lib/firmGoLive";

import { laneSplit } from "@/lib/leadPlan";
import { ALERT_SOURCES, emptyAlertInbox, emptyEmailDrip, DEFAULT_FACEBOOK_DM, DAY_NAMES, RECRUITER_ADDONS, pullTimes, emptyRecruiterSetup, recruiterRow, recruiterSetupProblems, type RecruiterSetup } from "@/lib/recruiterSettings";
import { BILLING_MODES, helpFor, type BillingMode } from "@/lib/form4Help";
import { InfoTip } from "@/components/ui/InfoTip";
import { DialerSetupCard } from "@/components/firm/DialerSetupCard";
import { METHODS, SCOPES } from "../../../supabase/functions/_shared/twoStepRules";
import { defaultDialer } from "@/lib/firmDialerSettings";

const db = supabase as any;
const DRAFT = "firm-form-4";
const inputCls = "bg-white/[0.06] border-white/10 text-white placeholder:text-white/30";
const BG = "transparent";
const box = "rounded-2xl border border-white/10 bg-[hsla(218,42%,10%,.75)] backdrop-blur-xl p-5";

// Dec 23 2026 (Niko): every Form 4 question has a "?" that explains what it is (src/lib/form4Help.ts).
function Field({ label, children, wide, help }: { label: string; children: ReactNode; wide?: boolean; help?: string }) {
  const h = help ?? helpFor(label);
  return <label className={`block ${wide ? "sm:col-span-2" : ""}`}><span className="mb-1 flex items-center text-[11px] text-white/50">{label}{h && <InfoTip text={h} />}</span>{children}</label>;
}
function Choice<T extends string>({ value, options, onChange }: { value: T | ""; options: { k: T; l: string; d?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {options.map((o) => (
        <button key={o.k} type="button" onClick={() => onChange(o.k)}
          className={`text-left rounded-xl border p-3 transition-colors ${value === o.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.12)]" : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"}`}>
          <p className="text-sm font-semibold text-white">{value === o.k ? "✓ " : ""}{o.l}</p>{o.d && <p className="text-[11px] text-white/45 mt-0.5">{o.d}</p>}
        </button>
      ))}
    </div>
  );
}
/** Recruiter accounts (Dec 23 2026): connections, daily signal-lead load, dialing days and add-ons. Saved to firm_recruiter_settings. */
function RecruiterSetupCard({ value, onChange }: { value: RecruiterSetup; onChange: (v: RecruiterSetup) => void }) {
  const v = value;
  const up = (p: Partial<RecruiterSetup>) => onChange({ ...v, ...p });
  const num = (k: "daily_min" | "daily_max" | "firm_share" | "candidate_share" | "pulls_per_night" | "leads_per_pull" | "ma_pct") => (
    <Input type="number" min={0} className={inputCls} value={v[k] ?? (k === "pulls_per_night" ? 2 : k === "leads_per_pull" ? 20 : k === "ma_pct" ? 40 : 0)} onChange={(e) => up({ [k]: Math.max(0, Number(e.target.value) || 0) } as Partial<RecruiterSetup>)} />
  );
  const split = laneSplit(v.firm_share, v.ma_pct ?? 40);
  const drip = v.email_drip || emptyEmailDrip();
  const upD = (p: Partial<typeof drip>) => up({ email_drip: { ...drip, ...p } });
  const tick = (label: string, on: boolean, set: (b: boolean) => void, note?: string) => (
    <label className="flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-2.5 text-sm text-white">
      <input type="checkbox" className="mt-1" checked={on} onChange={(e) => set(e.target.checked)} />
      <span>{label}{note && <InfoTip text={note} />}{note && <span className="block text-[11px] text-white/45">{note}</span>}</span>
    </label>
  );
  const problems = recruiterSetupProblems(v);
  return (
    <div className={box}>
      <p className="mb-1 text-xs font-bold uppercase tracking-wider text-white/60">Recruiter connections & add-ons</p>
      <p className="mb-3 text-[11px] text-white/45">No passwords or API keys here. An ATS key goes into NewLight's secure settings. Nobody signs in to their AdvizorPro or LinkedIn as them.</p>
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/50">Add-ons</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {RECRUITER_ADDONS.map((a) => tick(a.l, !!v.addons[a.k], (b) => up({ addons: { ...v.addons, [a.k]: b } }), a.d))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="ATS"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={v.ats} onChange={(e) => up({ ats: e.target.value })}>{["", ...crmOptions("recruiter")].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{o || "Choose…"}</option>)}</select></Field>
        <Field label="LinkedIn profile"><Input className={inputCls} placeholder="https://www.linkedin.com/in/…" value={v.linkedin_url} onChange={(e) => up({ linkedin_url: e.target.value })} /></Field>
      </div>
      {v.addons.ats_sync && <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {tick("Bring over all ATS history once", v.ats_history_import, (b) => up({ ats_history_import: b }))}
        {tick("Push new calls and notes back to the ATS", v.push_calls_to_ats, (b) => up({ push_calls_to_ats: b }))}
      </div>}
      {v.addons.signal_leads && <>
        <p className="mb-2 mt-4 text-[11px] font-semibold uppercase tracking-wider text-white/50">Daily signal leads</p>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Business leads a day">{num("firm_share")}</Field><Field label="M&A share (%)">{num("ma_pct")}</Field>
          <Field label="Daily floor">{num("daily_min")}</Field><Field label="Daily cap">{num("daily_max")}</Field>
          <Field label="Pulls per night">{num("pulls_per_night")}</Field><Field label="Leads per pull (fully enriched)">{num("leads_per_pull")}</Field>
          <Field label="Lowest tier to dial"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={v.min_tier ?? "A"} onChange={(e) => up({ min_tier: e.target.value as RecruiterSetup["min_tier"] })}>
            {[["A", "A only"], ["B", "A and B"], ["C", "A, B and C"], ["any", "Any tier"]].map(([k, l]) => <option key={k} value={k} className="bg-[hsl(220,35%,12%)]">{l}</option>)}</select></Field>
          <Field label="Candidates per weekly run">{num("candidate_share")}</Field>
        </div>
        <p className="mt-1 text-[11px] text-white/45">{split.salary} salary-role firms + {split.ma} M&A firms a day (Jordan moves the M&A share in the weekly check-in). Pull times: {pullTimes(v.pulls_per_night ?? 2).join(", ")} (account time), one Claude usage window apart. The best leads move into the dialer at 7:45 AM, ready at 8.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {tick("On a short day, fill the rest with B-tier leads", !!v.fill_short_with_b, (b) => up({ fill_short_with_b: b }), "Off = the day stays short and Jordan is told. On = B-tier leads fill the gap, flagged B.")}
          <Field label="Weekly candidate run day"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={v.search_run_dow ?? 1} onChange={(e) => up({ search_run_dow: Number(e.target.value) })}>
            {DAY_NAMES.map((d, i) => <option key={d} value={i} className="bg-[hsl(220,35%,12%)]">{d}</option>)}</select></Field>
        </div>
        <p className="mb-1 mt-3 text-[11px] text-white/50">Dialing days (the pull runs only on these, in their time zone; they can change them on their calendar)</p>
        <div className="flex flex-wrap gap-1.5">
          {DAY_NAMES.map((d, i) => { const on = v.dialing_days.includes(i); return (
            <button key={d} type="button" onClick={() => up({ dialing_days: on ? v.dialing_days.filter((x) => x !== i) : [...v.dialing_days, i].sort() })}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${on ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)] text-white" : "border-white/10 text-white/50"}`}>{d}</button>
          ); })}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {tick("Their data-provider terms allow the daily pull", v.data_provider_ack, (b) => up({ data_provider_ack: b }), "They confirm it; NewLight doesn't log in to AdvizorPro as them.")}
          {tick("AdvizorPro is connected to their Claude account — turn on the daily pull", v.claude_pull_enabled, (b) => up({ claude_pull_enabled: b }))}
        </div>
        {(() => {
          const a = v.alert_inbox || emptyAlertInbox();
          const upA = (p: Partial<typeof a>) => up({ alert_inbox: { ...a, ...p } });
          return <>
            <p className="mb-1 mt-4 text-[11px] font-semibold uppercase tracking-wider text-white/50">Job-alert emails (LinkedIn, Indeed, CFP Board)</p>
            <p className="mb-2 text-[11px] text-white/45">Their saved-search alerts go to one email. Their own Claude reads new alerts there during the nightly pull (read-only, through their email connector) and adds them to the platform lists. No email password is ever entered here.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Email provider for job alerts"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={a.provider} onChange={(e) => upA({ provider: e.target.value as typeof a.provider })}>
                {[["unsure", "Not sure yet"], ["gmail", "Gmail / Google Workspace"], ["outlook", "Outlook / Microsoft 365"]].map(([k, l]) => <option key={k} value={k} className="bg-[hsl(220,35%,12%)]">{l}</option>)}</select></Field>
              <Field label="Email that gets the job alerts"><Input className={inputCls} placeholder="e.g. mike@squarelyfinancial.com" value={a.address} onChange={(e) => upA({ address: e.target.value })} /></Field>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {ALERT_SOURCES.map((x) => tick(`Alerts set up on ${x.l}`, a.platforms.includes(x.k), (b) => upA({ platforms: b ? [...a.platforms, x.k] : a.platforms.filter((p) => p !== x.k) }), x.how))}
            </div>
            <div className="mt-2">{tick("That email is connected to their Claude (read-only) — read job alerts each night", a.connector_on, (b) => upA({ connector_on: b }), "In their Claude: Settings → Connectors → Gmail or Outlook. The nightly pull reads only new job-alert emails.")}</div>
          </>;
        })()}
      </>}
      <p className="mb-1 mt-4 text-[11px] font-semibold uppercase tracking-wider text-white/50">Email drip to business leads</p>
      <p className="mb-2 text-[11px] text-white/45">4 emails in week 1, 3 in week 2, 2 in week 3, 1 in week 4, then one a quarter. CFP Board job-post firms go first, then Indeed/LinkedIn, then AdvizorPro. Stops when they reply, book or unsubscribe. Nothing sends until a sending route is chosen and connected.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {tick("Put business leads with an email on the drip", drip.on, (b) => upD({ on: b }))}
        <Field label="How drip emails send"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={drip.route} onChange={(e) => upD({ route: e.target.value as typeof drip.route })}>
          {[["undecided", "Not decided (plan only, nothing sends)"], ["loxo", "Their Loxo email sequences"], ["inboxes", "Separate sending inboxes"]].map(([k, l]) => <option key={k} value={k} className="bg-[hsl(220,35%,12%)]">{l}</option>)}</select></Field>
        <Field label="Emails a day (most)"><Input type="number" min={1} className={inputCls} value={drip.daily_cap} onChange={(e) => upD({ daily_cap: Math.max(1, Number(e.target.value) || 1) })} /></Field>
        <Field label="Sender name on drip emails"><Input className={inputCls} placeholder="e.g. Michael Gardia, Squarely Financial" value={drip.from_name} onChange={(e) => upD({ from_name: e.target.value })} /></Field>
        <Field label="Mailing address in the email footer"><Input className={inputCls} placeholder="Street, city, state ZIP" value={drip.physical_address} onChange={(e) => upD({ physical_address: e.target.value })} /></Field>
      </div>
      <p className="mb-1 mt-4 text-[11px] font-semibold uppercase tracking-wider text-white/50">Facebook messages to candidates</p>
      <Field label="Facebook message draft"><textarea rows={3} className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={v.facebook_dm ?? DEFAULT_FACEBOOK_DM} onChange={(e) => up({ facebook_dm: e.target.value })} /></Field>
      <p className="mt-1 text-[11px] text-white/45">The dialer gives each candidate a "Find on Facebook" link and this message filled in. He sends it himself (Facebook doesn't allow automated messages) and taps "DM sent" to log it.</p>
      <p className="mb-1 mt-4 text-[11px] font-semibold uppercase tracking-wider text-white/50">Fees for the Dialer's estimates</p>
      <p className="mb-2 text-[11px] text-white/45">Used only to show "Est. fee" on each lead. Book-based: book AUM × yearly revenue % × success-fee %. Salaried roles: midpoint of the posted pay × the salaried-hire %. Leave the salaried % blank to hide that estimate.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Success fee (% of T-12)"><Input type="number" min={0} step="0.1" className={inputCls} placeholder="8" value={v.fees?.t12_pct ?? 8} onChange={(e) => up({ fees: { ...(v.fees || {}), t12_pct: e.target.value === "" ? null : Math.max(0, Number(e.target.value)) } })} /></Field>
        <Field label="Yearly revenue as % of AUM"><Input type="number" min={0} step="0.1" className={inputCls} placeholder="1" value={v.fees?.revenue_pct ?? 1} onChange={(e) => up({ fees: { ...(v.fees || {}), revenue_pct: e.target.value === "" ? null : Math.max(0, Number(e.target.value)) } })} /></Field>
        <Field label="Fee on salaried hires (% of first-year pay)"><Input type="number" min={0} step="0.1" className={inputCls} placeholder="e.g. 20" value={v.fees?.salary_pct ?? ""} onChange={(e) => up({ fees: { ...(v.fees || {}), salary_pct: e.target.value === "" ? null : Math.max(0, Number(e.target.value)) } })} /></Field>
        <Field label="Minimum fee ($)"><Input type="number" min={0} step="1000" className={inputCls} placeholder="e.g. 25000" value={v.fees?.min_fee ?? ""} onChange={(e) => up({ fees: { ...(v.fees || {}), min_fee: e.target.value === "" ? null : Math.max(0, Number(e.target.value)) } })} /></Field>
      </div>

      {v.addons.signing_billing && <div className="mt-4">
        <p className="mb-2 flex items-center text-[11px] font-semibold uppercase tracking-wider text-white/50">Who runs signing & billing<InfoTip text="Pick who sends fee agreements, bills retainers and invoices placements. Either way the app keeps every engagement, fee, placement and guarantee date so reports and check-ins work." /></p>
        <div className="grid gap-2 sm:grid-cols-2">
          {BILLING_MODES.map((m) => {
            const on = (v.billing_mode || "newlight") === m.k;
            return (
              <button key={m.k} type="button" onClick={() => up({ billing_mode: m.k as BillingMode })}
                className={`rounded-xl border p-3 text-left ${on ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.12)]" : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"}`}>
                <p className="text-sm font-semibold text-white">{on ? "✓ " : ""}{m.l}</p>
                <ul className="mt-1.5 space-y-1 text-[11px] text-white/60">{m.steps.map((st) => <li key={st}>• {st}</li>)}</ul>
              </button>
            );
          })}
        </div>
      </div>}
      {v.addons.in_app_calling && <div className="mt-3">{tick("Call-recording announcement plays at the start of every call", v.recording_announcement_ok, (b) => up({ recording_announcement_ok: b }), "Required before in-app calling goes live (attorney review still open).")}</div>}
      {problems.length > 0 && <ul className="mt-3 space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-3 py-2 text-[11px] text-amber-200">{problems.map((p) => <li key={p}>• {p}</li>)}</ul>}
    </div>
  );
}
function AccessTable({ rows, onChange }: { rows: Record<string, AccessRow>; onChange: (r: Record<string, AccessRow>) => void }) {
  const set = (k: string, p: Partial<AccessRow>) => onChange({ ...rows, [k]: { ...rows[k], ...p } });
  const ST: { k: AccessRow["status"]; l: string }[] = [{ k: "", l: "Not started" }, { k: "requested", l: "Requested" }, { k: "granted", l: "Granted" }, { k: "na", l: "Don't have it" }];
  return (
    <div className="space-y-2">
      {Object.entries(rows).map(([k, r]) => (
        <div key={k} className="grid gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-3 sm:grid-cols-[1.3fr_1fr_1fr_1fr] items-center">
          <p className="text-sm text-white">{k}</p>
          <select value={r.status} onChange={(e) => set(k, { status: e.target.value as AccessRow["status"], date: e.target.value === "granted" && !r.date ? new Date().toISOString().slice(0, 10) : r.date })}
            className={`rounded-md border px-2 py-2 text-xs ${r.status === "granted" ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "border-white/10 bg-white/[0.06] text-white"}`}>
            {ST.map((s) => <option key={s.k} value={s.k} className="bg-[hsl(220,35%,12%)]">{s.l}</option>)}
          </select>
          <Input value={r.by} onChange={(e) => set(k, { by: e.target.value })} placeholder="Granted by" className={`text-xs ${inputCls}`} />
          <Input value={r.note} onChange={(e) => set(k, { note: e.target.value })} placeholder="Note" className={`text-xs ${inputCls}`} />
        </div>
      ))}
      <p className="text-[11px] text-white/40">The firm adds NewLight as a user or partner. Never type passwords here.</p>
    </div>
  );
}
function ListEditor({ items, onChange, long }: { items: string[]; onChange: (v: string[]) => void; long?: boolean }) {
  return (
    <div className="space-y-1.5">
      {items.map((x, i) => (
        <div key={i} className="flex gap-2">
          {long ? <textarea rows={2} value={x} onChange={(e) => onChange(items.map((y, j) => (j === i ? e.target.value : y)))} className={`flex-1 rounded-md border px-3 py-2 text-sm ${inputCls}`} />
            : <Input value={x} onChange={(e) => onChange(items.map((y, j) => (j === i ? e.target.value : y)))} className={`flex-1 ${inputCls}`} />}
          <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="text-white/30 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => onChange([...items, ""])}><Plus className="h-3.5 w-3.5 mr-1" /> Add</Button>
    </div>
  );
}

export default function FirmActivation() {
  const { clientId: routeId } = useParams();
  const navigate = useNavigate();
  const { user, setActiveClientId, isAdmin, isSessionLoading } = useWorkspace();
  const [clientId, setClientId] = useState<string | null>(routeId || null);
  const [s, setS] = useState<Firm4State>(emptyFirm4());
  const [stage, setStage] = useState<StageId>("confirm");
  const [draftId, setDraftId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [tplKind, setTplKind] = useState(TEMPLATE_KINDS[0].k);
  const [formKind, setFormKind] = useState<FormKind>("booking");
  // Dec 16 2026: a real firm's Activation Meeting (4) opens from its won-client record; a blank Activation Meeting (4) is for demo firms only.
  const [queue, setQueue] = useState<QueueRow[] | null>(null);
  const [demoStart, setDemoStart] = useState(false);
  const [report, setReport] = useState<GoLiveReport | null>(null);
  // Dec 17 2026: the paid prospect's Discovery Meeting (1) demo account. Activating it clears the sample clients and makes it theirs.
  const [prospectDemo, setProspectDemo] = useState(false);
  // An already-activated firm's Activation Meeting (4) opens on its go-live run sheet (the activation meeting), with a way back to the form.
  const [activated, setActivated] = useState(false);
  useEffect(() => { if (!routeId) loadActivationQueue().then(setQueue).catch(() => setQueue([])); }, [routeId]);
  // Picking a firm from the list keeps this page mounted: follow the address to that firm's record.
  useEffect(() => { if (routeId) { setClientId(routeId); setStage("confirm"); setDoneMsg(null); setReport(null); setActivated(false); } }, [routeId]);
  const set = <K extends keyof Firm4State>(k: K, v: Firm4State[K]) => setS((p) => ({ ...p, [k]: v }));

  // Load: saved Activation Meeting (4) draft, else prefill from client + Discovery Meeting (1), Onboarding Prep (2) and Pay & Sign (3) (lead and deal).
  useEffect(() => {
    if (!routeId) return;
    (async () => {
      const [{ data: c }, { data: d }] = await Promise.all([
        db.from("clients").select("*").eq("id", routeId).maybeSingle(),
        db.from("activation_drafts").select("id, form_data, draft_status").eq("client_id", routeId).eq("draft_name", DRAFT).maybeSingle(),
      ]);
      // Dec 26 2026: a deleted or wrong firm address crashed the form (null client). Send them back instead.
      if (!c) { toast.error("That firm account doesn't exist any more."); navigate("/admin/clients", { replace: true }); return; }
      const pd = !!c?.is_demo && c?.onboarding_stage === "prospect_demo";
      setProspectDemo(pd);
      if (d?.draft_status === "activated" && !c?.is_demo) { setActivated(true); setDoneMsg(`${c?.business_name || "This firm"} is live.`); }
      if (d?.form_data?.firm4) { setDraftId(d.id); { const f = { ...emptyFirm4(), ...d.form_data.firm4 }; setS({ ...f, playbook: normalizePlaybook(f.playbook, f.firm_type) }); } return; }
      const { data: deal } = await db.from("crm_deals").select("package, client_is_finra_member, provisioned_client_id, client_id").or(`provisioned_client_id.eq.${routeId},client_id.eq.${routeId}`).order("created_at", { ascending: false }).limit(1).maybeSingle();
      const { data: lead } = await db.from("nl_bdr_leads").select("business_name, owner_name, phone, owner_direct_phone, email, website, city, state, crd, niche").eq("provisioned_client_id", routeId).limit(1).maybeSingle();
      const base = prefillFirm4(emptyFirm4(), { client: c, lead, deal });
      if (pd) base.is_demo = false; // it becomes their real account
      if (base.firm_type) { base.templates = templatesFor(base.firm_type); base.forms = formsFor(base.firm_type); }
      setS(base);
    })();
  }, [routeId]);

  const stages = useMemo(() => stagesFor(s.package), [s.package]);
  const idx = Math.max(0, stages.findIndex((x) => x.id === stage));
  const steps = stepsForPackage(s.package);
  const waiting = waitingItems(s);
  const pickType = (t: Firm4State["firm_type"]) => { if (!t) return; setS((p) => ({ ...p, firm_type: t, templates: templatesFor(t), forms: formsFor(t), playbook: starterPlaybook(t, { ...p.playbook?.profile, "Firm name": p.playbook?.profile?.["Firm name"] || p.business_name, "Booking link": p.playbook?.profile?.["Booking link"] || "" }) })); };

  const ensureClient = async (): Promise<string | null> => {
    if (clientId) return clientId;
    // Only a demo firm gets a new record here. A real firm already has one from Discovery Meeting (1) (or was set up by hand):
    // starting from it keeps its deal, payments and signed fee agreement on the same record.
    if (!s.is_demo) { toast.error("Open Activation Meeting (4) from the won client, or tick Demo firm."); return null; }
    const slugBase = s.business_name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "firm";
    let slug = slugBase;
    for (let n = 2; n < 60; n++) { const { data } = await db.from("clients").select("id").eq("workspace_slug", slug).maybeSingle(); if (!data) break; slug = `${slugBase}-${n}`; }
    const { data, error } = await db.from("clients").insert({
      business_name: s.business_name, workspace_slug: slug, timezone: firmTimezone(s.state, null), service_package: s.package, active_steps: steps,
      firm_type: s.firm_type, is_demo: s.is_demo, owner_name: s.owner_name || null, owner_email: s.owner_email || null, owner_phone: s.owner_phone || null,
      website_url: s.website || null, industry: "Financial services", primary_location: (s.street || "").trim() || [s.city, s.state].filter(Boolean).join(", ") || null, status: "provisioning",
    }).select("id").single();
    if (error) { toast.error(error.message); return null; }
    setClientId(data.id);
    navigate(`/admin/firm-activation/${data.id}`, { replace: true });
    return data.id;
  };
  const saveDraft = async (id: string, status = "in_progress") => {
    const payload = { client_id: id, draft_name: DRAFT, form_data: { firm4: s }, draft_status: status, current_step: idx + 1, created_by: user?.id };
    if (draftId) await db.from("activation_drafts").update(payload).eq("id", draftId);
    else { const { data } = await db.from("activation_drafts").insert(payload).select("id").single(); if (data) setDraftId(data.id); }
  };
  const go = async (d: number) => {
    if (stage === "confirm" && d > 0 && (!s.business_name.trim() || !s.firm_type || !s.package)) return toast.error("Add the firm name, firm type and package first.");
    setBusy(true);
    // Dec 22 2026: a save that fails or hangs (e.g. the database is unreachable) must not leave "Saving…" stuck.
    let id: string | null = null;
    try {
      id = await Promise.race([ensureClient(), new Promise<never>((_, rej) => setTimeout(() => rej(new Error("Couldn't reach the database. Try again in a minute.")), 20000))]);
      if (id) await saveDraft(id);
    } catch (e: any) { toast.error(e?.message || "Couldn't save. Try again."); return; }
    finally { setBusy(false); }
    if (!id) return;
    const next = stages[idx + d]; if (next) { setStage(next.id); window.scrollTo(0, 0); }
  };

  const activate = async () => {
    setBusy(true);
    try {
      const id = await ensureClient(); if (!id) return;
      // Dec 17 2026: every Activation Meeting (4) save runs as one server step (all or nothing), so closing the tab mid-way can't
      // leave a half-set-up account. The emails and invites after it (goLive) are safe to repeat.
      const ownerEmail = s.owner_email.trim().toLowerCase();
      const team = s.team.filter((r) => r.name.trim() && /\S+@\S+\.\S+/.test(r.email.trim()))
        .map((r) => ({ full_name: r.name.trim(), email: r.email.trim().toLowerCase(), position: r.role, license: r.license || null, states: r.states || null }));
      if (/\S+@\S+\.\S+/.test(ownerEmail) && !team.some((r) => r.email === ownerEmail)) {
        team.unshift({ full_name: s.owner_name.trim() || ownerEmail, email: ownerEmail, position: rolesFor(s.firm_type).find((r) => /owner/i.test(r)) || "Owner / principal", license: null, states: s.state || null });
      }
      const pb = { ...s.playbook, profile: { ...s.playbook.profile, "Firm name": s.playbook.profile["Firm name"] || s.business_name }, updated_at: new Date().toISOString() };
      const { data: existingForms } = await db.from("firm_forms").select("kind, slug").eq("client_id", id);
      const sales = steps.includes(3);
      const { data: res, error: ae } = await db.rpc("admin_activate_firm", { p_client_id: id, p: {
        client: {
          business_name: s.business_name, legal_business_name: s.legal_name || null, firm_type: s.firm_type, service_package: s.package, active_steps: steps,
          is_demo: s.is_demo, owner_name: s.owner_name || null, owner_email: s.owner_email || null, owner_phone: s.owner_phone || null, website_url: s.website || null,
          primary_location: (s.street || "").trim() || [s.city, s.state].filter(Boolean).join(", ") || null, has_sales_team: s.team.length > 1,
        },
        sales,
        templates: TEMPLATE_KINDS.map((k) => ({ kind: k.k, content: s.templates[k.k].filter((x) => x.trim()) })),
        playbook: sales ? pb : null,
        objections: pb.objections.map((o) => o.objection).filter((x) => x.trim()),
        forms: FORM_KINDS.map((k) => ({ kind: k.k, title: s.forms[k.k].title, intro: s.forms[k.k].intro, fields: s.forms[k.k].fields,
          slug: existingForms?.find((f: any) => f.kind === k.k)?.slug || formSlug(s.business_name, k.k) })),
        waiting,
        team,
        clear_demo: prospectDemo && !s.is_demo,
        draft: { form_data: { firm4: s }, current_step: idx + 1 },
      } });
      if (ae) throw ae;
      // Dec 26 2026 (done-for-you): each person's meeting room, set by NewLight here.
      for (const r of s.team) {
        const room = (r.room || "").trim(); const em = r.email.trim().toLowerCase();
        if (room && /^https:\/\//i.test(room) && em) await db.from("firm_team_members").update({ meeting_room_url: room }).eq("client_id", id).ilike("email", em);
        // Dec 28 2026: their calendar link — becomes their busy-times link when they log in (migration 0112).
        const cal = cleanCalendarLink(r.calendar);
        if (cal && em) await db.from("firm_team_members").update({ calendar_ics_url: cal }).eq("client_id", id).ilike("email", em);
        const ph = (r.phone || "").trim();
        if (ph && em) await db.from("firm_team_members").update({ phone: ph }).eq("client_id", id).ilike("email", em).is("phone", null);
      }
      // Dec 31 2026 (Mike activation): Training was empty for every firm. Seed it from their templates once.
      {
        const [{ data: tpl }, { data: have }] = await Promise.all([
          db.from("firm_templates").select("kind, content").eq("client_id", id),
          db.from("firm_training_items").select("title").eq("client_id", id),
        ]);
        const add = missingStarter(buildStarterTraining(s.firm_type, tpl || []), (have || []).map((x: any) => x.title));
        if (add.length) await db.from("firm_training_items").insert(add.map((m, i) => ({ client_id: id, title: m.title, kind: m.kind, content: m.content, required: m.required, sort: (have || []).length + i })));
      }
      // Dec 31 2026: their own average client value drives their AI Insights pipeline value (never NewLight's $51,500).
      if (Number(s.client_value) > 0) await db.from("clients").update({ avg_deal_value: Number(s.client_value) }).eq("id", id);
      // Dec 31 2026 (Mike activation): the owner's own row — room, calendar, phone, and whether he works leads.
      if (/\S+@\S+\.\S+/.test(ownerEmail)) {
        const oRoom = (s.owner_room || "").trim(), oCal = cleanCalendarLink(s.owner_calendar || "");
        const patch: Record<string, unknown> = { sells: s.owner_sells ?? true };
        if (oRoom && /^https:\/\//i.test(oRoom)) patch.meeting_room_url = oRoom;
        if (oCal) patch.calendar_ics_url = oCal;
        if (s.owner_phone?.trim()) patch.phone = s.owner_phone.trim();
        await db.from("firm_team_members").update(patch).eq("client_id", id).ilike("email", ownerEmail);
      }
      // Dec 18 2026 (Niko): finishing Activation Meeting (4) always makes the firm a Won, live client — a no-charge win if
      // they never paid (src/lib/dealWon.ts). Paid deals are left as they are.
      if (!s.is_demo) {
        const { data: wonDeals } = await db.from("crm_deals").select("id").eq("provisioned_client_id", id);
        const { data: wonLeads } = await db.from("nl_bdr_leads").select("id, crm_deal_id").eq("provisioned_client_id", id);
        const dealIds = new Set<string>([...(wonDeals || []).map((d: any) => d.id), ...(wonLeads || []).map((l: any) => l.crm_deal_id).filter(Boolean)]);
        for (const dealId of dealIds) await markWonNoCharge({ dealId });
        for (const l of (wonLeads || []) as any[]) if (!l.crm_deal_id) await markWonNoCharge({ leadId: l.id });
      }
      // Dec 17 2026: what the firm can do in each growth module (view / approve / collaborate). Kept on the client's
      // service plan; services already running take it now, ones started later take it when they start (trigger).
      const ma = s.module_access || {};
      if (Object.keys(ma).length) {
        await db.from("svc_client_plan").upsert({ client_id: id, module_access: ma, updated_at: new Date().toISOString() }, { onConflict: "client_id" });
        for (const [mod, lvl] of Object.entries(ma)) await db.from("svc_client_services").update({ client_access: lvl }).eq("client_id", id).eq("module", mod);
      }
      // Dec 23 2026: the white-label booking page takes the firm's name, logo and first brand color from Form 4
      // (only fills what's empty; Settings → Branding edits it later).
      {
        const color = (s.brand_colors.match(/#[0-9a-f]{3,8}/i) || [])[0] || null;
        const { data: br } = await db.from("client_branding").select("id, company_name, calendar_logo_url, calendar_primary_color, logo_url, primary_color").eq("client_id", id).maybeSingle();
        const colors = brandColorList(s.brand_colors);
        const fill: Record<string, unknown> = { company_name: br?.company_name || s.business_name || null, logo_url: br?.logo_url || s.logo_url || null, calendar_logo_url: br?.calendar_logo_url || s.logo_url || null,
          primary_color: br?.primary_color || color, calendar_primary_color: br?.calendar_primary_color || color };
        // Dec 26 2026 (white label): typed here = saved (Settings → Branding edits them later).
        if (colors[1]) fill.secondary_color = colors[1];
        if (s.app_name.trim()) fill.app_display_name = s.app_name.trim().slice(0, 40);
        if (s.login_text.trim()) fill.login_branding_text = s.login_text.trim().slice(0, 300);
        const dom = bareDomain(s.app_domain || "");
        if (dom && appDomainOk(dom)) fill.app_domain = dom;
        const { error: be } = br ? await db.from("client_branding").update(fill).eq("id", br.id) : await db.from("client_branding").insert({ client_id: id, ...fill });
        if (be) toast.error(/app_domain|duplicate/.test(be.message) ? "Branding saved without the app address: another account already uses it." : `Branding not saved: ${be.message}`);
      }
      // Dec 23 2026: recruiter connections, daily load, dialing days and add-ons (src/lib/recruiterSettings.ts).
      if (s.firm_type === "recruiter") {
        const { data: { user } } = await supabase.auth.getUser();
        const rec = s.recruiter || emptyRecruiterSetup();
        const bad = recruiterSetupProblems(rec);
        if (bad.length) toast.error(`Recruiter settings not saved: ${bad[0]}`);
        else {
          const { error: re } = await db.from("firm_recruiter_settings").upsert(recruiterRow(id, rec, user?.id ?? null), { onConflict: "client_id" });
          if (re) toast.error(`Recruiter settings not saved: ${re.message}`);
        }
      }
      // Dec 23 2026: two-step sign-in choice → firm_compliance_settings (read by firm-two-step and the database policies).
      {
        // Dec 29 2026 (Niko): the Do Not Call choice goes to Contact Rules (only when one was picked, so a re-save never undoes Contact Rules edits).
        const dnc: Record<string, unknown> = s.dnc_choice ? { calls_businesses_only: s.dnc_choice === "business_only" } : {};
        if (s.dnc_choice === "registered") { if ((s.dnc_san || "").trim()) dnc.dnc_registry_san = s.dnc_san!.trim(); if (s.dnc_checked_on) dnc.dnc_registry_checked_on = s.dnc_checked_on; }
        const { error: te } = await db.from("firm_compliance_settings").upsert({ client_id: id, two_step_scope: s.two_step_scope === "all" ? "all" : "owner", two_step_method: s.two_step_method || "email", ...dnc }, { onConflict: "client_id" });
        if (te) toast.error(`Two-step setting not saved: ${te.message}`);
      }
      // Dec 23 2026: the firm Dialer's settings → firm_compliance_settings (hours now; the full JSON once dialer_settings exists).
      if (s.firm_type && s.firm_type !== "recruiter") {
        const dl = s.dialer || defaultDialer(s.firm_type, s.team.length);
        const base = { client_id: id, calling_start: dl.calling_start, calling_end: dl.calling_end };
        // Keep what was set after activation (pool autopilot and its last run) when Form 4 is saved again.
        const { data: had } = await db.from("firm_compliance_settings").select("dialer_settings").eq("client_id", id).maybeSingle();
        // Keep what's set outside Form 4: autopilot, texting registration progress and the calling app (unless Form 4 picked one).
        const hd = had?.dialer_settings || {};
        const keep: Record<string, unknown> = { ...(hd.autopilot ? { autopilot: hd.autopilot } : {}), ...(hd.texting ? { texting: hd.texting } : {}), ...(!(dl as any).call_app && hd.call_app ? { call_app: hd.call_app } : {}) };
        const { error: de } = await db.from("firm_compliance_settings").upsert({ ...base, dialer_settings: { ...dl, ...keep } }, { onConflict: "client_id" });
        if (de) await db.from("firm_compliance_settings").upsert(base, { onConflict: "client_id" });
      }
      let cleared = "";
      if (res?.cleared) {
        const paths: string[] = (res.cleared.paths || []).filter(Boolean);
        if (paths.length) await supabase.storage.from("firm-vault").remove(paths);
        cleared = ` Sample data removed (${res.cleared.households ?? 0} sample households).`;
        setProspectDemo(false);
      }
      let seeded = "";
      if (s.is_demo && s.firm_type) seeded = await seedDemo(id, s);
      if (!s.is_demo) {
        const { data: cRow0 } = await db.from("clients").select("timezone").eq("id", id).maybeSingle();
        // The firm's own zone (from its state), not NewLight's Pacific default — calendars and calling hours follow it.
        const tz = firmTimezone(s.state, cRow0?.timezone);
        if (tz !== cRow0?.timezone) await db.from("clients").update({ timezone: tz }).eq("id", id);
        const cRow = { timezone: tz };
        const ownerRole = rolesFor(s.firm_type).find((r) => /owner/i.test(r)) || "Owner / principal";
        setReport(await goLive({
          clientId: id, ownerName: s.owner_name.trim(), ownerEmail: s.owner_email, ownerPhone: s.owner_phone, ownerRole,
          timezone: cRow?.timezone || null, origin: window.location.origin,
        }));
      }
      setDoneMsg(`${s.business_name} is live.${seeded}${cleared}`);
    } catch (e: any) {
      toast.error(e.message || "Activation failed");
    } finally { setBusy(false); }
  };

  if (isSessionLoading) return null;
  if (!user) return <Navigate to="/auth" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;

  if (doneMsg) {
    return (
      <><NeuralBackground /><div className="nl-shell relative z-[1] min-h-screen p-4 md:p-8" style={{ background: BG }}>
        <div className="mx-auto max-w-3xl space-y-4">
        <div className={`${box} text-center`}>
          <Rocket className="mx-auto h-10 w-10 text-[hsl(197,92%,68%)]" />
          <p className="mt-3 text-lg font-bold text-white">{doneMsg}</p>
          <p className="text-sm text-white/50 mt-1">{waiting.length} setup items are on their checklist.</p>
          {report && (
            <ul className="mt-4 space-y-1.5 text-left text-xs">
              {([
                ["Live date on the deal", report.liveStamped === "done" || report.liveStamped === "already", report.liveStamped === "no deal" ? "No paid deal linked to this firm" : report.liveStamped === "failed" ? "Couldn't stamp it; try Activate again" : "Stamped"],
                ["Owner's sign-in invite", report.invite === "sent" || report.invite === "already", report.invite === "sent" ? `Emailed to ${s.owner_email}` : report.invite === "already" ? "Already invited" : report.invite === "no email" ? "No owner email on Activation Meeting (4)" : report.inviteDetail || "Didn't send"],
                ...(report.team ? [["Team sign-in invites", report.team.failed.length === 0, report.team.failed.length ? `Didn't send to ${report.team.failed.join(", ")}. Resend from Invite their team` : `${report.team.sent} sent${report.team.already ? `, ${report.team.already} already invited` : ""}`]] as [string, boolean, string][] : []),
                ["Owner's booking link", !!report.bookingUrl, report.bookingUrl || "Made once the owner has a login"],
                ["\"You're live\" email", report.welcome === "sent" || report.welcome === "already", report.welcome === "sent" ? "Sent" : report.welcome === "already" ? "Sent earlier" : report.welcome === "skipped" ? "Waits for the invite" : report.welcomeDetail || "Didn't send"],
              ] as [string, boolean, string][]).map(([label, ok, note]) => (
                <li key={label} className="flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                  {ok ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" /> : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />}
                  <span><span className="font-semibold text-white/85">{label}</span><span className="block break-all text-white/50">{note}</span></span>
                </li>
              ))}
            </ul>
          )}
          {report && (report.invite === "failed" || report.welcome === "failed" || report.liveStamped === "failed") && (
            <p className="mt-2 text-[11px] text-white/45">Pressing Activate again only redoes the steps that didn't finish.</p>
          )}
          <div className="mt-5 flex justify-center gap-2">
            <Button className="bg-[hsl(211,96%,55%)]" onClick={() => { setActiveClientId(clientId); try { sessionStorage.setItem("nl-firm-last", clientId!); } catch { /* storage off */ } navigate("/firm"); }}>Open their workspace</Button>
            <Button variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => { try { sessionStorage.setItem("nl-firm-last", clientId!); } catch { /* storage off */ } navigate("/firm/positions"); }}>Invite their team</Button>
            {activated && <Button variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => { setDoneMsg(null); setActivated(false); }}>Edit Activation Meeting (4)</Button>}
            <Button variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => navigate("/admin/firm-activation")}>Activate another</Button>
          </div>
        </div>
        {clientId && !s.is_demo && (
          <ActivationRunSheet clientId={clientId} firmName={s.business_name} ownerName={s.owner_name} steps={steps} insurance={s.firm_type === "insurance"} waiting={waiting} />
        )}
        </div>
      </div></>
    );
  }

  if (!routeId && !clientId && !demoStart) {
    const won = (queue || []).filter((q) => q.kind === "won");
    const other = (queue || []).filter((q) => q.kind === "other");
    const pick = (q: QueueRow) => navigate(`/admin/firm-activation/${q.clientId}`);
    const Row = ({ q }: { q: QueueRow }) => (
      <button onClick={() => pick(q)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-left hover:bg-white/[0.06]">
        <span><span className="block text-sm font-semibold text-white">{q.name}</span>
          <span className="block text-[11px] text-white/45">{[q.owner, PACKAGES.find((p) => p.k === q.pkg)?.l || q.pkg, q.paidAt && `paid ${new Date(q.paidAt).toLocaleDateString()}`].filter(Boolean).join(" · ") || "No paid deal"}</span></span>
        <ChevronRight className="h-4 w-4 shrink-0 text-white/40" />
      </button>
    );
    return (
      <><NeuralBackground /><div className="nl-shell relative z-[1] min-h-screen p-4 md:p-8" style={{ background: BG }}>
        <div className="mx-auto max-w-2xl space-y-4">
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[hsl(197,92%,68%)]/80">Activation Meeting (4)</p>
              <h1 className="text-2xl font-bold text-white">Which firm are you activating?</h1>
              <p className="text-sm text-white/50">Activation Meeting (4) opens on the firm's own record, filled in from Discovery Meeting (1), Onboarding Prep (2) and Pay & Sign (3).</p>
            </div>
            <Button variant="ghost" className="text-white/50" onClick={() => navigate("/admin")}>Exit</Button>
          </div>
          <div className={box}>
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">Paid and signed, not live yet</p>
            {queue === null ? <p className="text-sm text-white/45">Loading…</p>
              : won.length ? <div className="space-y-2">{won.map((q) => <Row key={q.clientId} q={q} />)}</div>
              : <p className="text-sm text-white/45">No one is waiting. A client shows here once they finish Pay &amp; Sign (3).</p>}
          </div>
          {other.length > 0 && (
            <div className={box}>
              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-white/60">Other accounts set up by hand</p>
              <p className="mb-3 text-[11px] text-white/45">No paid deal is linked to these. Activate only if their agreement is handled outside Pay &amp; Sign.</p>
              <div className="space-y-2">{other.map((q) => <Row key={q.clientId} q={q} />)}</div>
            </div>
          )}
          <button onClick={() => { setDemoStart(true); set("is_demo", true); }} className="text-xs text-white/50 underline hover:text-white">Set up a demo firm instead</button>
        </div>
      </div></>
    );
  }

  const typeLabel = FIRM_TYPES.find((t) => t.k === s.firm_type)?.l;
  return (
    <><NeuralBackground /><div className="nl-shell relative z-[1] min-h-screen p-4 md:p-8" style={{ background: BG }}>
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[hsl(197,92%,68%)]/80">Activation Meeting (4)</p>
            <h1 className="text-2xl font-bold text-white">{s.business_name || "New firm"}</h1>
            <p className="text-sm text-white/50">{[typeLabel, PACKAGES.find((p) => p.k === s.package)?.l, s.is_demo && "Demo"].filter(Boolean).join(" · ") || "Fill this in with the firm on the call."}</p>
            {prospectDemo && <p className="mt-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">This is the demo account built when they booked. Activating removes the sample clients, documents and form answers and makes it their real account.</p>}
          </div>
          <Button variant="ghost" className="text-white/50" onClick={() => navigate("/admin")}>Exit</Button>
        </div>
        <div className="mb-6 flex gap-1.5 overflow-x-auto pb-1">
          {stages.map((x, i) => (
            <button key={x.id} onClick={() => (clientId || i === 0) && setStage(x.id)} className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold ${x.id === stage ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.16)] text-white" : i < idx ? "border-emerald-500/30 text-emerald-300" : "border-white/10 text-white/45"}`}>
              {i < idx ? <Check className="h-3 w-3" /> : <span>{i + 1}</span>} {x.l}
            </button>
          ))}
        </div>

        {stage === "confirm" && (
          <div className="space-y-4">
            <div className={box}>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">The firm · filled from Discovery Meeting (1), Onboarding Prep (2) and Pay & Sign (3) where we have it</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Firm name *"><Input className={inputCls} value={s.business_name} onChange={(e) => set("business_name", e.target.value)} /></Field>
                <Field label="Legal name"><Input className={inputCls} value={s.legal_name} onChange={(e) => set("legal_name", e.target.value)} /></Field>
                <Field label="Owner / main contact"><Input className={inputCls} value={s.owner_name} onChange={(e) => set("owner_name", e.target.value)} /></Field>
                <Field label="Owner email (leave blank for demos: no invites go out)"><Input className={inputCls} value={s.owner_email} onChange={(e) => set("owner_email", e.target.value)} /></Field>
                <Field label="Owner phone"><Input className={inputCls} value={s.owner_phone} onChange={(e) => set("owner_phone", e.target.value)} /></Field>
                <Field label="Website"><Input className={inputCls} value={s.website} onChange={(e) => set("website", e.target.value)} /></Field>
                <Field label="City"><Input className={inputCls} value={s.city} onChange={(e) => set("city", e.target.value)} /></Field>
                <Field label="State"><Input className={inputCls} value={s.state} onChange={(e) => set("state", e.target.value)} /></Field>
                <Field label="CRD / NPN"><Input className={inputCls} value={s.crd} onChange={(e) => set("crd", e.target.value)} /></Field>
                <Field label="Mailing address (shown in their email footers)" wide><Input className={inputCls} placeholder="Street, city, state ZIP" value={s.street || ""} onChange={(e) => set("street", e.target.value)} /></Field>
              </div>
            </div>
            <div className={box}>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">Firm type · loads their template</p>
              <Choice value={s.firm_type} options={FIRM_TYPES.map((t) => ({ k: t.k, l: t.l, d: t.blurb }))} onChange={pickType} />
            </div>
            <div className={box}>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">Package · trims this form and their workspace</p>
              <Choice value={s.package} options={PACKAGES.map((p) => ({ k: p.k, l: p.l, d: p.blurb }))} onChange={(v) => set("package", v)} />
              {s.package && (
                <ul className="mt-4 grid gap-1 sm:grid-cols-2">
                  {ACCOUNT_AREAS.map((a) => { const inc = areaIncluded(a.step, steps); return <li key={a.label} className={`text-[11px] ${inc ? "text-white/80" : "text-white/30 line-through"}`}>{inc ? "✓" : "–"} {a.label}</li>; })}
                </ul>
              )}
              <label className="mt-4 flex items-center gap-2 text-sm text-white/70"><input type="checkbox" checked={s.is_demo} onChange={(e) => set("is_demo", e.target.checked)} /> Demo firm (fills in sample clients, never billed)</label>
            </div>
          </div>
        )}

        {stage === "business" && (
          <div className="space-y-4">
            <div className={box}>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">Registration</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="How they're registered"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.registration} onChange={(e) => set("registration", e.target.value)}>
                  {["", "SEC-registered RIA", "State-registered RIA", "Broker-dealer affiliated (FINRA member)", "Dually registered (hybrid)", "Licensed insurance agency", "Licensed employment / staffing agency", "Recruiting agency (no state license needed)"].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{o || "Choose…"}</option>)}
                </select></Field>
                <Field label={s.firm_type === "recruiter" ? "Industries and roles they place" : s.firm_type === "insurance" ? "Agency / carrier partners" : s.firm_type === "hybrid" ? "Broker-dealer (approves marketing too)" : "Broker-dealer (if any)"}><Input className={inputCls} value={s.broker_dealer} onChange={(e) => set("broker_dealer", e.target.value)} /></Field>
                <Field label="States they're registered or licensed in"><Input className={inputCls} value={s.license_states} onChange={(e) => set("license_states", e.target.value)} /></Field>
                <Field label={s.firm_type === "recruiter" ? "Placements per year" : s.firm_type === "insurance" ? "Annual premium written" : "Assets under management"}><Input className={inputCls} value={s.aum_or_premium} onChange={(e) => set("aum_or_premium", e.target.value)} /></Field>
                <Field label={s.firm_type === "recruiter" ? "Active hiring clients" : "Number of clients"}><Input className={inputCls} value={s.clients_count} onChange={(e) => set("clients_count", e.target.value)} /></Field>
                <Field label="What a new client is worth to them ($, first year)"><Input className={inputCls} placeholder={s.firm_type === "recruiter" ? "e.g. 30000 (average placement fee)" : s.firm_type === "insurance" ? "e.g. 2500 (first-year commission)" : "e.g. 8000 (first-year fees)"} value={s.client_value || ""} onChange={(e) => set("client_value", e.target.value.replace(/[^0-9.]/g, ""))} /></Field>
              </div>
            </div>
            <div className={box}>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">Compliance</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={s.firm_type === "recruiter" ? "Compliance / HR contact" : s.firm_type === "insurance" ? "Compliance contact" : "Chief compliance officer (CCO)"}><Input className={inputCls} value={s.compliance_name} onChange={(e) => set("compliance_name", e.target.value)} /></Field>
                <Field label="Compliance email"><Input className={inputCls} value={s.compliance_email} onChange={(e) => set("compliance_email", e.target.value)} /></Field>
                <Field label="How approvals work (who signs off, through what system)" wide><Input className={inputCls} value={s.approval_process} onChange={(e) => set("approval_process", e.target.value)} /></Field>
                <Field label="Typical approval time (days)"><Input className={inputCls} value={s.approval_days} onChange={(e) => set("approval_days", e.target.value)} /></Field>
                <Field label={s.firm_type === "recruiter" ? "Where emails, texts and candidate records are kept" : "Email/text archiving vendor"}><Input className={inputCls} placeholder={s.firm_type === "recruiter" ? "e.g. Bullhorn, Google Workspace, none" : "e.g. Smarsh, Global Relay, none"} value={s.archiving_vendor} onChange={(e) => set("archiving_vendor", e.target.value)} /></Field>
                {s.firm_type !== "insurance" && s.firm_type !== "recruiter" && <>
                  <Field label="Form ADV link"><Input className={inputCls} value={s.adv_link} onChange={(e) => set("adv_link", e.target.value)} /></Field>
                  <Field label="Form CRS link"><Input className={inputCls} value={s.crs_link} onChange={(e) => set("crs_link", e.target.value)} /></Field>
                </>}
                <Field label="Required disclosures (footer, ads)" wide><textarea rows={3} className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.disclosures} onChange={(e) => set("disclosures", e.target.value)} /></Field>
              </div>
            </div>
            <div className={box}>
              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-white/60">Their software</p>
              <p className="mb-3 text-[11px] text-white/45">Their CRM stays their system of record. We hand off booked meetings, outcomes and notes into it, tagged "Source: NewLight".</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="CRM"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.current_crm} onChange={(e) => set("current_crm", e.target.value)}>{["", ...crmOptions(s.firm_type)].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{o || "Choose…"}</option>)}</select></Field>
                {s.firm_type === "recruiter" ? <>
                  <Field label="Job boards"><Input className={inputCls} placeholder="e.g. LinkedIn, Indeed, ZipRecruiter, niche boards" value={s.carriers} onChange={(e) => set("carriers", e.target.value)} /></Field>
                  <Field label="Sourcing tools"><Input className={inputCls} placeholder="e.g. LinkedIn Recruiter, SeekOut, Apollo" value={s.planning_tool} onChange={(e) => set("planning_tool", e.target.value)} /></Field>
                  <Field label="Background-check vendor"><Input className={inputCls} placeholder="e.g. Checkr, HireRight, client handles it" value={s.fmo_upline} onChange={(e) => set("fmo_upline", e.target.value)} /></Field>
                </> : s.firm_type === "insurance" ? <>
                  <Field label="FMO / IMO upline"><Input className={inputCls} placeholder="Who handles their carrier contracts" value={s.fmo_upline} onChange={(e) => set("fmo_upline", e.target.value)} /></Field>
                  <Field label="Main carriers" wide><Input className={inputCls} placeholder="e.g. Humana, Aetna, Mutual of Omaha" value={s.carriers} onChange={(e) => set("carriers", e.target.value)} /></Field>
                  <Field label="Quoting / enrollment tool"><Input className={inputCls} placeholder="e.g. Sunfire, ConnectureDRX, carrier e-apps" value={s.planning_tool} onChange={(e) => set("planning_tool", e.target.value)} /></Field>
                </> : <>
                  <Field label="Custodian(s)"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.custodians} onChange={(e) => set("custodians", e.target.value)}>{["", ...["Schwab", "Fidelity", "Pershing", "Altruist", "LPL", "Raymond James", "Multiple", "Other"]].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{o || "Choose…"}</option>)}</select></Field>
                  <Field label="Portfolio / reporting"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.portfolio_tool} onChange={(e) => set("portfolio_tool", e.target.value)}>{["", ...["Orion", "Black Diamond", "Tamarac", "Addepar", "Advyzon", "Custodian only", "Other"]].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{o || "Choose…"}</option>)}</select></Field>
                  <Field label="Financial planning"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.planning_tool} onChange={(e) => set("planning_tool", e.target.value)}>{["", ...["eMoney", "MoneyGuide", "RightCapital", "Income Lab", "Other", "None"]].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{o || "Choose…"}</option>)}</select></Field>
                </>}
                <Field label="AI notetaker"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.notetaker} onChange={(e) => set("notetaker", e.target.value)}>{["", ...["Jump", "Zocks", "Finmate", "Zoom AI Companion", "Other", "None"]].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{o || "Choose…"}</option>)}</select></Field>
                <Field label="E-sign / onboarding forms"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.esign_tool} onChange={(e) => set("esign_tool", e.target.value)}>{["", ...["DocuSign", "PreciseFP", "Adobe Sign", "Custodian e-sign", "Other", "None"]].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{o || "Choose…"}</option>)}</select></Field>
                <Field label="Calendar"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.calendar_tool} onChange={(e) => set("calendar_tool", e.target.value)}>{["", ...["Google Calendar", "Outlook / Microsoft 365", "Calendly", "Other"]].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{o || "Choose…"}</option>)}</select></Field>
              </div>
              {s.current_crm && <p className={`mt-3 rounded-lg border px-3 py-2 text-[11px] ${crmSync(s.current_crm).level === "native" ? "border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-200" : crmSync(s.current_crm).level === "zapier" ? "border-sky-500/30 bg-sky-500/[0.06] text-sky-200" : "border-white/10 bg-white/[0.03] text-white/60"}`}>
                <b>{crmSync(s.current_crm).level === "native" ? "Direct sync" : crmSync(s.current_crm).level === "zapier" ? "Zapier" : "CSV"}:</b> {crmSync(s.current_crm).note}
              </p>}
            </div>
            {s.firm_type === "recruiter" && <RecruiterSetupCard value={s.recruiter || emptyRecruiterSetup()} onChange={(v) => set("recruiter", v)} />}
            {s.firm_type === "recruiter" && clientId && <LoxoConnectCard clientId={clientId} inputCls={inputCls} />}
            {s.firm_type === "recruiter" && clientId && (
              <div className={box}>
                <p className="mb-1 text-xs font-bold uppercase tracking-wider text-white/60">His agreements and payment</p>
                <p className="mb-3 text-[11px] text-white/50">A hiring firm counts as won only once his fee agreement is signed and the first payment arrives. Upload his templates and his bank's wire instruction sheet here. On each deal he attaches the signed fee agreement and the wire confirmation in Step & records.</p>
                <RecruiterPaperwork clientId={clientId} editable />
              </div>
            )}
            <div className={box}>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">Brand</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <BrandColorPicker value={s.brand_colors} onChange={(v) => set("brand_colors", v)} logoUrl={s.logo_url} />
                <Field label="Logo link (https)"><Input className={inputCls} placeholder="https://…/logo.png" value={s.logo_url} onChange={(e) => set("logo_url", e.target.value)} /></Field>
                <Field label="App name on their phone (optional)"><Input className={inputCls} placeholder={s.business_name || "Their firm name"} maxLength={40} value={s.app_name} onChange={(e) => set("app_name", e.target.value)} /></Field>
                <Field label="Sign-in page message (optional)"><Input className={inputCls} placeholder="Sign in to your team account" maxLength={300} value={s.login_text} onChange={(e) => set("login_text", e.target.value)} /></Field>
                <Field label="Their own app address (optional)"><Input className={inputCls} placeholder="app.theirfirm.com" value={s.app_domain} onChange={(e) => set("app_domain", e.target.value)} /></Field>
              </div>
              <BrandPreview s={s} clientId={clientId} />
              <div className="mt-4 space-y-3">
                <p className="text-xs font-semibold text-white/80">Branding requests (NewLight applies these by hand)</p>
                <Field label="Sign-in & landing page — welcome headline, short line, background or photo">
                  <textarea rows={2} className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} placeholder="e.g. Headline 'Welcome to the Clark team', our office photo behind it, keep it dark…" value={s.landing_notes || ""} onChange={(e) => { set("landing_notes", e.target.value); if (s.look_notes_done) set("look_notes_done", false); }} />
                </Field>
                <Field label="App look — colors, sidebar, buttons, fonts">
                  <textarea rows={2} className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} placeholder="e.g. Light background, our navy on the sidebar, rounder buttons, use our font (Montserrat)…" value={s.look_notes} onChange={(e) => { set("look_notes", e.target.value); if (s.look_notes_done) set("look_notes_done", false); }} />
                </Field>
                <Field label="Something else">
                  <textarea rows={2} className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} placeholder="Anything else about how their app should look" value={s.other_brand_notes || ""} onChange={(e) => { set("other_brand_notes", e.target.value); if (s.look_notes_done) set("look_notes_done", false); }} />
                </Field>
                {(s.look_notes.trim() || (s.landing_notes || "").trim() || (s.other_brand_notes || "").trim()) && <p className="text-[11px] text-white/45">Shows on NewLight's Branding page and at the top of AI Growth Advisor → Today until someone marks it done. Public page words stay factual — no performance claims or testimonials.</p>}
              </div>
            </div>
          </div>
        )}

        {stage === "found" && (
          <div className="space-y-4">
            <div className={box}><p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">Account access · Step 1</p><AccessTable rows={s.access1} onChange={(r) => set("access1", r)} /></div>
            <div className={box}><div className="grid gap-3 sm:grid-cols-2">
              <Field label="Target cities / service area"><Input className={inputCls} value={s.target_cities} onChange={(e) => set("target_cities", e.target.value)} /></Field>
              <Field label="Ideal clients (e.g. retirees, physicians, business owners)"><Input className={inputCls} value={s.audiences} onChange={(e) => set("audiences", e.target.value)} /></Field>
              <Field label="Review and directory sites compliance allows" wide><Input className={inputCls} value={s.review_sites} onChange={(e) => set("review_sites", e.target.value)} /></Field>
            </div></div>
            <div className={box}><ModuleAccessPicker step="Step One" value={s.module_access || {}} onChange={(v) => set("module_access", v)} /></div>
          </div>
        )}

        {stage === "ads" && (
          <div className="space-y-4">
            <div className={box}><p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">Account access · Step 2</p><AccessTable rows={s.access2} onChange={(r) => set("access2", r)} /></div>
            <div className={box}><div className="grid gap-3 sm:grid-cols-2">
              <Field label="Monthly ad budget"><Input className={inputCls} value={s.ad_budget} onChange={(e) => set("ad_budget", e.target.value)} /></Field>
              <Field label="Who pays the ad accounts"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.ad_payer} onChange={(e) => set("ad_payer", e.target.value)}>{["", "Firm's card on the ad account", "NewLight bills it back"].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{o || "Choose…"}</option>)}</select></Field>
              <Field label="Offers and claims compliance approved" wide><textarea rows={2} className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.approved_offers} onChange={(e) => set("approved_offers", e.target.value)} /></Field>
              <Field label="Landing page domain"><Input className={inputCls} value={s.landing_domain} onChange={(e) => set("landing_domain", e.target.value)} /></Field>
              <Field label="Who gets new leads"><Input className={inputCls} value={s.lead_routing} onChange={(e) => set("lead_routing", e.target.value)} /></Field>
            </div></div>
            <div className={box}><ModuleAccessPicker step="Step Two" value={s.module_access || {}} onChange={(v) => set("module_access", v)} /></div>
          </div>
        )}

        {stage === "team" && (
          <div className={box}>
            <p className="mb-1 text-xs font-bold uppercase tracking-wider text-white/60">Team & pay</p>
            <p className="mb-3 text-[11px] text-white/45">Pay is entered by hand and never calculated. Their logins come later.</p>
            {/* Dec 31 2026 (Mike activation): the owner gets the same setup as everyone else — meeting room, calendar, and whether
                he works leads himself (owner + salesman layout with the Dialer). */}
            <div className="mb-3 rounded-xl border border-[hsla(211,96%,60%,.35)] bg-[hsla(211,96%,60%,.06)] p-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/60">Owner · {s.owner_name || "main contact"}</p>
              <div className="grid gap-2 sm:grid-cols-3">
                <Input className={inputCls} placeholder="Owner's Zoom link (Personal Room)" value={s.owner_room || ""} onChange={(e) => set("owner_room", e.target.value)} />
                <Input className={inputCls} placeholder="Owner's calendar link (Google / Outlook / iCloud .ics)" value={s.owner_calendar || ""} onChange={(e) => set("owner_calendar", e.target.value)} />
                <label className="flex items-center gap-2 text-xs text-white/80"><input type="checkbox" checked={s.owner_sells ?? true} onChange={(e) => set("owner_sells", e.target.checked)} /> Owner also works leads (Dialer, My Leads)</label>
              </div>
              <p className="mt-2 text-[11px] text-white/45">Zoom link: in Zoom → Meetings → Personal Room → Copy invitation link (Teams or Meet work too). It's put on every meeting on their calendar, the booking confirmation, reminders and calendar invites. They can change it later in Settings → Your profile.</p>
              {!s.owner_room?.trim() && <p className="mt-1 text-[11px] text-amber-300">No Zoom link yet: meetings booked with the owner will have no video link until it's added.</p>}
              {s.owner_room && !/^https:\/\//i.test(s.owner_room.trim()) && <p className="mt-2 text-[11px] text-amber-300">The meeting room link must start with https://</p>}
              {s.owner_calendar && !cleanCalendarLink(s.owner_calendar) && <p className="mt-2 text-[11px] text-amber-300">That calendar link isn't an https:// or webcal:// address.</p>}
            </div>
            <div className="space-y-3">
              {s.team.map((r, i) => {
                const up = (p: Partial<TeamRow>) => set("team", s.team.map((x, j) => (j === i ? { ...x, ...p } : x)));
                const warn = payWarning(r);
                return (
                  <div key={i} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                    <div className="grid gap-2 sm:grid-cols-4">
                      <Input className={inputCls} placeholder="Name" value={r.name} onChange={(e) => up({ name: e.target.value })} />
                      <Input className={inputCls} placeholder="Email" value={r.email} onChange={(e) => up({ email: e.target.value })} />
                      <select className={`rounded-md border px-2 text-xs ${inputCls}`} value={r.role} onChange={(e) => up({ role: e.target.value })}>{[...new Set([...rolesFor(s.firm_type), r.role].filter(Boolean))].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{positionName(o, s.firm_type)}</option>)}</select>
                      <Input className={inputCls} placeholder={s.firm_type === "insurance" ? "NPN / license #" : s.firm_type === "recruiter" ? "Licenses (if any)" : "CRD #"} value={r.license} onChange={(e) => up({ license: e.target.value })} />
                      <Input className={inputCls} placeholder="Licensed states" value={r.states} onChange={(e) => up({ states: e.target.value })} />
                      <select className={`rounded-md border px-2 text-xs ${inputCls}`} value={r.pay_type} onChange={(e) => up({ pay_type: e.target.value })}>{PAY_TYPES.map((o) => <option key={o} className="bg-[hsl(220,35%,12%)]">{o}</option>)}</select>
                      <Input className={inputCls} placeholder="Amount (e.g. 40% split, $75/meeting)" value={r.pay_amount} onChange={(e) => up({ pay_amount: e.target.value })} />
                      <Input className={inputCls} placeholder="Mobile phone" value={r.phone || ""} onChange={(e) => up({ phone: e.target.value })} />
                      <Input className={inputCls} placeholder="Zoom link (Personal Room)" value={r.room || ""} onChange={(e) => up({ room: e.target.value })} />
                      <Input className={inputCls} placeholder="Calendar link (Google / Outlook / iCloud .ics)" value={r.calendar || ""} onChange={(e) => up({ calendar: e.target.value })} />
                      <div className="flex gap-2"><Input className={inputCls} placeholder="Notes" value={r.notes} onChange={(e) => up({ notes: e.target.value })} />
                        <button onClick={() => set("team", s.team.filter((_, j) => j !== i))} className="text-white/30 hover:text-red-300"><Trash2 className="h-4 w-4" /></button></div>
                    </div>
                    {warn && <p className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-300"><AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {warn}</p>}
                    {r.calendar && !cleanCalendarLink(r.calendar) && <p className="mt-2 text-[11px] text-amber-300">That calendar link isn't an https:// or webcal:// address.</p>}
                    {i === 0 && <CalendarLinkHelp className="mt-2" />}
                  </div>
                );
              })}
            </div>
            <Button size="sm" variant="outline" className="mt-3 border-white/15 bg-transparent text-white" onClick={() => set("team", [...s.team, { name: "", email: "", role: rolesFor(s.firm_type).find((r) => !/owner/i.test(r)) || rolesFor(s.firm_type)[0], license: "", states: "", pay_type: PAY_TYPES[0], pay_amount: "", notes: "" }])}><Plus className="h-3.5 w-3.5 mr-1" /> Add person</Button>
            <div className="mt-4 max-w-sm"><Field label="Who approves payouts"><Input className={inputCls} value={s.payout_approver} onChange={(e) => set("payout_approver", e.target.value)} /></Field></div>
          </div>
        )}

        {stage === "templates" && (
          <div className="space-y-4">
            <div className={box}>
              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-white/60 flex items-center gap-2"><Sparkles className="h-3.5 w-3.5" /> Sales playbook · fill in with the firm</p>
              <p className="mb-3 text-[11px] text-white/45">Their company in their words, their answers to objections, and their call script. Blanks like [Firm name] fill in everywhere. They can keep editing it later under Templates.</p>
              <PlaybookEditor value={s.playbook} onChange={(v) => set("playbook", v)} firmType={s.firm_type || null} compact />
            </div>
            <div className={box}>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60 flex items-center gap-2"><Sparkles className="h-3.5 w-3.5" /> Sales templates · from the {typeLabel} template, edit live with the firm</p>
              <div className="mb-3 flex flex-wrap gap-2">{TEMPLATE_KINDS.filter((t) => t.k !== "scripts" && t.k !== "objections").map((t) => <button key={t.k} onClick={() => setTplKind(t.k)} className={`rounded-lg border px-3 py-1.5 text-xs ${tplKind === t.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)] text-white" : "border-white/10 text-white/55"}`}>{t.l}</button>)}</div>
              <p className="mb-2 text-[11px] text-white/45">{TEMPLATE_KINDS.find((t) => t.k === tplKind)?.hint}</p>
              <ListEditor key={tplKind} long={tplKind === "scripts" || tplKind === "meeting_agendas"} items={s.templates[tplKind]} onChange={(v) => set("templates", { ...s.templates, [tplKind]: v })} />
            </div>
            <div className={box}>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/60">Their forms</p>
              <div className="mb-3 flex flex-wrap gap-2">{FORM_KINDS.map((k) => <button key={k.k} onClick={() => setFormKind(k.k)} className={`rounded-lg border px-3 py-1.5 text-xs ${formKind === k.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)] text-white" : "border-white/10 text-white/55"}`}>{k.l}</button>)}</div>
              <Input className={`mb-2 font-semibold ${inputCls}`} value={s.forms[formKind].title} onChange={(e) => set("forms", { ...s.forms, [formKind]: { ...s.forms[formKind], title: e.target.value } })} />
              <FormFieldsEditor key={formKind} compact fields={s.forms[formKind].fields} onChange={(fields) => set("forms", { ...s.forms, [formKind]: { ...s.forms[formKind], fields } })} />
            </div>
          </div>
        )}

        {stage === "phone" && (
          <div className={box}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Main business phone"><Input className={inputCls} value={s.business_phone} onChange={(e) => set("business_phone", e.target.value)} /></Field>
              <Field label="Texting number"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.text_number} onChange={(e) => set("text_number", e.target.value)}>{["", "New local number", "Move (port) their existing number", "No texting yet"].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{o || "Choose…"}</option>)}</select></Field>
              <Field label="Who registers business texting with carriers (A2P 10DLC)"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.a2p_owner} onChange={(e) => set("a2p_owner", e.target.value)}>{["", "NewLight registers on their behalf", "The firm registers"].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{o || "Choose…"}</option>)}</select></Field>
              <Field label="What texts are for"><Input className={inputCls} placeholder="Meeting confirmations and reminders" value={s.text_use} onChange={(e) => set("text_use", e.target.value)} /></Field>
              <Field label="Quiet hours"><Input className={inputCls} value={s.quiet_hours} onChange={(e) => set("quiet_hours", e.target.value)} /></Field>
              <Field label="Email sending domain"><Input className={inputCls} placeholder="e.g. mail.theirfirm.com" value={s.email_domain} onChange={(e) => set("email_domain", e.target.value)} /></Field>
              <Field label="Who adds the web address records (DNS)"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.dns_by} onChange={(e) => set("dns_by", e.target.value as any)}>
                <option value="" className="bg-[hsl(220,35%,12%)]">Choose…</option>
                <option value="newlight" className="bg-[hsl(220,35%,12%)]">NewLight adds them (they give us domain registrar access)</option>
                <option value="their_it" className="bg-[hsl(220,35%,12%)]">Email the exact records to their IT person</option>
              </select></Field>
              {s.dns_by === "their_it" && <>
                <Field label="Their IT person"><Input className={inputCls} placeholder="Name" value={s.dns_it_name} onChange={(e) => set("dns_it_name", e.target.value)} /></Field>
                <Field label="IT person's email"><Input className={inputCls} placeholder="it@theirfirm.com" value={s.dns_it_email} onChange={(e) => set("dns_it_email", e.target.value)} /></Field>
              </>}
              {s.dns_by === "newlight" && <p className="text-[11px] text-white/45 sm:col-span-2">Add "Domain registrar" in the Account access table so NewLight gets the login invite.</p>}
              <Field label="CRM they use today"><Input className={inputCls} disabled value={s.current_crm || "Set in Business & compliance → Their software"} /></Field>
              <Field label="Import plan"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.crm_import} onChange={(e) => set("crm_import", e.target.value)}>{["", "Export received", "Firm will export (we sent instructions)", "Start fresh"].map((o) => <option key={o} value={o} className="bg-[hsl(220,35%,12%)]">{o || "Choose…"}</option>)}</select></Field>
              <Field label="Where their contacts' consent came from" wide><Input className={inputCls} value={s.consent_source} onChange={(e) => set("consent_source", e.target.value)} /></Field>
              <Field label="Do-not-contact list" wide><Input className={inputCls} placeholder="File received / none" value={s.dnc_list} onChange={(e) => set("dnc_list", e.target.value)} /></Field>
              {/* Dec 29 2026 (Niko): the firm picks how the registry is handled; Activate applies it to Contact Rules. */}
              <Field label="National Do Not Call registry" wide><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.dnc_choice || ""} onChange={(e) => set("dnc_choice", e.target.value as DncChoice)}>
                <option value="" className="bg-[hsl(220,35%,12%)]">Choose…</option>
                {DNC_CHOICES.map((o) => <option key={o.k} value={o.k} className="bg-[hsl(220,35%,12%)]">{o.l}</option>)}
              </select></Field>
              {s.dnc_choice ? (() => { const c = DNC_CHOICES.find((o) => o.k === s.dnc_choice)!; return (
                <div className="sm:col-span-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-white/75">
                  <p><b className="text-white">In the app:</b> {c.does}</p>
                  <p className="mt-1"><b className="text-white">What it means for them:</b> {c.means}</p>
                </div>); })() : (
                <ul className="sm:col-span-2 space-y-1.5 rounded-lg border border-amber-400/30 bg-amber-400/[0.06] px-3 py-2 text-[12px] text-white/75">
                  {DNC_CHOICES.map((o) => <li key={o.k}><b className="text-white">{o.l}.</b> {o.does} {o.means}</li>)}
                </ul>)}
              {s.dnc_choice === "registered" && <>
                <Field label="Registry account number (SAN)"><Input className={inputCls} placeholder="From telemarketers.donotcall.gov" value={s.dnc_san || ""} onChange={(e) => set("dnc_san", e.target.value)} /></Field>
                <Field label="Lists last checked on"><Input type="date" className={inputCls} value={s.dnc_checked_on || ""} onChange={(e) => set("dnc_checked_on", e.target.value)} /></Field>
              </>}
            </div>
            {s.firm_type && s.firm_type !== "recruiter" && (
              <DialerSetupCard firmType={s.firm_type} by="activation" value={s.dialer || defaultDialer(s.firm_type, s.team.length)} onChange={(v) => set("dialer", v)} />
            )}
            <div className={box}>
              <p className="text-sm font-bold text-white">Two-step sign-in</p>
              <p className="mt-1 text-xs text-white/50">A 6-digit code sent by email or text at each sign-in. Most firms' compliance rules expect it for anyone who can see client information.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Who needs it"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.two_step_scope === "all" ? "all" : "owner"} onChange={(e) => set("two_step_scope", e.target.value as any)}>{SCOPES.map((o) => <option key={o.k} value={o.k} className="bg-[hsl(220,35%,12%)]">{o.l}</option>)}</select></Field>
                <Field label="How the code is sent"><select className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} value={s.two_step_method || "email"} onChange={(e) => set("two_step_method", e.target.value as any)}>{METHODS.map((o) => <option key={o.k} value={o.k} className="bg-[hsl(220,35%,12%)]">{o.l}</option>)}</select></Field>
              </div>
              {s.two_step_method === "sms" && <p className="mt-2 text-[11px] text-white/45">Everyone it applies to needs a mobile number on their team profile.</p>}
            </div>
          </div>
        )}

        {stage === "review" && (
          <div className="space-y-4">
            <div className={box}>
              <p className="text-sm font-bold text-white">{s.business_name}</p>
              <p className="text-xs text-white/50">{[typeLabel, PACKAGES.find((p) => p.k === s.package)?.l, s.is_demo && "Demo"].filter(Boolean).join(" · ")}</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-3 text-xs text-white/70">
                <p>Team: {s.team.length}</p><p>Compliance: {s.compliance_email || "—"}</p><p>Texting: {s.a2p_owner || "—"}</p>
              </div>
            </div>
            <div className={box}>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/60">Waiting on the firm ({waiting.length}) · goes on their setup checklist</p>
              {waiting.length === 0 ? <p className="text-sm text-emerald-300">Nothing outstanding.</p> : <ul className="space-y-1">{waiting.map((w) => <li key={w} className="text-sm text-white/75">• {w}</li>)}</ul>}
            </div>
            <Button disabled={busy} onClick={activate} className="w-full bg-emerald-600 hover:bg-emerald-700 h-11 text-base">{busy ? "Activating…" : "Activate their workspace"}</Button>
          </div>
        )}

        {stage !== "review" && (
          <div className="mt-6 flex justify-between">
            <Button variant="ghost" className="text-white/60" disabled={idx === 0 || busy} onClick={() => go(-1)}><ChevronLeft className="h-4 w-4 mr-1" /> Back</Button>
            <Button className="bg-[hsl(211,96%,55%)]" disabled={busy} onClick={() => go(1)}>{busy ? "Saving…" : "Next"} <ChevronRight className="h-4 w-4 ml-1" /></Button>
          </div>
        )}
      </div>
    </div></>
  );
}

async function seedDemo(id: string, s: Firm4State): Promise<string> {
  const { count } = await db.from("firm_households").select("id", { count: "exact", head: true }).eq("client_id", id);
  if (count) return "";
  const t = s.firm_type as NonNullable<Firm4State["firm_type"]> & string;
  const { households } = demoRows(id, t as any, s.templates.pipeline_stages);
  const { data: hh, error } = await db.from("firm_households").insert(households).select("id, name, status");
  if (error) throw error;
  const { members, holdings, monitor } = demoChildRows(id, t as any, hh);
  await db.from("firm_household_members").insert(members);
  if (holdings.length) await db.from("firm_holdings").insert(holdings);
  await db.from("firm_monitor_items").insert(monitor.filter((m) => m.household_id));
  const docs = t === "insurance" ? DEMO_INSURANCE_DOCS : t === "recruiter" ? DEMO_RECRUITER_DOCS : DEMO_DOCS;
  for (const [i, d] of docs.entries()) {
    const target = hh[i % 3];
    const path = `${id}/${target.id}/${Date.now()}-${i}.txt`;
    const up = await db.storage.from("firm-vault").upload(path, new Blob([d.body], { type: "text/plain" }));
    if (!up.error) await db.from("firm_vault_items").insert({ client_id: id, household_id: target.id, title: d.title, category: d.category, storage_path: path, mime_type: "text/plain", size_bytes: d.body.length });
  }
  const { data: booking } = await db.from("firm_forms").select("id").eq("client_id", id).eq("kind", "booking").maybeSingle();
  if (booking) {
    const pros = hh.filter((h: any) => h.status === "prospect").slice(0, 2);
    await db.from("firm_form_submissions").insert(pros.map((h: any) => ({ client_id: id, form_id: booking.id, household_id: h.id, contact_name: h.name.replace(/^The | Family$/g, ""), email: "sample@example.com",
      answers: t === "recruiter"
        ? { a: { q: "I am…", a: "A firm hiring advisors" }, b: { q: "Role you're hiring for, or the role you want", a: "Lead advisor with a book" } }
        : { a: { q: "What would you like help with?", a: ["Retirement planning"] }, b: { q: "Best days and times for you", a: "Weekday mornings" } } })));
  }
  return ` Sample data loaded: ${hh.length} ${t === "insurance" ? "policyholders" : t === "recruiter" ? "candidates and hiring firms" : "households"}.`;
}

// Dec 17 2026: per growth module, what the firm can do in its studio (vault, trackers, planner, video studio).
function ModuleAccessPicker({ step, value, onChange }: { step: "Step One" | "Step Two"; value: Record<string, ModuleAccessLevel>; onChange: (v: Record<string, ModuleAccessLevel>) => void }) {
  const mods = OUTREACH_MODULES.filter((m) => m.step === step);
  const L: Record<ModuleAccessLevel, string> = { view: "View only", approve: "View + approve", collaborate: "Collaborate" };
  return (
    <div>
      <p className="mb-1 text-xs font-bold uppercase tracking-wider text-white/60">What the firm can do · {step}</p>
      <p className="mb-3 text-[11px] text-white/45">View only: they see the work and results. Approve: they also approve or ask for changes. Collaborate: they also upload files, plan posts and edit trackers.</p>
      <div className="space-y-1.5">{mods.map((m) => (
        <div key={m.slug} className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 px-3 py-2">
          <m.icon className="h-3.5 w-3.5" style={{ color: `hsl(${m.hue},90%,70%)` }} /><span className="min-w-[120px] flex-1 text-sm text-white">{m.title}</span>
          {(["view", "approve", "collaborate"] as ModuleAccessLevel[]).map((l) => (
            <button key={l} type="button" onClick={() => onChange({ ...value, [m.slug]: l })}
              className={`rounded-md border px-2 py-1 text-[11px] ${(value[m.slug] || "approve") === l ? "border-white/50 bg-white/10 text-white" : "border-white/10 text-white/50"}`}>{L[l]}</button>
          ))}
        </div>))}</div>
    </div>
  );
}
