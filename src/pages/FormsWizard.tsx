// Forms wizard (Dec 17 2026): one place to fill a lead's forms, alone or several at once.
//   Salesmen (/employee/forms-wizard): Discovery Meeting (1) · Onboarding Prep (2) · Pay & Sign (3), for their own leads.
//   Admins (/admin/forms-wizard): the same for any lead, plus Activation Meeting (4) once the client has paid.
// Prospect details are entered once and shared by every form. A section is all-or-nothing: start it and you finish it.
// A form stays locked until the one before it is done or skipped, unless both are filled in this same session.
// Meetings are optional in Discovery Meeting (1) and Onboarding Prep (2). Any stage can be skipped with a written reason.
// Rules: src/lib/formProgress.ts. Server steps: bdr-book (1 with a meeting), nl_mark_form + prospect-demo (1 without),
// close-prep-submit (2), Pay & Sign link from the deal's envelope (3), the Activation Meeting page (4).
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronRight, Copy, ExternalLink, Loader2, Lock, Mail, Search, SkipForward, Undo2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { computeAvailableSlots, weeklyMapToRows } from "@/lib/availabilitySlots";
import { TEAM_SIZES, form1Modules } from "@/lib/form1Modules";
import PlanBuilder, { initialPlanState, termsOf, type PlanState } from "@/components/packages/PlanBuilder";
import { markWonNoCharge, undoWonNoCharge } from "@/lib/dealWon";
import { commissionEligibility, FIRM_TYPE_LABEL } from "@/lib/commissionEligibility";
import { firmTypeFromNiche } from "@/lib/firmActivation";
import { usePackageDefaults } from "@/components/packages/PlanPreview";
import {
  FORMS, canSelect, editableForms, formProgress, isPast, missingFields, nextForm, sectionState, toggleForm,
  type FieldDef, type FormMark, type FormNo, type FormStep,
} from "@/lib/formProgress";

const db = supabase as any;
const box = "rounded-2xl border border-white/10 bg-[hsla(218,42%,10%,.75)] p-5 backdrop-blur-xl";
const field = "w-full rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white placeholder:text-white/30 outline-none focus:border-white/30";
const STAGE_LABEL: Record<string, string> = { cold: "Cold", warm: "Warm", hot: "Hot", won: "Won", lost: "Lost" };

interface Lead {
  id: string; user_id: string | null; business_name: string | null; owner_name: string | null; email: string | null; phone: string | null;
  website: string | null; city: string | null; state: string | null; pipeline_stage: string | null; crm_deal_id: string | null;
  skipped_discovery: boolean | null; provisioned_client_id: string | null;
  has_sales_team?: boolean | null; sales_team_size?: string | null; customer_notes?: string | null;
}
interface Deal {
  id: string; close_prep_completed_at: string | null; paid_signed_at: string | null; pay_sign_status: string | null; fully_activated_at: string | null; service_agreement_envelope_id: string | null;
  package?: string | null; avg_client_value?: number | null; billing_cadence?: string | null; payment_plan?: boolean | null; initial_fee?: number | null;
  recurring_fee?: number | null; pricing_model?: string | null; commission_rate?: number | null; commission_rate_ongoing?: number | null; terms?: any;
}
const DEAL_COLS = "id, close_prep_completed_at, paid_signed_at, pay_sign_status, fully_activated_at, service_agreement_envelope_id, retainer_kpi, closing_notes, closer_name, package, avg_client_value, billing_cadence, payment_plan, initial_fee, recurring_fee, pricing_model, commission_rate, commission_rate_ongoing, terms";

/** Dec 29 2026: a sent Onboarding Prep (2) opened again starts from what was sent, custom prices kept. */
function planFromDeal(base: PlanState, d: Deal): PlanState {
  const t = d.terms || {};
  const pkg = (["growth", "command_center", "enterprise"].includes(String(d.package)) ? d.package : base.pkg) as PlanState["pkg"];
  return {
    ...base, pkg,
    avgClient: Number(d.avg_client_value) || base.avgClient,
    setup: Number(d.initial_fee) || base.setup, editSetup: d.initial_fee != null,
    monthly: Number(d.recurring_fee) || base.monthly, editMonthly: d.recurring_fee != null,
    cadence: (d.billing_cadence === "annual" ? "annual" : "monthly") as PlanState["cadence"],
    paymentPlan: !!d.payment_plan,
    ongoing: (pkg === "growth" && d.pricing_model === "commission" ? "commission" : "retainer") as PlanState["ongoing"],
    commissionRate: Number(d.commission_rate) || base.commissionRate,
    commissionRateOngoing: Number(d.commission_rate_ongoing) || base.commissionRateOngoing,
    payment: t.payment !== false, agreement: t.agreement !== false, recurring: t.recurring !== false,
    taxOn: Number(t.tax_rate) > 0, taxRate: Number(t.tax_rate) > 0 ? Number(t.tax_rate) : base.taxRate,
    setupWire: t.setup_wire === true,
  };
}

const PROSPECT: FieldDef[] = [
  { k: "owner_name", l: "Their name", required: true }, { k: "business_name", l: "Business", required: true },
  { k: "email", l: "Email", required: true, email: true }, { k: "phone", l: "Phone", required: true, phone: true },
  { k: "website", l: "Website" }, { k: "city", l: "City" }, { k: "state", l: "State" },
];

type StepKey = "prospect" | "f1" | "f2" | "f3" | "f4" | "review";

export default function FormsWizard() {
  const { leadId } = useParams();
  const navigate = useNavigate();
  const loc = useLocation();
  const admin = loc.pathname.startsWith("/admin");
  const base = admin ? "/admin/forms-wizard" : "/employee/forms-wizard";
  const { user } = useWorkspace();
  const maxForm: FormNo = admin ? 4 : 3;

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-1">
      <NewLightHero title="Forms" subtitle={admin ? "Discovery Meeting (1) through Activation Meeting (4) for any lead, one form or several at once." : "Discovery Meeting (1), Onboarding Prep (2) and Pay & Sign (3) for your leads, one form or several at once."} />
      {leadId ? <LeadWizard key={leadId} leadId={leadId} admin={admin} maxForm={maxForm} base={base} userId={user?.id || null} />
        : <LeadPicker admin={admin} base={base} maxForm={maxForm} onPick={(id) => navigate(`${base}/${id}`)} userId={user?.id || null} />}
    </div>
  );
}

