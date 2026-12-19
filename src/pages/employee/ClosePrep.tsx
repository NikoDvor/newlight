import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Loader2, Check, Calendar as CalIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { BackLink } from "@/components/ui/back-link";
import { ensureBdrCalendar } from "@/lib/bdrCalendar";
import { computeAvailableSlots, weeklyMapToRows } from "@/lib/availabilitySlots";
import { TEAM_SIZES, form1Modules } from "@/lib/form1Modules";
import AttendeesEditor, { AwayToggle } from "@/components/employee/AttendeesEditor";
import { cleanDrafts, type AttendeeDraft } from "@/lib/meetingAttendees";
import { computeDiscovery } from "@/lib/discoveryNumbers";
import PlanBuilder, { initialPlanState, type PlanState } from "@/components/packages/PlanBuilder";
import { usePackageDefaults } from "@/components/packages/PlanPreview";
import { defaultPrices } from "@/lib/packages";
import { getDemoPkg } from "@/lib/demoPackage";
import { useCommissionSetup } from "@/hooks/useCommissionSetup";
import { commissionEligibility, FIRM_TYPE_LABEL } from "@/lib/commissionEligibility";
import { firmTypeFromNiche } from "@/lib/firmActivation";

// What an earlier Onboarding Prep (2) submission saved on the deal (re-opening Onboarding Prep (2) starts from these numbers).
interface SavedDeal {
  package: string | null;
  avg_client_value: number | null;
  billing_cadence: string | null;
  payment_plan: boolean | null;
  initial_fee: number | null;
  recurring_fee: number | null;
  pricing_model: string | null;
  commission_rate: number | null;
  commission_rate_ongoing: number | null;
  retainer_kpi: string | null;
  closing_notes: string | null;
  close_prep_completed_at: string | null;
  close_prep_meeting_id: string | null;
  pay_sign_status: string | null;
}

interface Lead {
  id: string;
  niche?: string | null;
  state?: string | null;
  business_name: string;
  owner_name: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  city: string | null;
  user_id: string;
  crm_deal_id: string | null;
}

export default function ClosePrep() {
  const { leadId } = useParams<{ leadId: string }>();
  const navigate = useNavigate();
  const [lead, setLead] = useState<Lead | null>(null);
  // Dec 18 2026: firm type + state decide whether commission can be offered (RIA / hybrid only, state rules).
  const { setup: commissionSetup } = useCommissionSetup();
  const [firmType, setFirmType] = useState<string>("");
  const [firmState, setFirmState] = useState<string>("");
  useEffect(() => { if (lead) { setFirmType((t) => t || firmTypeFromNiche(lead.niche) || ""); setFirmState((x) => x || (lead.state || "").toUpperCase()); } }, [lead]);
  const commissionGate = useMemo(() => commissionEligibility(firmType, firmState, commissionSetup), [firmType, firmState, commissionSetup]);
  const NICHE_LABEL: Record<string, string> = { ria: "RIA", hybrid: "Hybrid", advisor: "Broker-dealer advisor", insurance: "Insurance" };
  const saveFirmType = async (t: string) => {
    setFirmType(t);
    if (lead) await (supabase as any).from("nl_bdr_leads").update({ niche: NICHE_LABEL[t] || t }).eq("id", lead.id);
  };
  const saveFirmState = async (st: string) => {
    const v = st.trim().toUpperCase().slice(0, 2); setFirmState(v);
    if (lead && v.length === 2) await (supabase as any).from("nl_bdr_leads").update({ state: v }).eq("id", lead.id);
  };
  const [availability, setAvailability] = useState<any>(null);
  const [calTimezone, setCalTimezone] = useState<string>("America/Los_Angeles");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [sendingLink, setSendingLink] = useState(false);
  const [linkSent, setLinkSent] = useState(false);
  const [approvalPending, setApprovalPending] = useState(false);

  // Package plan (Growth / Command Center / Enterprise). Prices fill from the admin defaults; Edit pencils for negotiated numbers.
  const { defs, loaded: defsLoaded } = usePackageDefaults();
  const [plan, setPlan] = useState<PlanState | null>(null);
  const [discoveryAvg, setDiscoveryAvg] = useState<number | null>(null);
  const [kpiTarget, setKpiTarget] = useState("");
  const [notes, setNotes] = useState("");
  // Commission section: the salesman confirms the name he is recorded under as the closer (no amounts shown to him).
  const [closerName, setCloserName] = useState("");
  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { data: ep } = await (supabase as any).from("employee_profiles").select("full_name").eq("user_id", u.user.id).maybeSingle();
      setCloserName((cur) => cur || ep?.full_name || (u.user!.user_metadata as any)?.full_name || "");
    })();
  }, []);
  const [selectedSlot, setSelectedSlot] = useState("");
  // Dec 17 2026: scheduling the closing meeting is optional.
  const [scheduleMeeting, setScheduleMeeting] = useState(true);
  // Away from our Zoom: any date/time (not limited to your availability), no Zoom, no client messages.
  const [away, setAway] = useState(false);
  const [awayWhen, setAwayWhen] = useState("");
  const [attendees, setAttendees] = useState<AttendeeDraft[]>([]);
  // Times already taken on the rep's calendar, so Onboarding Prep (2) never offers a booked slot.
  const [booked, setBooked] = useState<{ start: Date; end: Date }[]>([]);
  // A Onboarding Prep (2) that was already submitted for this lead.
  const [saved, setSaved] = useState<SavedDeal | null>(null);
  const [savedMeetingAt, setSavedMeetingAt] = useState<string | null>(null);

  // Skip-Form-1 path: client details the booking form would normally have collected.
  const [skippedDiscovery, setSkippedDiscovery] = useState(false);
  const [cdName, setCdName] = useState("");
  const [cdEmail, setCdEmail] = useState("");
  const [cdPhone, setCdPhone] = useState("");
  const [cdSalesTeam, setCdSalesTeam] = useState<"" | "yes" | "no">("");
  const [cdTeamSize, setCdTeamSize] = useState("");
  const [cdCompliance, setCdCompliance] = useState<"" | "yes" | "no">("");


  useEffect(() => {
    (async () => {
      if (!leadId) return;
      const { data: userResp } = await supabase.auth.getUser();
      const uid = userResp.user?.id;
      if (!uid) { setLoading(false); return; }

      const { data: ld } = await (supabase as any)
        .from("nl_bdr_leads")
        .select("id, business_name, owner_name, phone, email, website, city, state, niche, user_id, crm_deal_id")
        .eq("id", leadId)
        .maybeSingle();
      setLead(ld || null);
      if (ld) {
        // Average client value from their Discovery numbers (if the rep filled them in).
        const { data: dn } = await (supabase as any).from("nl_discovery_numbers").select("*").eq("lead_id", ld.id).maybeSingle();
        if (dn) {
          const n = (v: any) => (v == null ? null : Number(v));
          try {
            const r = computeDiscovery({
              firm_type: dn.firm_type, goal_revenue: n(dn.goal_revenue), goal_revenue_period: dn.goal_revenue_period,
              goal_clients: n(dn.goal_clients), current_revenue: n(dn.current_revenue), current_revenue_period: dn.current_revenue_period,
              current_clients: n(dn.current_clients), new_leads: n(dn.new_leads), new_leads_period: dn.new_leads_period,
              leads_per_client: n(dn.leads_per_client),
            } as any);
            if (r.avgTicket && r.avgTicket > 0) setDiscoveryAvg(Math.round(r.avgTicket));
          } catch { /* numbers incomplete */ }
        }
        const { count } = await (supabase as any)
          .from("bdr_calendar_events")
          .select("id", { count: "exact", head: true })
          .eq("lead_id", ld.id)
          .eq("meeting_kind", "discovery");
        const skipped = (count ?? 0) === 0;
        setSkippedDiscovery(skipped);
        if (skipped) {
          setCdName(ld.owner_name || "");
          setCdEmail(ld.email || "");
          setCdPhone(ld.phone || "");
        }
      }

      if (ld?.crm_deal_id) {
        const { data: d } = await (supabase as any)
          .from("crm_deals")
          .select("package, avg_client_value, billing_cadence, payment_plan, initial_fee, recurring_fee, pricing_model, commission_rate, commission_rate_ongoing, retainer_kpi, closing_notes, closer_name, close_prep_completed_at, close_prep_meeting_id, pay_sign_status")
          .eq("id", ld.crm_deal_id)
          .maybeSingle();
        if (d?.close_prep_completed_at) {
          setSaved(d as SavedDeal);
          setKpiTarget(d.retainer_kpi || "");
          setNotes(d.closing_notes || "");
          if (d.closer_name) setCloserName(d.closer_name);
          if (d.close_prep_meeting_id) {
            const { data: m } = await (supabase as any)
              .from("bdr_calendar_events").select("starts_at, is_external").eq("id", d.close_prep_meeting_id).maybeSingle();
            if (m?.starts_at) setSavedMeetingAt(m.starts_at);
          }
        }
      }

      // Busy times on this rep's calendar for the next 15 days. Dialer outcomes aren't meetings, and this
      // lead's own un-logged closing meeting is left out because re-submitting moves it.
      const horizon = new Date(Date.now() + 15 * 86_400_000).toISOString();
      const { data: busy } = await (supabase as any)
        .from("bdr_calendar_events")
        .select("starts_at, ends_at, lead_id, source, attendance")
        .eq("user_id", uid)
        .gte("ends_at", new Date().toISOString())
        .lte("starts_at", horizon)
        .or("source.is.null,source.neq.dialer")
        .limit(1000);
      setBooked(((busy || []) as any[])
        .filter((e) => !["rescheduled", "cancelled", "canceled"].includes(e.attendance || ""))
        .filter((e) => !(ld && e.lead_id === ld.id && e.source === "closing_meeting" && (!e.attendance || e.attendance === "pending")))
        .map((e) => ({ start: new Date(e.starts_at), end: new Date(e.ends_at || e.starts_at) })));

      const cal = await ensureBdrCalendar();
      setAvailability(cal?.availability || null);
      setCalTimezone(cal?.timezone || "America/Los_Angeles");
      setLoading(false);
    })();
  }, [leadId]);

  // Start the plan once defaults (and any Discovery average) are loaded.
  useEffect(() => {
    if (!defsLoaded || loading || plan) return;
    const base = initialPlanState(defs, discoveryAvg ?? 0);
    const pkg = saved?.package as PlanState["pkg"] | null;
    if (saved && pkg && defs[pkg]) {
      // Re-opened Onboarding Prep (2): start from what was saved, not from blank defaults.
      const avg = Number(saved.avg_client_value) || base.avgClient;
      const d = defaultPrices(defs[pkg], avg);
      const setup = saved.initial_fee != null ? Number(saved.initial_fee) : d.setup;
      const monthly = saved.recurring_fee != null ? Number(saved.recurring_fee) : d.monthly;
      setPlan({
        ...base,
        pkg,
        avgClient: avg,
        setup,
        monthly,
        editSetup: Math.abs(setup - d.setup) > 0.5,
        editMonthly: saved.recurring_fee != null && Math.abs(monthly - d.monthly) > 0.5,
        cadence: saved.billing_cadence === "annual" ? "annual" : "monthly",
        paymentPlan: saved.billing_cadence === "annual" && !!saved.payment_plan,
        ongoing: saved.pricing_model === "commission" ? "commission" : "retainer",
        commissionRate: saved.commission_rate != null ? Number(saved.commission_rate) : base.commissionRate,
        commissionRateOngoing: saved.commission_rate_ongoing != null ? Number(saved.commission_rate_ongoing) : base.commissionRateOngoing,
      });
      return;
    }
    // Dec 18 2026 (Niko): a new Onboarding Prep (2) starts on the package shown in the Calculator / Demo (Enterprise by default).
    const shown = getDemoPkg();
    if (defs[shown] && shown !== base.pkg) {
      const d = defaultPrices(defs[shown], base.avgClient);
      setPlan({ ...base, pkg: shown, setup: d.setup, monthly: d.monthly, commissionRate: defs[shown].commission_rate, commissionRateOngoing: defs[shown].commission_rate_ongoing });
      return;
    }
    setPlan(base);
  }, [defsLoaded, loading, plan, defs, discoveryAvg, saved]);

  const slots = useMemo(() => {
    if (!availability) return [];
    return computeAvailableSlots(weeklyMapToRows(availability), {
      durationMinutes: 60,
      slotIntervalMinutes: 30,
      minNoticeMinutes: 0,
      daysAhead: 14,
      timeZone: calTimezone, skipUsHolidays: true,
      booked,
    }).map((d) => ({
      date: d,
      label: d.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
    }));
  }, [availability, calTimezone, booked]);

  const isCommission = !!plan && plan.pkg === "growth" && plan.cadence === "monthly" && plan.ongoing === "commission";
  const cdValid = !!cdSalesTeam && !!cdCompliance && (!skippedDiscovery || (
    !!cdName.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cdEmail.trim()) && !!cdPhone.trim()
  ));
  const meetingStart = away ? (awayWhen ? new Date(awayWhen).toISOString() : "") : selectedSlot;
  const lockedSigned = ["signed", "paid", "paid_signed"].includes(saved?.pay_sign_status || "");
  const canSubmit =
    !lockedSigned && !!lead && (!scheduleMeeting || !!meetingStart) && cdValid && !!plan && plan.setup > 0 &&
    plan.avgClient > 0 &&
    (isCommission ? plan.commissionRate > 0 : plan.monthly > 0);

  const submit = async () => {
    if (!lead || !canSubmit) return;
    setSubmitting(true);
    const { data, error } = await supabase.functions.invoke("close-prep-submit", {
      body: {
        lead_id: lead.id,
        event_id: new URLSearchParams(window.location.search).get("event") || null,
        package: plan!.pkg,
        avg_client_value: plan!.avgClient,
        billing_cadence: plan!.cadence,
        payment_plan: plan!.cadence === "annual" && plan!.paymentPlan,
        initial_fee: plan!.setup,
        pricing_model: isCommission ? "commission" : "retainer",
        recurring_fee: isCommission ? null : plan!.monthly,
        commission_rate: isCommission ? plan!.commissionRate : null,
        commission_rate_ongoing: isCommission ? plan!.commissionRateOngoing : null,
        retainer_kpi: kpiTarget || null,
        closing_notes: notes || null,
        closer_name: closerName.trim() || null,
        meeting_starts_at: scheduleMeeting ? meetingStart : null,
        duration_minutes: 60,
        away,
        attendees: cleanDrafts(attendees),
        client_details: {
          ...(skippedDiscovery ? { full_name: cdName.trim(), email: cdEmail.trim(), phone: cdPhone.trim() } : {}),
          has_sales_team: cdSalesTeam === "yes",
          sales_team_size: cdSalesTeam === "yes" ? (cdTeamSize || null) : null,
          compliance_restrictions: cdCompliance || null,
          modules_of_interest: form1Modules(cdSalesTeam, cdCompliance),
        },
      },
    });

    setSubmitting(false);
    if (error) {
      toast({ title: "Couldn't complete close prep", description: (error as any).message || "Try again.", variant: "destructive" });
      return;
    }
    if ((data as any)?.error) {
      toast({ title: "Couldn't complete close prep", description: (data as any).error, variant: "destructive" });
      return;
    }
    setShareToken((data as any)?.envelope_share_token || null);
    setApprovalPending((data as any)?.price_approval_status === "pending");
    setDone(true);
    toast({ title: "Onboarding prep complete", description: !scheduleMeeting ? "Saved without a closing meeting. Send the Pay & Sign link when you're ready." : away ? "Closing meeting scheduled (away from our Zoom — nothing sent to the client)." : "Closing meeting scheduled and notifications sent." });
  };

  const sendPaySignEmail = async () => {
    if (!shareToken || sendingLink) return;
    setSendingLink(true);
    const { data, error } = await supabase.functions.invoke("pay-sign-context", {
      body: { action: "send_pay_sign_email", share_token: shareToken },
    });
    setSendingLink(false);
    const err = (error as any)?.message || (data as any)?.error;
    if (err) {
      toast({ title: "Couldn't send the link", description: err, variant: "destructive" });
      return;
    }
    setLinkSent(true);
    toast({
      title: "Pay & Sign link sent",
      description: `Emailed to ${(data as any)?.to || "the client"} with the agreed terms.`,
    });
  };

  if (loading) return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-white/40" />
    </div>
  );
  if (!lead) return (
    <div className="max-w-xl mx-auto p-8 text-center space-y-3">
      <h1 className="text-lg font-bold text-white">Lead not found</h1>
      <p className="text-sm text-white/60">You may not have access to this lead.</p>
      <Button variant="outline" onClick={() => navigate("/employee/leads")}>Back to My Leads</Button>
    </div>
  );
  if (done) return (
    <div className="max-w-xl mx-auto p-8">
      <div className="text-center space-y-3 p-8 rounded-xl border border-white/10 bg-white/[0.03]">
        <div className="mx-auto h-12 w-12 rounded-full bg-[hsl(142,72%,42%)]/20 flex items-center justify-center">
          <Check className="h-6 w-6 text-[hsl(142,72%,42%)]" />
        </div>
        <h1 className="text-xl font-bold text-white">Onboarding prep complete</h1>
        <p className="text-sm text-white/60">
          Closing meeting scheduled with {lead.business_name}. Check your email — we sent you the deal terms and contact info to bring to the meeting.
        </p>

        {shareToken && (
          <div className="pt-4 mt-2 border-t border-white/10 space-y-2 text-left">
            <div className="text-sm font-semibold text-white">After the closing meeting</div>
            {approvalPending && (
              <p className="text-xs rounded-md border border-[hsla(42,100%,60%,.4)] bg-[hsla(42,100%,60%,.08)] px-2 py-1.5 text-[hsl(42,100%,70%)]">
                Your custom price is waiting for admin approval. The link can be sent once it's approved — you'll get an email.
              </p>
            )}
            <p className="text-xs text-white/55">
              Only send this once {lead.business_name} has verbally agreed. It emails them the terms and their secure link to sign, pay, and pick an onboarding date.
            </p>
            <Button
              onClick={sendPaySignEmail}
              disabled={sendingLink}
              className="w-full bg-[hsl(211,96%,56%)] hover:bg-[hsl(211,96%,48%)]"
            >
              {sendingLink ? <Loader2 className="h-4 w-4 animate-spin" /> : linkSent ? "Resend Pay & Sign link" : "Send Pay & Sign link to client"}
            </Button>
            {linkSent && <p className="text-xs text-[hsl(142,72%,52%)]">Sent. You can resend at any time.</p>}
          </div>
        )}

        <div className="flex gap-2 justify-center pt-2">
          <Button variant="outline" onClick={() => navigate("/employee/leads")}>Back to My Leads</Button>
          <Button onClick={() => navigate("/employee/calendar")}>View Calendar</Button>
        </div>
      </div>

    </div>
  );

  return (
    <div className="max-w-3xl mx-auto py-6 px-0 sm:px-4 space-y-5">
      <div>
        <BackLink fallback="/employee/leads" className="mb-3" />
        <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-white/45 mb-1">
          <CalIcon className="h-3.5 w-3.5" /> Onboarding Prep (2)
        </div>
        <h1 className="text-2xl font-bold text-white">{lead.business_name}</h1>
        <div className="text-sm text-white/60 mt-1 space-x-3">
          {lead.owner_name && <span>{lead.owner_name}</span>}
          {lead.phone && <span>·  {lead.phone}</span>}
          {lead.email && <span className="break-all">·  {lead.email}</span>}
          {lead.city && <span>·  {lead.city}</span>}
        </div>
      </div>

      {saved && (
        <section className={`p-4 rounded-xl border text-sm ${lockedSigned ? "border-[hsla(142,72%,42%,.4)] bg-[hsla(142,72%,42%,.08)]" : "border-[hsla(38,92%,55%,.35)] bg-[hsla(38,92%,55%,.06)]"}`}>
          <div className="font-semibold text-white">
            {lockedSigned ? "This client already signed or paid" : "Onboarding Prep (2) was already submitted"}
            {saved.close_prep_completed_at && <span className="font-normal text-white/55"> · {new Date(saved.close_prep_completed_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>}
          </div>
          {savedMeetingAt && (
            <div className="text-white/70 mt-1">
              Closing meeting: {new Date(savedMeetingAt).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
            </div>
          )}
          <p className="text-xs text-white/55 mt-1.5">
            {lockedSigned
              ? "The terms are locked. Change them from the deal page instead."
              : "The saved terms are loaded below. Submitting again updates the deal, moves the closing meeting to the time you pick, and replaces the Pay & Sign link — the old link stops working."}
          </p>
        </section>
      )}

      {/* Dec 17 2026: Discovery Meeting (1) no longer asks about a sales team or compliance, so these are always asked here. */}
      <section className="space-y-3 p-4 rounded-xl border border-white/10 bg-white/[0.03]">
        <div>
          <h2 className="text-sm font-semibold text-white">Their firm</h2>
          <p className="text-xs text-white/55 mt-0.5">Decides which sales tools and compliance checks their account gets.</p>
        </div>
        <div>
          <Label className="text-xs text-white/60">Do they have a sales team? <span className="text-red-500">*</span></Label>
          <div className="grid grid-cols-2 gap-2 mt-1">
            {(["yes", "no"] as const).map(v => (
              <Button key={v} type="button" variant="outline" onClick={() => setCdSalesTeam(v)}
                className={cdSalesTeam === v ? "border-[hsl(211,96%,56%)] bg-[hsl(211,96%,56%)]/15 text-white" : "border-white/10 bg-white/5 text-white/60"}>
                {v === "yes" ? "Yes" : "No"}
              </Button>
            ))}
          </div>
        </div>
        {cdSalesTeam === "yes" && (
          <div>
            <Label className="text-xs text-white/60">Sales team size</Label>
            <select value={cdTeamSize} onChange={e => setCdTeamSize(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-md px-3 py-2 text-sm text-white">
              <option value="" className="bg-[hsl(215,35%,12%)]">— Select —</option>
              {TEAM_SIZES.map(t => <option key={t} value={t} className="bg-[hsl(215,35%,12%)]">{t}</option>)}
            </select>
          </div>
        )}
        <div>
          <Label className="text-xs text-white/60">Do they have compliance restrictions? <span className="text-red-500">*</span></Label>
          <div className="grid grid-cols-2 gap-2 mt-1">
            {(["yes", "no"] as const).map(v => (
              <Button key={v} type="button" variant="outline" onClick={() => setCdCompliance(v)}
                className={cdCompliance === v ? "border-[hsl(211,96%,56%)] bg-[hsl(211,96%,56%)]/15 text-white" : "border-white/10 bg-white/5 text-white/60"}>
                {v === "yes" ? "Yes" : "No"}
              </Button>
            ))}
          </div>
        </div>
      </section>

      {skippedDiscovery && (
        <section className="space-y-3 p-4 rounded-xl border border-[hsla(38,92%,55%,.35)] bg-[hsla(38,92%,55%,.06)]">
          <div>
            <h2 className="text-sm font-semibold text-white">Client details</h2>
            <p className="text-xs text-white/55 mt-0.5">
              This lead skipped Discovery Meeting (1), so we need these to create their account and send their login. They'll get emails only until they turn on text reminders on their Pay &amp; Sign page.
            </p>
          </div>
          <div>
            <Label className="text-xs text-white/60">Client name <span className="text-red-500">*</span></Label>
            <Input value={cdName} onChange={e => setCdName(e.target.value)} className="bg-white/5 border-white/10 text-white" />
          </div>
          <div>
            <Label className="text-xs text-white/60">Client email <span className="text-red-500">*</span></Label>
            <Input type="email" value={cdEmail} onChange={e => setCdEmail(e.target.value)} className="bg-white/5 border-white/10 text-white" />
          </div>
          <div>
            <Label className="text-xs text-white/60">Client phone <span className="text-red-500">*</span></Label>
            <Input value={cdPhone} onChange={e => setCdPhone(e.target.value)} className="bg-white/5 border-white/10 text-white" />
          </div>
        </section>
      )}

      <section className="space-y-3 p-4 rounded-xl border border-white/10 bg-white/[0.03]">
        <div>
          <h2 className="text-sm font-semibold text-white">Package &amp; Payment</h2>
          <p className="text-[11px] text-white/45 mt-0.5">Pick the package and how they'll pay. Prices fill in automatically — use Edit only for a negotiated number. This is exactly what goes into their service agreement.</p>
        </div>
        {plan ? (
          <>
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-2.5">
              <span className="text-[11px] uppercase tracking-wider text-white/50">Firm type</span>
              {(["ria", "hybrid", "advisor", "insurance"] as const).map((t) => (
                <button key={t} type="button" onClick={() => saveFirmType(t)}
                  className={`rounded-md border px-2 py-1 text-[11.5px] ${firmType === t ? "border-sky-400 bg-sky-400/10 text-white" : "border-white/10 text-white/60 hover:text-white"}`}>{FIRM_TYPE_LABEL[t]}</button>
              ))}
              <span className="ml-2 text-[11px] uppercase tracking-wider text-white/50">State</span>
              <Input value={firmState} onChange={(e) => saveFirmState(e.target.value)} placeholder="MA" maxLength={2} className="h-7 w-14 bg-white/5 border-white/10 text-white uppercase" />
            </div>
            <PlanBuilder defs={defs} value={plan} onChange={setPlan} lockAvgFromDiscovery={discoveryAvg} commission={commissionGate} />
          </>
        ) : (
          <div className="py-6 text-center"><Loader2 className="h-5 w-5 animate-spin text-white/40 mx-auto" /></div>
        )}

        <div>
          <Label className="text-xs text-white/60">KPI Target</Label>
          <Textarea
            value={kpiTarget}
            onChange={e => setKpiTarget(e.target.value)}
            rows={2}
            placeholder="e.g. Generate $10,000/mo in attributable pipeline value"
            className="bg-white/5 border-white/10 text-white mt-1"
          />
          <p className="text-[11px] text-white/45 mt-1">
            Optional but recommended — the performance target this retainer is evaluated against.
          </p>
        </div>

        <div>
          <Label className="text-xs text-white/60">Internal Closing Notes</Label>
          <Textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            rows={3}
            placeholder="What did they care about? Objections? Anything to bring to the closing meeting."
            className="bg-white/5 border-white/10 text-white mt-1"
          />
        </div>
      </section>

      <section className="space-y-3 p-4 rounded-xl border border-white/10 bg-white/[0.03]" data-testid="commission-section">
        <div>
          <h2 className="text-sm font-semibold text-white">Commission</h2>
          <p className="text-[11px] text-white/45 mt-0.5">Confirm the name you should be recorded under as the closer of this deal.</p>
        </div>
        <div>
          <Label htmlFor="closer-name" className="text-xs text-white/60">Salesman name</Label>
          <Input id="closer-name" value={closerName} onChange={(e) => setCloserName(e.target.value)} maxLength={120} placeholder="Your full name" className="bg-white/5 border-white/10 text-white mt-1" />
        </div>
        <p className="text-xs text-white/70 flex items-start gap-2">
          <Check className="h-3.5 w-3.5 mt-0.5 text-emerald-400 shrink-0" />
          <span>You're recorded as the closer on this deal{closerName.trim() ? ` as ${closerName.trim()}` : ""}. Commission is handled by the NewLight office.</span>
        </p>
      </section>

      <section className="space-y-3 p-4 rounded-xl border border-white/10 bg-white/[0.03]">
        <div>
          <h2 className="text-sm font-semibold text-white">Schedule Closing Meeting <span className="font-normal text-white/45">(optional)</span></h2>
          <p className="text-xs text-white/50 mt-0.5">On your own calendar. 1-hour block.</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-white/80">
          <input type="checkbox" checked={scheduleMeeting} onChange={(e) => setScheduleMeeting(e.target.checked)} />
          Schedule the closing meeting now
        </label>
        {!scheduleMeeting ? <p className="text-xs text-white/50">No meeting: Onboarding Prep is saved and the Pay &amp; Sign link is ready to send. You can schedule the closing meeting later.</p> : <>
        <AwayToggle value={away} onChange={setAway} />
        {away ? (
          <div>
            <Label className="text-xs text-white/60">Date &amp; time <span className="text-red-500">*</span></Label>
            <Input type="datetime-local" value={awayWhen} onChange={e => setAwayWhen(e.target.value)} className="bg-white/5 border-white/10 text-white mt-1" />
          </div>
        ) : slots.length === 0 ? (
          <div className="text-sm text-white/60 p-3 rounded-md bg-white/5 border border-white/10">
            {availability
              ? "No open times in the next 14 days — your calendar is full or your hours are too narrow. Add hours, or turn on “Meeting away from our Zoom” to pick any time."
              : "No availability configured on your calendar yet. Set your availability first, then come back."}
            <div className="mt-2">
              <Button size="sm" variant="outline" onClick={() => navigate("/employee/calendar")}>Open Calendar</Button>
            </div>
          </div>
        ) : (
          <select
            value={selectedSlot}
            onChange={e => setSelectedSlot(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-md px-3 py-2 text-sm text-white"
          >
            <option value="" className="bg-[hsl(215,35%,12%)]">— Select a time —</option>
            {slots.map(s => (
              <option key={s.date.toISOString()} value={s.date.toISOString()} className="bg-[hsl(215,35%,12%)]">
                {s.label}
              </option>
            ))}
          </select>
        )}
        <AttendeesEditor leadId={lead.id} value={attendees} onChange={setAttendees} away={away} />
        </>}
      </section>

      <Button
        onClick={submit}
        disabled={submitting || !canSubmit}
        className="w-full bg-[hsl(211,96%,56%)] hover:bg-[hsl(211,96%,48%)]"
      >
        {submitting ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />Working…</> : saved ? "Update Onboarding Prep" : "Complete Onboarding Prep"}
      </Button>
      {submitting && (
        <p className="text-xs text-white/60 text-center">
          Saving Onboarding Prep (2), creating the Zoom meeting and sending the invites. This can take up to 30 seconds — keep this page open.
        </p>
      )}
      {!canSubmit && !lockedSigned && (
        <p className="text-xs text-red-400 text-center">
          Fill in all required fields{scheduleMeeting ? " and pick a closing meeting time (or turn scheduling off)" : ""}.
        </p>
      )}
    </div>
  );
}