// ── Picking a lead (or a new prospect) ────────────────────────────────────────────────────────────────────────
function LeadPicker({ admin, base, maxForm, onPick, userId }: { admin: boolean; base: string; maxForm: FormNo; onPick: (id: string) => void; userId: string | null }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => {
    if (!userId) return;
    const t = setTimeout(async () => {
      let query = db.from("nl_bdr_leads").select("id, business_name, owner_name, pipeline_stage, user_id, updated_at").is("released_at", null).is("client_id", null)
        .order("updated_at", { ascending: false }).limit(30);
      if (!admin) query = query.eq("user_id", userId);
      if (q.trim()) query = query.or(`business_name.ilike.%${q.trim().replace(/[%,()]/g, "")}%,owner_name.ilike.%${q.trim().replace(/[%,()]/g, "")}%`);
      else query = query.not("pipeline_stage", "is", null).neq("pipeline_stage", "cold");
      const { data } = await query;
      setRows(data || []);
    }, 250);
    return () => clearTimeout(t);
  }, [q, admin, userId]);
  return (
    <div className={box}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={admin ? "Search any lead by business or name" : "Search your leads by business or name"} className={`${field} pl-9`} /></div>
        <button onClick={() => navigate(`${base}/new`)} className="inline-flex items-center gap-1.5 rounded-lg bg-[hsl(211,96%,55%)] px-3 py-2 text-sm font-semibold text-white hover:bg-[hsl(211,96%,48%)]"><UserPlus className="h-4 w-4" />New prospect</button>
      </div>
      <p className="mt-3 text-[11px] text-white/45">{q.trim() ? "Matches" : "Leads in progress (Warm and beyond), newest first. Search to find a Cold lead."} · forms 1–{maxForm}</p>
      <div className="mt-2 divide-y divide-white/[0.06]">
        {rows === null ? <p className="py-3 text-sm text-white/45">Loading…</p> : rows.length === 0 ? <p className="py-3 text-sm text-white/45">No leads found.</p> : rows.map((r) => (
          <button key={r.id} onClick={() => onPick(r.id)} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-white/[0.03]">
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-white">{r.business_name || "Unnamed"}</span><span className="text-[11px] text-white/45">{r.owner_name || "—"}</span></span>
            <span className="rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-white/60">{STAGE_LABEL[String(r.pipeline_stage || "cold").toLowerCase()] || r.pipeline_stage}</span>
            <ChevronRight className="h-4 w-4 text-white/30" />
          </button>
        ))}
      </div>
    </div>
  );
}

// ── The wizard for one lead ───────────────────────────────────────────────────────────────────────────────────
function LeadWizard({ leadId, admin, maxForm, base, userId }: { leadId: string; admin: boolean; maxForm: FormNo; base: string; userId: string | null }) {
  const navigate = useNavigate();
  const isNew = leadId === "new";
  const { defs, loaded: defsLoaded } = usePackageDefaults();
  const [lead, setLead] = useState<Lead | null>(null);
  // Dec 18 2026: commission only for RIAs / hybrids (firm type only).
  const [firmType, setFirmType] = useState("");
  useEffect(() => { setFirmType(firmTypeFromNiche((lead as any)?.niche) || ""); }, [lead]);
  const [deal, setDeal] = useState<Deal | null>(null);
  const [marks, setMarks] = useState<FormMark[]>([]);
  const [discoveryAt, setDiscoveryAt] = useState<string | null>(null);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [selected, setSelected] = useState<FormNo[]>([]);
  const [step, setStep] = useState<StepKey | null>(null);
  const [p, setP] = useState<Record<string, string>>({});
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [salesmen, setSalesmen] = useState<{ user_id: string; name: string }[]>([]);
  // Discovery Meeting (1)
  const [f1Meet, setF1Meet] = useState(true);
  const [f1Slot, setF1Slot] = useState("");
  const [f1Notes, setF1Notes] = useState("");
  // Onboarding Prep (2)
  const [team, setTeam] = useState<"" | "yes" | "no">("");
  const [teamSize, setTeamSize] = useState("");
  const [compliance, setCompliance] = useState<"" | "yes" | "no">("");
  const [plan, setPlan] = useState<PlanState | null>(null);
  const [kpi, setKpi] = useState("");
  const [closingNotes, setClosingNotes] = useState("");
  const [closerName, setCloserName] = useState("");
  const [f2Meet, setF2Meet] = useState(false);
  const [f2Slot, setF2Slot] = useState("");
  // calendar of the lead's salesman
  const [cal, setCal] = useState<{ slug: string | null; availability: any; timezone: string } | null>(null);
  const [busy, setBusy] = useState<{ start: Date; end: Date }[]>([]);
  // skipping
  const [skipFor, setSkipFor] = useState<FormNo | null>(null);
  const [skipReason, setSkipReason] = useState("");
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState<string[] | null>(null);

  const load = useCallback(async () => {
    if (isNew) { setLead(null); setOwnerId(admin ? null : userId); return; }
    setLoading(true);
    const { data: l } = await db.from("nl_bdr_leads").select("id, user_id, business_name, owner_name, email, phone, website, city, state, niche, pipeline_stage, crm_deal_id, skipped_discovery, provisioned_client_id, has_sales_team, sales_team_size, customer_notes").eq("id", leadId).maybeSingle();
    if (!l) { setLoading(false); setLead(null); return; }
    setLead(l); setOwnerId(l.user_id);
    setP({ owner_name: l.owner_name || "", business_name: l.business_name || "", email: l.email || "", phone: l.phone || "", website: l.website || "", city: l.city || "", state: l.state || "" });
    const [{ data: ev }, { data: mk }, { data: d }] = await Promise.all([
      db.from("bdr_calendar_events").select("starts_at, attendance").eq("lead_id", l.id).eq("meeting_kind", "discovery").order("starts_at", { ascending: true }).limit(20),
      db.from("nl_lead_form_marks").select("form, status, reason, created_at").eq("lead_id", l.id),
      l.crm_deal_id ? db.from("crm_deals").select(DEAL_COLS).eq("id", l.crm_deal_id).maybeSingle() : { data: null },
    ]);
    setDiscoveryAt(((ev || []) as any[]).find((e) => !["cancelled", "canceled", "rescheduled"].includes(e.attendance || ""))?.starts_at || null);
    setMarks((mk || []) as FormMark[]);
    setDeal(d || null);
    if (d) { setKpi(d.retainer_kpi || ""); setClosingNotes(d.closing_notes || ""); if (d.closer_name) setCloserName(d.closer_name); }
    if (d?.service_agreement_envelope_id) {
      const { data: env } = await db.from("document_envelopes").select("share_token").eq("id", d.service_agreement_envelope_id).maybeSingle();
      setShareToken(env?.share_token || null);
    } else setShareToken(null);
    setLoading(false);
  }, [isNew, leadId, admin, userId]);
  useEffect(() => { load(); }, [load]);

  // Salesmen to give a new prospect to (admins only).
  useEffect(() => {
    if (!admin) return;
    (async () => {
      const { data: cals } = await db.from("bdr_calendars").select("user_id").eq("calendar_type", "sales").eq("is_template", false).not("booking_slug", "is", null);
      const ids = [...new Set(((cals || []) as any[]).map((c) => c.user_id).filter(Boolean))];
      const { data: prof } = ids.length ? await db.from("employee_profiles").select("user_id, full_name").in("user_id", ids) : { data: [] };
      setSalesmen(ids.map((id) => ({ user_id: id as string, name: ((prof || []) as any[]).find((x) => x.user_id === id)?.full_name || "Salesman" })));
    })();
  }, [admin]);

  // The lead's salesman's calendar: open times for the meetings.
  useEffect(() => {
    if (!ownerId) { setCal(null); return; }
    (async () => {
      const { data: c } = await db.from("bdr_calendars").select("booking_slug, availability, timezone, created_at").eq("user_id", ownerId).eq("is_template", false).order("created_at", { ascending: true }).limit(1).maybeSingle();
      setCal(c ? { slug: c.booking_slug, availability: c.availability, timezone: c.timezone || "America/Los_Angeles" } : null);
      const horizon = new Date(Date.now() + 15 * 86400000).toISOString();
      const { data: ev } = await db.from("bdr_calendar_events").select("starts_at, ends_at, attendance, source").eq("user_id", ownerId).gte("ends_at", new Date().toISOString()).lte("starts_at", horizon).or("source.is.null,source.neq.dialer").limit(1000);
      setBusy(((ev || []) as any[]).filter((e) => !["rescheduled", "cancelled", "canceled"].includes(e.attendance || "")).map((e) => ({ start: new Date(e.starts_at), end: new Date(e.ends_at || e.starts_at) })));
    })();
  }, [ownerId]);
  const slots = useMemo(() => (cal?.availability ? computeAvailableSlots(weeklyMapToRows(cal.availability), {
    durationMinutes: 60, slotIntervalMinutes: 30, minNoticeMinutes: 60, daysAhead: 14, timeZone: cal.timezone, skipUsHolidays: true, booked: busy,
  }).map((d) => ({ v: d.toISOString(), l: d.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) })) : []), [cal, busy]);

  useEffect(() => { if (defsLoaded && !plan) setPlan(initialPlanState(defs, 0)); }, [defsLoaded, defs, plan]);

  const progress: FormStep[] = useMemo(() => formProgress({
    discoveryAt, skippedDiscovery: lead?.skipped_discovery, prepAt: deal?.close_prep_completed_at,
    // Dec 29 2026: signed with payment off (Won · no charge) also finishes Pay & Sign (3), so Activation (4) opens.
    paidSignedAt: deal?.paid_signed_at || (["paid_signed", "no_charge"].includes(String(deal?.pay_sign_status || "")) ? deal?.close_prep_completed_at || "done" : null),
    activatedAt: deal?.fully_activated_at, marks,
  }).slice(0, maxForm), [discoveryAt, lead, deal, marks, maxForm]);
  // Dec 29 2026 (Niko): a sent Onboarding Prep (2) can be opened again and re-sent until the client pays or signs.
  const editable = useMemo(() => (isNew ? [] : editableForms(progress, deal?.pay_sign_status)), [isNew, progress, deal]);
  const editing2 = selected.includes(2) && editable.includes(2);
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (!editing2 || prefilled || !deal || !plan) return;
    setPlan(planFromDeal(plan, deal));
    if (lead?.has_sales_team != null) setTeam(lead.has_sales_team ? "yes" : "no");
    if (lead?.sales_team_size) setTeamSize(lead.sales_team_size);
    const notes = String(lead?.customer_notes || "");
    const yes = notes.lastIndexOf("Compliance restrictions: yes"), no = notes.lastIndexOf("Compliance restrictions: no");
    if (yes >= 0 || no >= 0) setCompliance(yes > no ? "yes" : "no");
    setPrefilled(true);
  }, [editing2, prefilled, deal, plan, lead]);
  useEffect(() => { if (!editing2) setPrefilled(false); }, [editing2]);

  // the wizard's pages for this session
  const pages: StepKey[] = useMemo(() => {
    const out: StepKey[] = ["prospect"];
    for (const n of selected) out.push(`f${n}` as StepKey);
    out.push("review");
    return out;
  }, [selected]);
  const at = step ? pages.indexOf(step) : -1;

  // ── per-section checks: all or nothing ──
  const prospectState = sectionState(PROSPECT, p);
  const needsOwner = isNew && admin && !ownerId;
  const check = (k: StepKey): string[] => {
    if (k === "prospect") return [...(prospectState !== "complete" ? missingFields(PROSPECT, p) : []), ...(needsOwner ? ["Salesman"] : [])];
    if (k === "f1") return f1Meet && !f1Slot ? ["Meeting time (or turn the meeting off)"] : [];
    if (k === "f2") {
      const m: string[] = [];
      if (!team) m.push("Sales team"); if (!compliance) m.push("Compliance restrictions");
      if (!plan || plan.setup <= 0 || plan.avgClient <= 0) m.push("Package, setup fee and average client value");
      const isComm = !!plan && plan.pkg === "growth" && plan.cadence === "monthly" && plan.ongoing === "commission";
      if (plan && (isComm ? plan.commissionRate <= 0 : plan.monthly <= 0)) m.push(isComm ? "Commission rate" : "Monthly fee");
      if (f2Meet && !f2Slot) m.push("Closing meeting time (or turn the meeting off)");
      return m;
    }
    return [];
  };
  const next = () => {
    if (!step) return;
    const miss = check(step);
    if (miss.length) { toast.error(`Finish this section first: ${miss.join(", ")}`); return; }
    setStep(pages[at + 1]);
  };

  const skip = async () => {
    if (!lead || !skipFor) return;
    if (skipReason.trim().length < 5) { toast.error("Write why this stage is skipped (a few words)"); return; }
    const { error } = await db.rpc("nl_mark_form", { p_lead: lead.id, p_form: skipFor, p_status: "skipped", p_reason: skipReason.trim() });
    if (error) { toast.error(error.message); return; }
    // Dec 18 2026 (Niko): skipping Pay & Sign (3) = Won with no charge — counts as a win, $0 revenue, no commission.
    if (skipFor === 3) {
      const w = await markWonNoCharge({ leadId: lead.id, dealId: lead.crm_deal_id });
      if (!w.ok) { toast.error(`Skipped, but couldn't mark Won: ${w.error}`); }
      else { toast.success("Pay & Sign skipped — Won · no charge"); setSkipFor(null); setSkipReason(""); setSelected([]); load(); return; }
    }
    toast.success(`${FORMS[skipFor - 1].name} skipped`);
    setSkipFor(null); setSkipReason(""); setSelected([]); load();
  };
  const unskip = async (n: FormNo) => {
    if (!lead) return;
    const { error } = await db.rpc("nl_unmark_form", { p_lead: lead.id, p_form: n });
    if (error) { toast.error(error.message); return; }
    // Undoing a Pay & Sign (3) skip also undoes the no-charge win (never touches a paid deal).
    if (n === 3) {
      const r = await undoWonNoCharge({ leadId: lead.id, dealId: lead.crm_deal_id });
      if (!r.ok) toast.error(r.error || "Couldn't undo the win");
    }
    toast.success("Skip undone"); load();
  };

  // Body for close-prep-submit (Onboarding Prep (2)); also used by the Pay & Sign (3) "Take payment" switch.
  const prepBody = (id: string, pl: PlanState, fields: { owner_name: string; email: string; phone: string }, meetingAt: string | null) => {
    const isComm = pl.pkg === "growth" && pl.cadence === "monthly" && pl.ongoing === "commission";
    return {
      lead_id: id, package: pl.pkg, avg_client_value: pl.avgClient, billing_cadence: pl.cadence, payment_plan: pl.cadence === "annual" && pl.paymentPlan,
      initial_fee: pl.setup, pricing_model: isComm ? "commission" : "retainer", recurring_fee: isComm ? null : pl.monthly,
      commission_rate: isComm ? pl.commissionRate : null, commission_rate_ongoing: isComm ? pl.commissionRateOngoing : null,
      retainer_kpi: kpi || null, closing_notes: closingNotes || null, closer_name: closerName.trim() || null,
      meeting_starts_at: meetingAt, duration_minutes: 60, away: false, attendees: [],
      client_details: { full_name: fields.owner_name, email: fields.email, phone: fields.phone, has_sales_team: team === "yes", sales_team_size: team === "yes" ? teamSize || null : null, compliance_restrictions: compliance, modules_of_interest: form1Modules(team, compliance) },
      terms: termsOf(pl),
    };
  };

  // Dec 29 2026 (Niko): "Take payment" on Pay & Sign (3), admins only. Off = sign only, setup $0, nothing charged
  // (Won · no charge once they sign). Re-sends Onboarding Prep (2) with the same details; a new link replaces the old.
  const [payBusy, setPayBusy] = useState(false);
  const takePayment = (deal?.terms as any)?.payment !== false;
  const setTakePayment = async (on: boolean) => {
    if (!lead || !plan || !deal) return;
    if (!editable.includes(2)) { toast.error("They've already paid or signed, so payment can't be changed here."); return; }
    const prevSetup = Number((deal.terms as any)?.setup_before_no_pay ?? 0);
    const next: PlanState = on
      ? { ...plan, payment: true, setup: prevSetup > 0 ? prevSetup : plan.setup > 0 ? plan.setup : initialPlanState(defs, plan.avgClient).setup, editSetup: true }
      : { ...plan, payment: false, setup: 0, editSetup: true };
    setPayBusy(true);
    try {
      const body: any = prepBody(lead.id, next, { owner_name: lead.owner_name || "", email: lead.email || "", phone: lead.phone || "" }, null);
      if (!on) body.terms = { ...body.terms, setup_before_no_pay: plan.setup };
      const { data, error } = await supabase.functions.invoke("close-prep-submit", { body });
      const err = (error as any)?.message || (data as any)?.error; if (err) throw new Error(err);
      if ((data as any)?.envelope_share_token) setShareToken((data as any).envelope_share_token);
      setPlan(next);
      toast.success(on ? "Payment on · a new Pay & Sign link replaces the old one" : "Payment off · setup $0, sign only · a new link replaces the old one");
      await load();
    } catch (e: any) { toast.error(e?.message || "Couldn't change payment"); }
    finally { setPayBusy(false); }
  };

  // ── submit, in order ──
  const submit = async () => {
    setWorking(true);
    const log: string[] = [];
    try {
      let id = lead?.id || null;
      const owner = ownerId || userId;
      const fields = { owner_name: p.owner_name.trim(), business_name: p.business_name.trim(), email: p.email.trim().toLowerCase(), phone: p.phone.trim(), website: p.website?.trim() || null, city: p.city?.trim() || null, state: p.state?.trim() || null };

      // Discovery Meeting (1) with a meeting: the booking step creates or finds the lead and books it.
      if (selected.includes(1) && f1Meet) {
        if (!cal?.slug) throw new Error("The salesman has no booking calendar yet: set one up, or turn the meeting off.");
        const { data, error } = await supabase.functions.invoke("bdr-book", { body: {
          booking_slug: cal.slug, meeting_kind: "discovery", customer_name: fields.owner_name, business_name: fields.business_name,
          phone: fields.phone, email: fields.email, website: fields.website, starts_at: f1Slot, duration_minutes: 60, notes: f1Notes || null, sms_consent: false,
        } });
        const err = (error as any)?.message || (data as any)?.error; if (err) throw new Error(`Discovery Meeting (1): ${err}`);
        id = (data as any)?.lead_id || id;
        log.push(`Discovery Meeting (1) booked for ${new Date(f1Slot).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`);
      }
      // A new prospect without a booked meeting: add the lead.
      if (!id) {
        const { data, error } = await db.from("nl_bdr_leads").insert({ ...fields, user_id: owner, lead_source: "forms_wizard", status: "new_lead", pipeline_stage: "cold" }).select("id").single();
        if (error) throw new Error(/duplicate|unique/i.test(error.message) ? "A lead with this phone already exists. Search for it instead." : error.message);
        id = data.id; log.push("Prospect added");
      } else {
        // Dec 28 2026 (scan): also after a new prospect's booking — the booking only saves name, business, phone,
        // email and website, so city and state typed here were lost.
        const { error } = await db.from("nl_bdr_leads").update(fields).eq("id", id);
        if (error) console.warn("lead update:", error.message);
      }
      // Discovery Meeting (1) without a meeting: marked done, and the demo account is built as a booking would.
      if (selected.includes(1) && !f1Meet) {
        const { error } = await db.rpc("nl_mark_form", { p_lead: id, p_form: 1, p_status: "done", p_reason: f1Notes.trim() ? `No meeting · ${f1Notes.trim().slice(0, 200)}` : "No meeting booked", p_details: { notes: f1Notes || null } });
        if (error) throw new Error(`Discovery Meeting (1): ${error.message}`);
        await supabase.functions.invoke("prospect-demo", { body: { lead_id: id } }).catch(() => null);
        log.push("Discovery Meeting (1) done (no meeting booked) · demo account built");
      }
      // Onboarding Prep (2)
      if (selected.includes(2) && plan) {
        const { data, error } = await supabase.functions.invoke("close-prep-submit", { body: prepBody(id!, plan, fields, f2Meet ? f2Slot : null) });
        const err = (error as any)?.message || (data as any)?.error; if (err) throw new Error(`Onboarding Prep (2): ${err}`);
        if ((data as any)?.envelope_share_token) setShareToken((data as any).envelope_share_token);
        log.push(editing2 ? "Onboarding Prep (2) updated · a new Pay & Sign link replaces the old one" : f2Meet ? "Onboarding Prep (2) sent · closing meeting booked" : "Onboarding Prep (2) sent (no closing meeting)");
        // Dec 18 2026: Payment and Agreement both off → Pay & Sign is skipped and they're Won · no charge.
        const t = termsOf(plan);
        if (!t.payment && !t.agreement) {
          await db.rpc("nl_mark_form", { p_lead: id, p_form: 3, p_status: "skipped", p_reason: "No charge (Payment and Agreement off)" });
          const w = await markWonNoCharge({ leadId: id, dealId: (data as any)?.deal_id || null });
          log.push(w.ok ? "Pay & Sign skipped · Won · no charge" : `Couldn't mark Won: ${w.error}`);
        }
      }
      setDone(log);
      setStep(null); setSelected([]);
      if (isNew && id) navigate(`${base}/${id}`, { replace: true }); else await load();
    } catch (e: any) {
      toast.error(e?.message || "Something went wrong");
      if (log.length) { setDone(log); await load(); }
    } finally { setWorking(false); }
  };

  if (loading) return <div className={box}><Loader2 className="h-5 w-5 animate-spin text-white/50" /></div>;
  if (!isNew && !lead) return <div className={box}><p className="text-sm text-white/60">Lead not found, or it isn't yours.</p><button onClick={() => navigate(base)} className="mt-3 inline-flex items-center gap-1 text-sm text-sky-300"><ArrowLeft className="h-4 w-4" />All leads</button></div>;

  const payUrl = shareToken ? `${window.location.origin}/pay-sign/${shareToken}` : null;
  const curStage = String(lead?.pipeline_stage || "cold").toLowerCase();

  return (
    <div className="space-y-4">
      {/* header + progress */}
      <div className={box}>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => (step && at > 0 ? setStep(pages[at - 1]) : step ? setStep(null) : navigate(base))} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/5"><ArrowLeft className="h-3.5 w-3.5" />Back</button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold text-white">{isNew ? "New prospect" : lead?.business_name || "Lead"}</p>
            {!isNew && <p className="text-xs text-white/50">{lead?.owner_name || "—"} · {STAGE_LABEL[curStage] || curStage}</p>}
          </div>
        </div>
        <div className="mt-4 grid gap-2" style={{ gridTemplateColumns: `repeat(${maxForm}, minmax(0, 1fr))` }}>
          {progress.map((s) => (
            <div key={s.n} className={`rounded-xl border p-3 ${s.state === "done" ? "border-emerald-400/35 bg-emerald-400/[0.07]" : s.state === "skipped" ? "border-amber-400/35 bg-amber-400/[0.06]" : s.state === "open" ? "border-sky-400/35 bg-sky-400/[0.05]" : "border-white/10 bg-white/[0.02]"}`}>
              <p className="flex items-center gap-1.5 text-[12px] font-bold text-white">
                {s.state === "done" ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> : s.state === "skipped" ? <SkipForward className="h-3.5 w-3.5 text-amber-300" /> : s.state === "locked" ? <Lock className="h-3.5 w-3.5 text-white/35" /> : <span className="grid h-3.5 w-3.5 place-items-center rounded-full border border-sky-300 text-[8px] text-sky-200">{s.n}</span>}
                {s.name}
              </p>
              <p className="mt-0.5 text-[11px] text-white/55">{s.how}{s.at ? ` · ${new Date(s.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : ""}</p>
              {s.reason && s.state === "skipped" && <p className="mt-0.5 text-[11px] italic text-amber-100/80">"{s.reason}"</p>}
              {!isNew && !step && (s.state === "open" || s.state === "locked") && s.n < 4 && (
                <button onClick={() => { setSkipFor(s.n); setSkipReason(""); }} className="mt-1.5 text-[11px] text-white/45 underline hover:text-white">Skip this stage</button>
              )}
              {!isNew && !step && s.state === "skipped" && marks.some((m) => m.form === s.n && m.status === "skipped") && (
                <button onClick={() => unskip(s.n)} className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-white/45 underline hover:text-white"><Undo2 className="h-3 w-3" />Undo skip</button>
              )}
            </div>
          ))}
        </div>
        {skipFor && (
          <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] p-3">
            <p className="text-sm font-semibold text-white">Skip {FORMS[skipFor - 1].name}?</p>
            <p className="text-[11px] text-white/55">{skipFor === 3
              ? "Marks them Won with no charge: counts as a win, $0 revenue, no commission, and no payment reminders. If they pay later, send Pay & Sign and it counts from then."
              : `Moves the lead to ${FORMS[skipFor - 1].stage} without this form.`} The reason is kept on the lead's history.</p>
            {skipFor === 3 && <button type="button" onClick={() => setSkipReason("No charge")} className="mt-2 rounded-md border border-emerald-400/40 bg-emerald-400/10 px-2 py-1 text-[11px] font-semibold text-emerald-100">No charge</button>}
            <textarea rows={2} value={skipReason} onChange={(e) => setSkipReason(e.target.value)} placeholder="Why? e.g. They signed on the first call" className={`${field} mt-2`} />
            <div className="mt-2 flex gap-2"><button onClick={skip} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white">Skip it</button><button onClick={() => setSkipFor(null)} className="text-xs text-white/55">Cancel</button></div>
          </div>
        )}
      </div>

      {done && (
        <div className={`${box} border-emerald-400/30`}>
          <p className="flex items-center gap-1.5 text-sm font-bold text-white"><Check className="h-4 w-4 text-emerald-300" />Saved</p>
          <ul className="mt-1 space-y-0.5">{done.map((d) => <li key={d} className="text-[13px] text-white/70">• {d}</li>)}</ul>
        </div>
      )}

      {/* Pay & Sign (3): with the client, on the call */}
      {!step && payUrl && progress[2] && !isPast(progress[2]) && (
        <div className={box}>
          <p className="text-sm font-bold text-white">Pay & Sign (3)</p>
          <p className="mt-0.5 text-xs text-white/55">Do it with the client: open it on your screen share, or send it, and they pay and sign. This step turns done by itself once they have.</p>
          {admin && editable.includes(2) && (
            <button type="button" disabled={payBusy} onClick={() => setTakePayment(!takePayment)}
              className={`mt-3 flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left disabled:opacity-50 ${takePayment ? "border-sky-400/40 bg-sky-400/[0.07]" : "border-amber-400/40 bg-amber-400/[0.07]"}`}>
              <span><span className="block text-[12.5px] font-semibold text-white">Take payment</span>
                <span className="block text-[10.5px] text-white/50">{takePayment ? "On: they pay the setup by card (saved for the monthly) and sign" : "Off: setup $0, nothing charged — they only sign. Turn on to bill them."}</span></span>
              {payBusy ? <Loader2 className="h-4 w-4 animate-spin text-white/60" /> : <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${takePayment ? "bg-sky-500" : "bg-white/15"}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${takePayment ? "left-[18px]" : "left-0.5"}`} /></span>}
            </button>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={payUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"><ExternalLink className="h-3.5 w-3.5" />Open Pay & Sign with the client</a>
            <button onClick={async () => { await navigator.clipboard.writeText(payUrl); toast.success("Link copied"); }} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/80 hover:bg-white/5"><Copy className="h-3.5 w-3.5" />Copy link</button>
            <button onClick={async () => { const { data, error } = await supabase.functions.invoke("pay-sign-context", { body: { action: "send_pay_sign_email", share_token: shareToken } }); const err = (error as any)?.message || (data as any)?.error; if (err) toast.error(err); else toast.success("Pay & Sign link emailed to the client"); }} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/80 hover:bg-white/5"><Mail className="h-3.5 w-3.5" />Email it to them</button>
            <button onClick={load} className="text-xs text-white/50 underline">Check if they've paid</button>
          </div>
        </div>
      )}

      {/* Activation Meeting (4): admins */}
      {!step && admin && progress[3] && progress[3].state === "open" && lead?.provisioned_client_id && (
        <div className={box}>
          <p className="text-sm font-bold text-white">Activation Meeting (4)</p>
          <p className="mt-0.5 text-xs text-white/55">They've paid and signed. Run the Activation Meeting to make their account live.</p>
          <button onClick={() => navigate(`/admin/firm-activation/${lead.provisioned_client_id}`)} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700">Open Activation Meeting (4)<ArrowRight className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {/* choose what to fill */}
      {!step && (
        <div className={box}>
          <p className="text-sm font-bold text-white">Fill now</p>
          <p className="mt-0.5 text-xs text-white/55">Tick one form, or several to fill them together. A form opens once the one before it is done or skipped, or ticked here too.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {progress.filter((s) => s.n <= 2).map((s) => {
              const sel = selected.includes(s.n);
              const ok = isNew ? (s.n === 1 || selected.includes((s.n - 1) as FormNo)) : canSelect(s.n, progress, selected, editable);
              const canEdit = editable.includes(s.n);
              const past = !isNew && isPast(s) && !canEdit;
              return (
                <button key={s.n} disabled={past || (!ok && !sel)} onClick={() => setSelected(isNew ? (sel ? selected.filter((x) => x < s.n) : ok ? [...selected, s.n].sort() as FormNo[] : selected) : toggleForm(s.n, progress, selected, editable))}
                  className={`flex items-center gap-2 rounded-xl border p-3 text-left text-sm ${sel ? "border-sky-400/60 bg-sky-400/10 text-white" : past ? "border-white/5 text-white/30" : ok ? "border-white/15 text-white/80 hover:bg-white/5" : "border-white/5 text-white/30"}`}>
                  <span className={`grid h-5 w-5 place-items-center rounded border ${sel ? "border-sky-300 bg-sky-400 text-[hsl(218,40%,10%)]" : "border-white/25"}`}>{sel && <Check className="h-3.5 w-3.5" />}</span>
                  <span className="flex-1">{s.name}<span className="block text-[11px] text-white/40">{canEdit ? "Done · tick to change and re-send" : past ? (s.state === "done" ? "Done" : "Skipped") : ok ? "Ready" : "Locked"}</span></span>
                </button>
              );
            })}
            <div className="rounded-xl border border-white/5 p-3 text-[12px] text-white/45">Pay & Sign (3) is done with the client from the link once Onboarding Prep (2) is sent{admin ? "; Activation Meeting (4) opens after they pay" : ""}.</div>
          </div>
          <div className="mt-4 flex justify-end">
            <button disabled={!selected.length && !isNew} onClick={() => setStep("prospect")} className="inline-flex items-center gap-1.5 rounded-lg bg-[hsl(211,96%,55%)] px-4 py-2 text-sm font-semibold text-white hover:bg-[hsl(211,96%,48%)] disabled:opacity-40">
              {selected.length ? `Start ${selected.length > 1 ? `${selected.length} forms` : FORMS[selected[0] - 1].short}` : isNew ? "Add the prospect" : "Tick a form"}<ArrowRight className="h-4 w-4" />
            </button>
          </div>
          {!isNew && nextForm(progress) === null && <p className="mt-2 text-xs text-emerald-200">All forms are done for this lead.</p>}
        </div>
      )}

      {/* wizard pages */}
      {step && (
        <div className={box}>
          <div className="mb-4 flex flex-wrap items-center gap-1.5 text-[11px]">
            {pages.map((k, i) => (
              <span key={k} className={`rounded-full px-2.5 py-1 ${i === at ? "bg-sky-400/20 text-white" : i < at ? "text-emerald-200" : "text-white/35"}`}>{i < at ? "✓ " : ""}{k === "prospect" ? "Prospect" : k === "review" ? "Review" : FORMS[Number(k.slice(1)) - 1].short}</span>
            ))}
          </div>

          {step === "prospect" && (
            <div className="space-y-3">
              <p className="text-sm font-bold text-white">Prospect <span className="font-normal text-white/45">· shared by every form, entered once</span></p>
              <div className="grid gap-3 sm:grid-cols-2">
                {PROSPECT.map((f) => (
                  <label key={f.k} className="block"><span className="mb-1 block text-[11px] text-white/55">{f.l}{f.required ? " *" : ""}</span>
                    <input className={field} value={p[f.k] || ""} onChange={(e) => setP({ ...p, [f.k]: e.target.value })} type={f.email ? "email" : "text"} /></label>
                ))}
              </div>
              {isNew && admin && (
                <label className="block"><span className="mb-1 block text-[11px] text-white/55">Salesman *</span>
                  <select className={field} value={ownerId || ""} onChange={(e) => setOwnerId(e.target.value || null)}>
                    <option value="" className="bg-[hsl(218,40%,12%)]">— Choose —</option>
                    {salesmen.map((s) => <option key={s.user_id} value={s.user_id} className="bg-[hsl(218,40%,12%)]">{s.name}</option>)}
                  </select></label>
              )}
              {prospectState === "partial" && <p className="text-[11px] text-amber-200">Still needed: {missingFields(PROSPECT, p).join(", ")}</p>}
            </div>
          )}

          {step === "f1" && (
            <div className="space-y-3">
              <p className="text-sm font-bold text-white">Discovery Meeting (1)</p>
              <label className="flex items-center gap-2 text-sm text-white/80"><input type="checkbox" checked={f1Meet} onChange={(e) => setF1Meet(e.target.checked)} />Book the discovery meeting on the calendar</label>
              {f1Meet ? (slots.length ? (
                <select className={field} value={f1Slot} onChange={(e) => setF1Slot(e.target.value)}>
                  <option value="" className="bg-[hsl(218,40%,12%)]">— Pick a time —</option>
                  {slots.map((s) => <option key={s.v} value={s.v} className="bg-[hsl(218,40%,12%)]">{s.l}</option>)}
                </select>
              ) : <p className="text-xs text-amber-200">No open times on {admin ? "the salesman's" : "your"} calendar in the next 14 days. Turn the meeting off, or add hours on the calendar.</p>)
                : <p className="text-xs text-white/50">No meeting: Discovery Meeting (1) is marked done and their demo account is built. You're talking now, or you'll book it later.</p>}
              <label className="block"><span className="mb-1 block text-[11px] text-white/55">Notes from the conversation</span>
                <textarea rows={3} className={field} value={f1Notes} onChange={(e) => setF1Notes(e.target.value)} placeholder="What they want help with, who decides, timing" /></label>
            </div>
          )}

          {step === "f2" && (
            <div className="space-y-4">
              <p className="text-sm font-bold text-white">Onboarding Prep (2){editing2 && <span className="font-normal text-white/45"> · changing what was sent</span>}</p>
              {editing2 && <p className="rounded-lg border border-amber-400/30 bg-amber-400/[0.06] px-3 py-2 text-[12px] text-amber-100">This starts from what was sent. Saving updates the deal and makes a new agreement and Pay & Sign link; the old link stops working, so send them the new one.</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                <div><span className="mb-1 block text-[11px] text-white/55">Do they have a sales team? *</span>
                  <div className="flex gap-2">{(["yes", "no"] as const).map((v) => <button key={v} onClick={() => setTeam(v)} className={`flex-1 rounded-lg border px-3 py-2 text-sm ${team === v ? "border-sky-400 bg-sky-400/15 text-white" : "border-white/10 text-white/60"}`}>{v === "yes" ? "Yes" : "No"}</button>)}</div>
                  {team === "yes" && <select className={`${field} mt-2`} value={teamSize} onChange={(e) => setTeamSize(e.target.value)}><option value="" className="bg-[hsl(218,40%,12%)]">Team size</option>{TEAM_SIZES.map((t) => <option key={t} value={t} className="bg-[hsl(218,40%,12%)]">{t}</option>)}</select>}
                </div>
                <div><span className="mb-1 block text-[11px] text-white/55">Do they have compliance restrictions? *</span>
                  <div className="flex gap-2">{(["yes", "no"] as const).map((v) => <button key={v} onClick={() => setCompliance(v)} className={`flex-1 rounded-lg border px-3 py-2 text-sm ${compliance === v ? "border-sky-400 bg-sky-400/15 text-white" : "border-white/10 text-white/60"}`}>{v === "yes" ? "Yes" : "No"}</button>)}</div>
                </div>
              </div>
              <div className="rounded-xl border border-white/10 p-3">{plan && defsLoaded ? <>
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-white/55">Firm type</span>
                  {(["ria", "hybrid", "advisor", "insurance", "recruiter"] as const).map((t) => (
                    <button key={t} type="button" onClick={async () => { setFirmType(t); if (lead) await db.from("nl_bdr_leads").update({ niche: ({ ria: "RIA", hybrid: "Hybrid", advisor: "Broker-dealer advisor", insurance: "Insurance", recruiter: "Recruiting agency" } as any)[t] }).eq("id", lead.id); }}
                      className={`rounded-md border px-2 py-1 text-[11px] ${firmType === t ? "border-sky-400 bg-sky-400/15 text-white" : "border-white/10 text-white/60"}`}>{FIRM_TYPE_LABEL[t]}</button>
                  ))}
                </div>
                <PlanBuilder defs={defs} value={plan} onChange={setPlan} commission={commissionEligibility(firmType)} showSwitches />
              </> : <Loader2 className="h-4 w-4 animate-spin text-white/50" />}</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-[11px] text-white/55">Their goal (KPI target)</span><input className={field} value={kpi} onChange={(e) => setKpi(e.target.value)} placeholder="e.g. 20 booked meetings a month" /></label>
                <label className="block"><span className="mb-1 block text-[11px] text-white/55">Closer name (commission)</span><input className={field} value={closerName} onChange={(e) => setCloserName(e.target.value)} placeholder={admin ? "The salesman's name" : "Your full name"} /></label>
              </div>
              <label className="block"><span className="mb-1 block text-[11px] text-white/55">Closing notes</span><textarea rows={2} className={field} value={closingNotes} onChange={(e) => setClosingNotes(e.target.value)} /></label>
              <label className="flex items-center gap-2 text-sm text-white/80"><input type="checkbox" checked={f2Meet} onChange={(e) => setF2Meet(e.target.checked)} />Book a closing meeting on the calendar</label>
              {f2Meet && (slots.length ? (
                <select className={field} value={f2Slot} onChange={(e) => setF2Slot(e.target.value)}>
                  <option value="" className="bg-[hsl(218,40%,12%)]">— Pick a time —</option>
                  {slots.filter((s) => s.v !== f1Slot).map((s) => <option key={s.v} value={s.v} className="bg-[hsl(218,40%,12%)]">{s.l}</option>)}
                </select>
              ) : <p className="text-xs text-amber-200">No open times in the next 14 days.</p>)}
            </div>
          )}

          {step === "review" && (
            <div className="space-y-2">
              <p className="text-sm font-bold text-white">Review</p>
              <ul className="space-y-1 text-[13px] text-white/75">
                <li>• {p.business_name} · {p.owner_name} · {p.email} · {p.phone}</li>
                {selected.includes(1) && <li>• Discovery Meeting (1): {f1Meet ? `meeting ${slots.find((s) => s.v === f1Slot)?.l || ""}` : "no meeting (marked done, demo account built)"}</li>}
                {selected.includes(2) && plan && <li>• Onboarding Prep (2): {plan.pkg} · setup ${plan.setup.toLocaleString()} · {plan.ongoing === "commission" ? `${plan.commissionRate}% commission` : `$${plan.monthly.toLocaleString()}/mo`} · {f2Meet ? `closing meeting ${slots.find((s) => s.v === f2Slot)?.l || ""}` : "no closing meeting"}; the Pay & Sign link is ready right after</li>}
                {!selected.length && <li>• Just add the prospect (no forms yet)</li>}
              </ul>
            </div>
          )}

          <div className="mt-5 flex items-center justify-between">
            <button onClick={() => (at > 0 ? setStep(pages[at - 1]) : setStep(null))} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/80 hover:bg-white/5"><ArrowLeft className="h-3.5 w-3.5" />Back</button>
            {step !== "review" ? (
              <button onClick={next} className="inline-flex items-center gap-1 rounded-lg bg-[hsl(211,96%,55%)] px-4 py-2 text-sm font-semibold text-white">Next<ArrowRight className="h-4 w-4" /></button>
            ) : (
              <button disabled={working} onClick={submit} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">{working ? <><Loader2 className="h-4 w-4 animate-spin" />Saving…</> : <>Save<Check className="h-4 w-4" /></>}</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
