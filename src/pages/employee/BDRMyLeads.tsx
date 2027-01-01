import FirmLeadSteps from "@/components/employee/FirmLeadSteps";
import { getAccountScope } from "@/lib/accountScope";
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { clientScope, ownerClientId } from "@/lib/newlightInternal";
import { Plus, Upload, Search, Phone, ExternalLink, ChevronDown, ChevronUp, BookOpen, CheckCircle2, Trash2, HelpCircle, Calendar, CalendarCheck, Copy } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/hooks/use-toast";
import { useNavigate, useSearchParams } from "react-router-dom";
import CustomerProfilePanel from "@/components/CustomerProfilePanel";
import { useEmployeeClientId } from "@/hooks/useEmployeeClientId";
import { parseLeadFlags, getLeadPhones, extractPhoneNumber } from "@/lib/leadFlags";
import { callingHoursBlock } from "@/lib/callingHours";
import RenameListButton from "@/components/employee/RenameListButton";
import ResearchQueueCard from "@/components/employee/ResearchQueueCard";
import { BookingSystemBadge } from "@/components/employee/LeadFields";
import { ensureBdrCalendar } from "@/lib/bdrCalendar";
import { rescheduleMeeting } from "@/lib/meetingReschedule";
import { JourneyCompact } from "@/components/employee/LeadMeetingJourney";
import { buildLeadJourney, type LeadJourney } from "@/lib/leadJourney";
import { OBJECTION_CATEGORIES } from "@/lib/objections";
import MeetingOutcomeSheet, { OUTCOME_KINDS, OUTCOME_SELECT, formatOutcomeSummary, needsOutcome, type OutcomeRow } from "@/components/employee/MeetingOutcomeSheet";
import ClientInviteCheckbox from "@/components/employee/ClientInviteCheckbox";
import ScheduleExtraMeetingDialog from "@/components/employee/ScheduleExtraMeetingDialog";
import LogExternalMeetingDialog from "@/components/employee/LogExternalMeetingDialog";
import DiscoveryNumbersDialog from "@/components/pipeline/DiscoveryNumbersDialog";
import { computeAvailableSlots, weeklyMapToRows } from "@/lib/availabilitySlots";


/* ─── types ─── */
interface OutcomeEntry { label: string; note?: string; timestamp: string; meeting_kind?: string | null }

/** Map a meeting source string to the pipeline meeting kind it represents. */
function meetingKindFromSource(source?: string | null): "discovery" | "closing" | null {
  if (source === "booking_form" || source === "round_robin" || source === "external_booking") return "discovery";
  if (source === "closing_meeting") return "closing";
  // dialer entries and onboarding meetings are not discovery/closing meetings
  if (source === "dialer" || source === "onboarding_meeting") return null;
  return null;
}
interface BdrLead {
  id: string;
  client_id: string | null;
  business_name: string;
  owner_name: string | null;
  phone: string | null;
  front_desk_phone: string | null;
  owner_direct_phone: string | null;
  website: string | null;
  niche: string | null;
  city: string | null;
  status: string;
  notes: string | null;
  crm_deal_id: string | null;
  outcome_history: OutcomeEntry[];
  objection_category: string | null;
  has_booking_system: boolean | null;
  booking_system_exists: boolean | null;
  booking_platform?: string | null;
  booking_system_platform?: string | null;
  booking_system_methods?: string[] | null;
  booking_system_checked_at?: string | null;

  list_name: string | null;
  pipeline_stage: string | null;
  phone_type: string | null;
  booking_link: string | null;
  booking_link_is_owner: boolean | null;
  owner_calendar_confirmed: boolean | null;
  owner_booking_link: string | null;
  owner_booking_link_send_ready: string | null;
  dialer_bookable: boolean | null;
  unattended_since?: string | null;
  unattended_return_stage?: string | null;
  unattended_warned_at?: string | null;
  created_at: string;
}

/* ─── pipeline stages ─── */
type PipelineStageKey = "cold" | "warm" | "hot" | "won" | "expired_no_close_prep";
interface PipelineStageDef {
  key: PipelineStageKey;
  label: string;
  description: string;
  bg: string;
  text: string;
  border: string;
  bar: string;
}
const PIPELINE_STAGES: PipelineStageDef[] = [
  { key: "cold", label: "Cold Lead",            description: "Not booked yet, or lost",
    bg: "hsla(211,80%,60%,.15)", text: "hsl(211,90%,70%)", border: "hsla(211,80%,60%,.4)", bar: "hsl(211,90%,60%)" },
  { key: "warm", label: "Contacted / Warm Lead", description: "Discovery Meeting (1) booked — discovery stage",
    bg: "hsla(38,92%,55%,.15)",  text: "hsl(38,95%,65%)",  border: "hsla(38,92%,55%,.4)",  bar: "hsl(38,92%,55%)" },
  { key: "hot",  label: "Follow Up / Hot Lead",  description: "Onboarding Prep (2) done — closing stage",
    bg: "hsla(14,90%,58%,.15)",  text: "hsl(14,95%,68%)",  border: "hsla(14,90%,58%,.4)",  bar: "hsl(14,90%,58%)" },
  { key: "won",  label: "Won",                   description: "Paid & signed",
    bg: "hsla(142,72%,42%,.18)", text: "hsl(142,72%,55%)", border: "hsla(142,72%,42%,.5)", bar: "hsl(142,72%,42%)" },
];
/** Terminal stage set by the hourly expiration job — rendered as a label but never offered as a column/target. */
const EXPIRED_STAGE: PipelineStageDef = {
  key: "expired_no_close_prep", label: "Expired — No Onboarding Prep (2)",
  description: "24h passed after discovery with no Onboarding Prep",
  bg: "hsla(215,15%,55%,.14)", text: "hsl(215,12%,68%)", border: "hsla(215,15%,55%,.35)", bar: "hsl(215,12%,55%)",
};
const STAGE_BY_KEY: Record<PipelineStageKey, PipelineStageDef> =
  [...PIPELINE_STAGES, EXPIRED_STAGE].reduce((acc, s) => { acc[s.key] = s; return acc; }, {} as any);

export function pipelineStageFromOutcome(label: string | null | undefined): PipelineStageKey | null {
  if (!label) return null;
  // Only lost-at-a-meeting labels map to a stage; every other outcome leaves it alone.
  if (label.toLowerCase().startsWith("lost at ")) return "cold";
  return null;
}

function derivePipelineStage(lead: BdrLead): PipelineStageKey {
  if (lead.pipeline_stage && (STAGE_BY_KEY as any)[lead.pipeline_stage]) {
    return lead.pipeline_stage as PipelineStageKey;
  }
  const last = lead.outcome_history?.[lead.outcome_history.length - 1]?.label;
  const fromOutcome = pipelineStageFromOutcome(last);
  if (fromOutcome) return fromOutcome;
  if (lead.status === "closed_won") return "won";
  if (lead.status === "appointment_booked") return "warm";
  return "cold";
}

/* ─── outcome config ─── */
type OutcomeGroup = "positive" | "followup" | "closed";
interface OutcomeDef {
  label: string;
  group: OutcomeGroup;
  status: string;
  pipeline: string;
  createTask?: boolean;
  promptObjection?: boolean;
}

const OUTCOMES: OutcomeDef[] = [
  { label: "Booked — Appointment Set", group: "positive", status: "appointment_booked", pipeline: "appointment_booked" },
  { label: "Told to Call Back", group: "followup", status: "contacted", pipeline: "contacted", createTask: true },
  { label: "Owner Wasn't There", group: "followup", status: "new_lead", pipeline: "new_lead", createTask: true },
  { label: "Left Owner a Message", group: "followup", status: "contacted", pipeline: "contacted" },
  { label: "Had to Think About It", group: "followup", status: "contacted", pipeline: "contacted", promptObjection: true },
  { label: "Asked for Info — Sent Details", group: "followup", status: "contacted", pipeline: "contacted" },
  { label: "Wasn't Interested — Firm No", group: "closed", status: "closed_lost", pipeline: "closed_lost", promptObjection: true },
  { label: "Didn't See the Value", group: "closed", status: "closed_lost", pipeline: "closed_lost", promptObjection: true },
  { label: "Already Has a Marketing Company", group: "closed", status: "closed_lost", pipeline: "closed_lost", promptObjection: true },
  { label: "Gatekeeper Blocked", group: "closed", status: "new_lead", pipeline: "new_lead", createTask: true, promptObjection: true },
  { label: "Bad Number / No Answer", group: "closed", status: "new_lead", pipeline: "new_lead" },
  { label: "Business Closed", group: "closed", status: "closed_lost", pipeline: "closed_lost" },
  { label: "Wrong Contact — Not Decision Maker", group: "closed", status: "new_lead", pipeline: "new_lead", createTask: true },
];

const GROUP_COLORS: Record<OutcomeGroup, { border: string; bg: string; accent: string }> = {
  positive: { border: "hsla(142,72%,42%,.4)", bg: "hsla(142,72%,42%,.08)", accent: "hsl(142,72%,42%)" },
  followup: { border: "hsla(38,92%,50%,.4)", bg: "hsla(38,92%,50%,.08)", accent: "hsl(38,92%,50%)" },
  closed:   { border: "hsla(0,0%,50%,.3)",   bg: "hsla(0,0%,50%,.06)",   accent: "hsl(0,0%,60%)" },
};
const GROUP_LABELS: Record<OutcomeGroup, string> = { positive: "Positive", followup: "Follow-Up", closed: "Closed" };

/* ─── objection config ─── */
// Shared with the lead profile and meeting outcomes.


const STATUS_CFG: Record<string, { label: string; bg: string; text: string }> = {
  new_lead:    { label: "New Lead",    bg: "hsla(211,96%,56%,.15)", text: "hsl(211,96%,56%)" },
  contacted:   { label: "Contacted",   bg: "hsla(187,80%,50%,.15)", text: "hsl(187,80%,50%)" },
  appointment_booked: { label: "Booked", bg: "hsla(263,70%,55%,.15)", text: "hsl(263,70%,55%)" },
  closed_won:  { label: "Closed Won",  bg: "hsla(142,72%,42%,.15)", text: "hsl(142,72%,42%)" },
  closed_lost: { label: "Closed Lost", bg: "hsla(0,0%,50%,.15)",    text: "hsl(0,0%,60%)" },
};

/* Latest meeting per lead, used for attendance tracking */
interface LatestMeeting { id: string; starts_at: string; attendance: string | null; source: string | null; reschedule_count: number | null; meeting_kind?: string | null; attempt_number?: number | null }

/** Newest PAST meeting per lead that still needs an outcome — so a later booked meeting doesn't hide it (Dec 10). */
function overdueByLead(evts: any[], outs: any[]): Record<string, LatestMeeting> {
  const logged = new Set((outs || []).filter((o: any) => o.meeting_kind !== "pay_sign").map((o: any) => o.event_id));
  const map: Record<string, LatestMeeting> = {};
  (evts || []).forEach((e: any) => {
    if (!e.lead_id || logged.has(e.id) || !needsOutcome(e, false)) return;
    const prev = map[e.lead_id];
    if (!prev || new Date(e.starts_at).getTime() > new Date(prev.starts_at).getTime()) {
      map[e.lead_id] = { id: e.id, starts_at: e.starts_at, attendance: e.attendance, source: e.source ?? null, reschedule_count: e.reschedule_count ?? null, meeting_kind: e.meeting_kind ?? null, attempt_number: e.attempt_number ?? null };
    }
  });
  return map;
}

/** Hours remaining before the 72h Unattended auto-revert. */
function unattendedHoursLeft(since: string): number {
  const ms = new Date(since).getTime() + 72 * 3600_000 - Date.now();
  return Math.max(0, Math.ceil(ms / 3600_000));
}

const FILTER_TABS: { key: string; label: string }[] = [
  { key: "all", label: "All" },
  { key: "today", label: "Today" },
  ...PIPELINE_STAGES.map(s => ({ key: `stage:${s.key}`, label: s.label })),
  { key: "no_booking", label: "No booking system" }, // NewLight prospects only (dropped in firm accounts below)
];

/* ─── page ─── */
export default function BDRMyLeads() {
  const { user, isAdmin, roles } = useWorkspace();
  const canOverrideStage = isAdmin || roles.some(r => r.role === "admin" || r.role === "operator");
  const { clientId } = useEmployeeClientId();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [leads, setLeads] = useState<BdrLead[]>([]);
  const [calledLeadIds, setCalledLeadIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [showImport, setShowImport] = useState(false);
  const [showHowTo, setShowHowTo] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [outcomeLead, setOutcomeLead] = useState<BdrLead | null>(null);
  const [rescheduleLead, setRescheduleLead] = useState<BdrLead | null>(null);
  const [extraMeetingLead, setExtraMeetingLead] = useState<BdrLead | null>(null);
  const [externalLead, setExternalLead] = useState<BdrLead | null>(null);
  const [numbersLead, setNumbersLead] = useState<BdrLead | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [profileLeadId, setProfileLeadId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"leads" | "objections">("leads");
  const [activeList, setActiveList] = useState<string>("__all__");
  // Render leads 50 at a time — drawing hundreds of cards at once makes the page slow.
  const PAGE = 50;
  const [shown, setShown] = useState(PAGE);
  useEffect(() => { setShown(PAGE); }, [filter, search, activeList]);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [latestMeetingByLead, setLatestMeetingByLead] = useState<Record<string, LatestMeeting>>({});
  const [overdueMeetingByLead, setOverdueMeetingByLead] = useState<Record<string, LatestMeeting>>({});
  /** All outcome rows for my leads, keyed by lead id (newest first). */
  const [outcomesByLead, setOutcomesByLead] = useState<Record<string, OutcomeRow[]>>({});
  const [journeyByLead, setJourneyByLead] = useState<Map<string, LeadJourney>>(new Map());
  const [outcomeLeadSheet, setOutcomeLeadSheet] = useState<BdrLead | null>(null);
  const [cancelLeadSheet, setCancelLeadSheet] = useState<BdrLead | null>(null);
  const [bookingChecking, setBookingChecking] = useState(false);
  const [confirmState, setConfirmState] = useState<
    { title: string; description: string; confirmLabel: string; resolve: (v: boolean) => void } | null
  >(null);
  // window.confirm() is blocked in the installed PWA / embedded app shell, which
  // silently cancelled every destructive action. Use a real dialog instead.
  const askConfirm = useCallback(
    (title: string, description: string, confirmLabel = "Delete") =>
      new Promise<boolean>(resolve => setConfirmState({ title, description, confirmLabel, resolve })),
    [],
  );

  const fetchLeads = useCallback(async () => {
    if (!user?.id) return;
    // Speed (Dec 6): independent reads run at the same time instead of one after another, and the
    // list shows as soon as the leads arrive — meeting badges and outcomes fill in a moment later.
    const pageAll = async (build: (from: number) => any, cap: number) => {
      const rows: any[] = [];
      for (let from = 0; from < cap; from += 1000) {
        const { data: page } = await build(from);
        rows.push(...(page || []));
        if (!page || page.length < 1000) break;
      }
      return rows;
    };
    // Page past Supabase's 1000-row cap (salesmen get 150 new leads every work day).
    const leadsP = pageAll((from) => (supabase as any).from("nl_bdr_leads")
      .select("*").eq("user_id", user.id).is("released_at", null).order("created_at", { ascending: false }).order("id").range(from, from + 999), 50000);
    const callsP = pageAll((from) => (supabase as any).from("bdr_call_outcomes")
      .select("lead_id").eq("bdr_user_id", user.id).order("id").range(from, from + 999), 100000);

    const data = await leadsP;
    setLeads(data.map((d: any) => ({ ...d, outcome_history: d.outcome_history || [] })));
    setLoading(false);

    const leadIds = data.map((d: any) => d.id).filter(Boolean);
    const CHUNK = 200;
    const chunks: string[][] = [];
    for (let i = 0; i < leadIds.length; i += CHUNK) chunks.push(leadIds.slice(i, i + CHUNK));
    const [calls, evtPages, outPages] = await Promise.all([
      callsP,
      Promise.all(chunks.map((ids) => (supabase as any).from("bdr_calendar_events")
        .select("id, lead_id, starts_at, attendance, source, reschedule_count, meeting_kind, attempt_number, meeting_sequence, created_at, user_id")
        .in("lead_id", ids)
        .order("starts_at", { ascending: false }).then((r: any) => r.data || []))),
      Promise.all(chunks.map((ids) => (supabase as any).from("bdr_meeting_outcomes")
        .select(`${OUTCOME_SELECT}, attendance, meeting_sequence, lost_reasons, rep_user_id`).in("lead_id", ids)
        .order("logged_at", { ascending: false }).then((r: any) => r.data || []))),
    ]);

    const calledSet = new Set<string>((calls || []).map((c: any) => c.lead_id).filter(Boolean));
    data.forEach((d: any) => { if (d.called) calledSet.add(d.id); });
    setCalledLeadIds(calledSet);

    if (leadIds.length > 0) {
      const meetingMap: Record<string, LatestMeeting> = {};
      const allEvts: any[] = ([] as any[]).concat(...evtPages);
      allEvts.forEach((e: any) => {
        if (!e.lead_id) return;
        const prev = meetingMap[e.lead_id];
        if (!prev || new Date(e.starts_at).getTime() > new Date(prev.starts_at).getTime()) {
          meetingMap[e.lead_id] = { id: e.id, starts_at: e.starts_at, attendance: e.attendance, source: e.source ?? null, reschedule_count: e.reschedule_count ?? null, meeting_kind: e.meeting_kind ?? null, attempt_number: e.attempt_number ?? null };
        }
      });
      setLatestMeetingByLead(meetingMap);
      // newest first across chunks, like the single query used to return
      const outs = ([] as any[]).concat(...outPages).sort((a: any, b: any) => String(b.logged_at || "").localeCompare(String(a.logged_at || "")));
      setJourneyByLead(buildLeadJourney(allEvts, outs as any));
      setOverdueMeetingByLead(overdueByLead(allEvts, outs));
      const om: Record<string, OutcomeRow[]> = {};
      outs.forEach((o: OutcomeRow) => { if (o.lead_id) (om[o.lead_id] ||= []).push(o); });
      setOutcomesByLead(om);
    } else {
      setLatestMeetingByLead({});
      setOverdueMeetingByLead({});
      setOutcomesByLead({});
      setJourneyByLead(new Map());
    }
  }, [user?.id]);

  /**
   * Speed (Dec 6): after an action on ONE lead, re-read only that lead (its row, calls, meetings and
   * meeting outcomes) and patch it into the list — instead of reloading every lead the rep has.
   */
  const refreshLead = useCallback(async (leadId: string | null | undefined) => {
    if (!user?.id || !leadId) return;
    const db = supabase as any;
    const [{ data: row }, { data: calls }, { data: evts }, { data: outs }] = await Promise.all([
      db.from("nl_bdr_leads").select("*").eq("id", leadId).eq("user_id", user.id).is("released_at", null).maybeSingle(),
      db.from("bdr_call_outcomes").select("lead_id").eq("bdr_user_id", user.id).eq("lead_id", leadId).limit(1),
      db.from("bdr_calendar_events")
        .select("id, lead_id, starts_at, attendance, source, reschedule_count, meeting_kind, attempt_number, meeting_sequence, created_at, user_id")
        .eq("lead_id", leadId).order("starts_at", { ascending: false }),
      db.from("bdr_meeting_outcomes")
        .select(`${OUTCOME_SELECT}, attendance, meeting_sequence, lost_reasons, rep_user_id`).eq("lead_id", leadId)
        .order("logged_at", { ascending: false }),
    ]);
    if (!row) { setLeads(prev => prev.filter(l => l.id !== leadId)); return; }
    const fresh = { ...row, outcome_history: row.outcome_history || [] };
    setLeads(prev => prev.some(l => l.id === leadId) ? prev.map(l => l.id === leadId ? fresh : l) : [fresh, ...prev]);
    setCalledLeadIds(prev => {
      const n = new Set(prev);
      if (row.called || (calls || []).length) n.add(leadId); else n.delete(leadId);
      return n;
    });
    const latest = (evts || [])[0];
    setLatestMeetingByLead(prev => {
      const n = { ...prev };
      if (latest) n[leadId] = { id: latest.id, starts_at: latest.starts_at, attendance: latest.attendance, source: latest.source ?? null, reschedule_count: latest.reschedule_count ?? null, meeting_kind: latest.meeting_kind ?? null, attempt_number: latest.attempt_number ?? null };
      else delete n[leadId];
      return n;
    });
    setOutcomesByLead(prev => ({ ...prev, [leadId]: (outs || []) as OutcomeRow[] }));
    const od = overdueByLead(evts || [], outs || [])[leadId];
    setOverdueMeetingByLead(prev => { const n = { ...prev }; if (od) n[leadId] = od; else delete n[leadId]; return n; });
    const j = buildLeadJourney((evts || []) as any, (outs || []) as any).get(leadId);
    setJourneyByLead(prev => { const n = new Map(prev); if (j) n.set(leadId, j); else n.delete(leadId); return n; });
  }, [user?.id]);

  /* ─── Attendance / Unattended ─── */
  const markAttendance = useCallback(async (lead: BdrLead, attended: boolean) => {
    const meeting = latestMeetingByLead[lead.id];
    if (!meeting) return;
    const attendance = attended ? "attended" : "no_show";
    const { error: evtErr } = await (supabase as any).from("bdr_calendar_events")
      .update({ attendance }).eq("id", meeting.id);
    if (evtErr) { toast({ title: "Could not save", description: evtErr.message, variant: "destructive" }); return; }
    setLatestMeetingByLead(prev => ({ ...prev, [lead.id]: { ...meeting, attendance } }));

    if (!attended) {
      const nowIso = new Date().toISOString();
      const returnStage = lead.pipeline_stage || derivePipelineStage(lead);
      const { error: leadErr } = await (supabase as any).from("nl_bdr_leads")
        .update({ unattended_since: nowIso, unattended_return_stage: returnStage })
        .eq("id", lead.id).eq("user_id", user?.id);
      if (leadErr) { toast({ title: "Could not flag lead", description: leadErr.message, variant: "destructive" }); return; }
      setLeads(prev => prev.map(l => l.id === lead.id
        ? { ...l, unattended_since: nowIso, unattended_return_stage: returnStage } : l));
      toast({ title: "Marked No-Show", description: "Lead flagged Unattended for 72 hours." });
    } else {
      toast({ title: "Marked Attended" });
      if (meeting.source === "onboarding_meeting" && lead.crm_deal_id) {
        supabase.functions
          .invoke("mark-fully-activated", { body: { deal_id: lead.crm_deal_id } })
          .then(({ error }) => { if (error) console.error("mark-fully-activated failed", error); })
          .catch((e) => console.error("mark-fully-activated failed", e));
      }
    }
  }, [latestMeetingByLead, user?.id]);

  /** Clears the Unattended overlay on a lead once it's genuinely rescheduled. */
  const clearUnattended = useCallback(async (lead: BdrLead) => {
    if (!lead.unattended_since) return;
    await (supabase as any).from("nl_bdr_leads")
      .update({ unattended_since: null, unattended_return_stage: null, unattended_warned_at: null })
      .eq("id", lead.id).eq("user_id", user?.id);
    setLeads(prev => prev.map(l => l.id === lead.id
      ? { ...l, unattended_since: null, unattended_return_stage: null, unattended_warned_at: null } : l));
  }, [user?.id]);

  const handleReschedule = useCallback(async (lead: BdrLead, startIso: string, inviteClient = true) => {
    const start = new Date(startIso);
    const end = new Date(start.getTime() + 60 * 60_000);
    const existing = latestMeetingByLead[lead.id];
    const previousStartsAt = existing?.starts_at ?? null;
    let oldEventId: string | null = null;
    let newEventId: string | null = null;
    if (existing) {
      let createdId: string;
      try {
        createdId = await rescheduleMeeting({ eventId: existing.id, lead, start, durationMinutes: 60 });
      } catch (e: any) {
        toast({ title: "Could not reschedule", description: e?.message, variant: "destructive" });
        refreshLead(lead.id);
        return;
      }
      const nextCount = ((existing as any).reschedule_count ?? 0) + 1;
      const created = { id: createdId };
      oldEventId = existing.id;
      newEventId = created.id;
      setLatestMeetingByLead(prev => ({ ...prev, [lead.id]: { id: created.id, starts_at: start.toISOString(), attendance: "pending", source: existing.source ?? null, reschedule_count: nextCount, meeting_kind: existing.meeting_kind ?? null, attempt_number: (existing.attempt_number ?? 1) + 1 } }));
      setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, unattended_since: null, unattended_return_stage: null, unattended_warned_at: null } : l));
    } else {
      const cal = await ensureBdrCalendar();
      if (!cal) { toast({ title: "No calendar found", variant: "destructive" }); return; }
      const { data, error } = await (supabase as any).from("bdr_calendar_events").insert({
        user_id: user?.id,
        client_id: lead.client_id || (cal as any).client_id,
        calendar_id: cal.id,
        lead_id: lead.id,
        title: `Meeting: ${lead.business_name}`,
        starts_at: start.toISOString(),
        ends_at: end.toISOString(),
        source: "manual",
        attendance: "pending",
        // "Email the client a Zoom invite" — off = the Zoom link is still made, only the salesman is emailed.
        metadata: { notify_client: inviteClient },
      }).select("id").single();
      if (error) { toast({ title: "Could not schedule", description: error.message, variant: "destructive" }); return; }
      setLatestMeetingByLead(prev => ({ ...prev, [lead.id]: { id: data.id, starts_at: start.toISOString(), attendance: "pending", source: null, reschedule_count: 0 } }));
    }

    // Log the reschedule to the client's activity timeline
    // (existing-meeting reschedules are logged inside rescheduleMeeting)
    if (!existing && lead.client_id) {
      await (supabase as any).from("audit_logs").insert({
        client_id: lead.client_id,
        module: "bdr_pipeline",
        action: "meeting_rescheduled",
        metadata: {
          lead_id: lead.id,
          business_name: lead.business_name,
          previous_starts_at: previousStartsAt,
          new_starts_at: start.toISOString(),
          old_event_id: oldEventId,
          new_event_id: newEventId,
        },
      });
    }

    if (!existing) await clearUnattended(lead);
    toast({ title: "Meeting rescheduled" });
    setRescheduleLead(null);
  }, [latestMeetingByLead, user?.id, clearUnattended, refreshLead]);

  const handleCancelMeeting = useCallback(async (lead: BdrLead) => {
    const existing = latestMeetingByLead[lead.id];
    if (!existing) return;
    // Tracked meetings are never deleted — cancelling requires an outcome (Reschedule or Lost).
    if (OUTCOME_KINDS.includes((existing.meeting_kind || "") as any)) {
      setRescheduleLead(null);
      setCancelLeadSheet(lead);
      return;
    }
    const { error } = await (supabase as any).from("bdr_calendar_events").delete().eq("id", existing.id);
    if (error) { toast({ title: "Could not cancel", description: error.message, variant: "destructive" }); return; }
    setLatestMeetingByLead(prev => { const n = { ...prev }; delete n[lead.id]; return n; });
    toast({ title: "Meeting cancelled" });
    setRescheduleLead(null);
  }, [latestMeetingByLead]);


  useEffect(() => { fetchLeads(); }, [fetchLeads]);

  useEffect(() => {
    const f = searchParams.get("filter") || "all";
    if (FILTER_TABS.some(t => t.key === f)) setFilter(f);
  }, [searchParams]);

  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const tomorrowStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime();
  const isCreatedToday = (createdAt: string) => {
    const createdTime = new Date(createdAt).getTime();
    if (Number.isNaN(createdTime)) return false;
    return createdTime >= todayStart && createdTime < tomorrowStart;
  };
  const todayCount = leads.filter(l => isCreatedToday(l.created_at)).length;

  const lists = useMemo(() => {
    const map = new Map<string, number>();
    leads.forEach(l => {
      const key = l.list_name || "Unsorted";
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [leads]);

  const existingListsByRecency = useMemo(() => {
    const map = new Map<string, number>();
    leads.forEach(l => {
      if (!l.list_name) return;
      const t = new Date(l.created_at).getTime();
      map.set(l.list_name, Math.max(map.get(l.list_name) || 0, t));
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).map(([name]) => name);
  }, [leads]);

  const listScopedLeads = useMemo(() => {
    if (activeList === "__all__") return leads;
    if (activeList === "Unsorted") return leads.filter(l => !l.list_name);
    return leads.filter(l => l.list_name === activeList);
  }, [leads, activeList]);

  const filtered = useMemo(() => {
    let list = listScopedLeads;
    const q = search.trim().toLowerCase();
    // When searching, ignore the stage/unattended filter chip so results span
    // every stage (still scoped to the active list).
    if (!q) {
      if (filter === "today") list = list.filter(l => isCreatedToday(l.created_at));
      else if (filter === "unattended") list = list.filter(l => !!l.unattended_since);
      else if (filter === "no_booking") {
        list = list.filter(l => ((l as any).booking_system_exists ?? (l as any).has_booking_system) === false);
      }
      else if (filter.startsWith("stage:")) {
        const target = filter.slice(6) as PipelineStageKey;
        list = list.filter(l => derivePipelineStage(l) === target);
      }
    } else {
      list = list.filter(l => l.business_name.toLowerCase().includes(q) || (l.owner_name || "").toLowerCase().includes(q));
    }
    return list;
  }, [listScopedLeads, filter, search, todayStart, tomorrowStart]);

  const stageCounts = useMemo(() => {
    const counts: Record<PipelineStageKey, number> = { cold: 0, warm: 0, hot: 0, won: 0, expired_no_close_prep: 0 };
    listScopedLeads.forEach(l => { counts[derivePipelineStage(l)] += 1; });
    return counts;
  }, [listScopedLeads]);

  const stats = useMemo(() => {
    const scope = listScopedLeads;
    const total = scope.length;
    const contacted = scope.filter(l => l.status === "contacted").length;
    // A lead counts as booked once it has a meeting: a Discovery Meeting (1) booking moves it to Warm without changing
    // its call status, so read the pipeline stage too, not only the "Booked" call outcome.
    const booked = scope.filter(l => l.status === "appointment_booked" || l.status === "closed_won" ||
      ["warm", "hot", "won", "expired_no_close_prep"].includes(derivePipelineStage(l))).length;
    const won = scope.filter(l => l.status === "closed_won" || derivePipelineStage(l) === "won").length;
    return { total, contacted, booked, won, rate: total ? Math.round((booked / total) * 100) : 0 };
  }, [listScopedLeads]);


  const handleChangeStage = async (lead: BdrLead, stage: PipelineStageKey) => {
    if (!user?.id) return;
    setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, pipeline_stage: stage } : l));
    const { error } = await (supabase as any).from("nl_bdr_leads")
      .update({ pipeline_stage: stage }).eq("id", lead.id).eq("user_id", user.id);
    if (error) {
      toast({ title: "Couldn't update stage", description: error.message, variant: "destructive" });
      refreshLead(lead.id); // puts the real stage back
      return;
    }
    toast({ title: `Moved to ${STAGE_BY_KEY[stage].label}`, description: lead.business_name });
  };


  // BDR deals have no `clients` row until the account is provisioned after
  // close (crm_deals.provisioned_client_id), so the firm type is stored on a
  // crm_companies row linked via crm_deals.company_id — the same place
  // AdminDealDetail already reads `industry` from.
  const createCRMRecords = async (
    lead: { business_name: string; owner_name?: string; phone?: string; website?: string; niche?: string | null; city?: string | null },
    leadId: string,
  ): Promise<string | null> => {
    if (!user?.id || !clientId) return null;
    const { data: company, error: coErr } = await supabase.from("crm_companies").insert({
      client_id: ownerClientId(clientId), company_name: lead.business_name, industry: lead.niche || null,
      website: lead.website || null, city: lead.city || null, phone: lead.phone || null,
      assigned_salesman_user_id: user.id,
    } as any).select("id").single();
    if (coErr) console.warn("crm_companies insert failed:", coErr.message);
    const { data: contact, error: ctErr } = await supabase.from("crm_contacts").insert({
      client_id: ownerClientId(clientId), full_name: lead.owner_name || lead.business_name, phone: lead.phone || null,
      lead_source: "bdr_field", contact_status: "lead", contact_owner: user.id,
    } as any).select("id").single();
    if (ctErr) console.warn("crm_contacts insert failed:", ctErr.message);
    if (!contact) return null;
    // No deal here: a lead only gets a deal when Onboarding Prep (2) is submitted
    // (close-prep-submit). An empty deal made the lead look like it had
    // reached Onboarding Prep (2) (Pay & Sign button, expiry skipped, pickers).
    await (supabase as any).from("nl_bdr_leads").update({ crm_contact_id: contact.id }).eq("id", leadId);
    return null;
  };

  // Which of these numbers are on the do-not-call list? Returns 10-digit strings.
  const dncAmong = async (phones: (string | null | undefined)[]): Promise<Set<string>> => {
    const nums = Array.from(new Set(phones.map((x) => String(x || "").trim()).filter((x) => x.replace(/\D/g, "").length >= 10)));
    const found = new Set<string>();
    for (let i = 0; i < nums.length; i += 500) {
      const { data } = await (supabase as any).rpc("nl_dnc_flags", { _phones: nums.slice(i, i + 500) });
      (data || []).forEach((d: any) => found.add(String(typeof d === "string" ? d : Object.values(d)[0])));
    }
    return found;
  };
  const last10 = (x: string | null | undefined) => String(x || "").replace(/\D/g, "").slice(-10);

  const checkClaim = async (phone?: string | null, website?: string | null) => {
    try {
      const { data } = await (supabase as any).rpc("check_lead_claimed", {
        _phone: phone || null,
        _website: website || null,
      });
      const row = Array.isArray(data) ? data[0] : data;
      return row as { claimed: boolean; claimed_by_self: boolean; claimed_by_name: string | null } | null;
    } catch {
      return null;
    }
  };

  const handleAddLead = async (form: Record<string, string>) => {
    if (!user?.id) return;
    const primaryPhone = form.owner_direct_phone || form.front_desk_phone || "";
    // Claim check runs against whichever phone the rep entered (owner takes
    // precedence when both are present, matching how getPrimaryLeadPhone picks).
    const claim = await checkClaim(primaryPhone, form.website);
    if (claim?.claimed && !claim.claimed_by_self) {
      toast({ title: "Lead already claimed", description: `This phone/website is already owned by ${claim.claimed_by_name || "another rep"}.`, variant: "destructive" });
      return;
    }
    const dnc = await dncAmong([form.owner_direct_phone, form.front_desk_phone]);
    if (dnc.size) {
      toast({ title: "Do-not-call number", description: "That number is on the do-not-call list, so the lead wasn't added.", variant: "destructive" });
      return;
    }
    const { data, error } = await (supabase as any).from("nl_bdr_leads").insert({
      user_id: user.id, client_id: ownerClientId(clientId), business_name: form.business_name, owner_name: form.owner_name || null,
      front_desk_phone: form.front_desk_phone || null,
      owner_direct_phone: form.owner_direct_phone || null,
      website: form.website || null, niche: form.niche || null,
      city: form.city || null, notes: form.notes || null,
    }).select("id").single();
    if (error) {
      const msg = (error as any).code === "23505"
        ? "This phone number is already claimed by another rep."
        : error.message;
      toast({ title: "Error", description: msg, variant: "destructive" });
      return;
    }
    await createCRMRecords({ business_name: form.business_name, owner_name: form.owner_name, phone: primaryPhone, website: form.website, niche: form.niche || null, city: form.city || null }, data.id);
    toast({ title: "Lead added" }); setShowAdd(false); fetchLeads();
  };


  const handleImport = async (rows: any[], listName: string) => {
    if (!user?.id) return;
    const cleanList = listName.trim() || null;
    // Dedup scoped to the target list, not global
    const existingNames = new Set(
      leads
        .filter(l => (l.list_name || null) === cleanList)
        .map(l => (l.business_name || "").trim().toLowerCase())
    );
    const seenInBatch = new Set<string>();
    let count = 0;
    let skipped = 0;
    let claimedByOther = 0;
    let dncSkipped = 0;
    const dncSet = await dncAmong(rows.flatMap((r: any) => [r.owner_direct_phone, r.front_desk_phone, r.phone]));
    for (const row of rows) {
      const key = (row.business_name || "").trim().toLowerCase();
      if (!key || existingNames.has(key) || seenInBatch.has(key)) { skipped++; continue; }
      seenInBatch.add(key);

      // Pre-flight cross-rep claim check (owner-direct first, then front-desk,
      // then legacy phone, then website fallback). Owner wins because it's the
      // more distinctive identifier when both exist.
      const primaryPhone = row.owner_direct_phone || row.front_desk_phone || row.phone || null;
      if ([row.owner_direct_phone, row.front_desk_phone, row.phone].some((x: any) => x && dncSet.has(last10(x)))) { dncSkipped++; continue; }
      const claim = await checkClaim(primaryPhone, row.website);
      if (claim?.claimed && !claim.claimed_by_self) {
        claimedByOther++;
        continue;
      }

      const { data, error } = await (supabase as any).from("nl_bdr_leads").insert({
        user_id: user.id, client_id: ownerClientId(clientId),
        business_name: row.business_name,
        owner_name: row.owner_name || null,
        // New-format columns
        front_desk_phone: row.front_desk_phone || null,
        owner_direct_phone: extractPhoneNumber(row.owner_direct_phone) || null,
        // Legacy fallthrough: only populate legacy phone/phone_type if the new
        // columns weren't produced by the parser (i.e. pasting old V17 data).
        phone: (!row.front_desk_phone && !row.owner_direct_phone) ? (row.phone || null) : null,
        phone_type: (!row.front_desk_phone && !row.owner_direct_phone) ? (row.phone_type ?? null) : null,
        website: row.website || null,
        booking_platform: row.booking_platform ?? null,
        booking_system_platform: (row as any).booking_system_platform ?? row.booking_platform ?? null,
        booking_system_methods: (row as any).booking_system_methods ?? [],
        booking_system_checked_at: (row as any).booking_system_methods?.length ? new Date().toISOString() : null,
        has_booking_system: row.has_booking_system,
        booking_system_exists: row.booking_system_exists ?? row.has_booking_system ?? null,

        booking_link: row.booking_link || null,
        booking_link_is_owner: row.booking_link_is_owner ?? row.owner_calendar_confirmed ?? null,
        owner_calendar_confirmed: row.owner_calendar_confirmed ?? row.booking_link_is_owner ?? null,
        owner_booking_link: row.owner_booking_link || row.owner_booking_link_send_ready || null,
        owner_booking_link_send_ready: row.owner_booking_link_send_ready || row.owner_booking_link || null,
        self_booking_widget_non_owner: row.self_booking_widget_non_owner ?? null,
        dialer_bookable: row.dialer_bookable ?? null,
        meeting_booked: row.meeting_booked || null,
        crd: row.crd || null,
        city: row.city || null,
        niche: row.niche || null,
        notes: [
          row.notes || null,
          row.rapport_note ? `Rapport: ${row.rapport_note}` : null,
        ].filter(Boolean).join("\n") || null,
        list_name: cleanList,
      }).select("id").single();
      // Safety net: unique index race
      if (error && (error as any).code === "23505") { claimedByOther++; continue; }
      if (data) {
        await createCRMRecords({ ...row, phone: primaryPhone }, data.id);
        count++;
        // Close the loop on the research queue — silent no-op if never sourced.
        if (row.crd && clientId) {
          try {
            await (supabase as any).from("nl_sourced_leads")
              .update({ status: "imported", imported_at: new Date().toISOString(), imported_lead_id: data.id })
              .or(clientScope(clientId)).eq("crd", String(row.crd));
          } catch { /* never block import */ }
        }
      }
    }

    const parts: string[] = [];
    if (skipped > 0) parts.push(`${skipped} duplicate${skipped !== 1 ? "s" : ""} skipped`);
    if (claimedByOther > 0) parts.push(`${claimedByOther} already claimed by another rep`);
    if (dncSkipped > 0) parts.push(`${dncSkipped} on the do-not-call list`);
    toast({
      title: `${count} leads imported${cleanList ? ` to "${cleanList}"` : ""}`,
      description: parts.length ? parts.join(" · ") : undefined,
    });
    if (cleanList) setActiveList(cleanList);
    setShowImport(false); fetchLeads();
  };


  const handleSaveOutcome = async (outcome: OutcomeDef, note: string): Promise<{ promptObjection: boolean; lead: BdrLead; outcomeLabel: string }> => {
    if (!outcomeLead || !user?.id) return { promptObjection: false, lead: outcomeLead!, outcomeLabel: "" };
    const lead = outcomeLead;
    const entry: OutcomeEntry = {
      label: outcome.label,
      timestamp: new Date().toISOString(),
      meeting_kind: meetingKindFromSource(latestMeetingByLead[lead.id]?.source),
      ...(note ? { note } : {}),
    };
    const newHistory = [...(lead.outcome_history || []), entry];

    // Outcome logging never changes pipeline_stage — only forms and lost meetings do.
    const { error: outcomeErr } = await (supabase as any).from("nl_bdr_leads").update({
      status: outcome.status, outcome_history: newHistory,
      notes: note ? (lead.notes ? `${lead.notes}\n${note}` : note) : lead.notes,
    }).eq("id", lead.id).eq("user_id", user.id);
    if (outcomeErr) {
      toast({ title: "Couldn't save the outcome", description: outcomeErr.message, variant: "destructive" });
      return { promptObjection: false, lead, outcomeLabel: "" };
    }

    // Speed (Dec 6): the outcome is saved — show it on the card and close the sheet now.
    // The CRM records and follow-up task below are created in the background, then this one lead is re-read.
    setLeads(prev => prev.map(l => l.id === lead.id ? {
      ...l, status: outcome.status, outcome_history: newHistory,
      notes: note ? (lead.notes ? `${lead.notes}\n${note}` : note) : lead.notes,
    } : l));
    if (!outcome.promptObjection) {
      setOutcomeLead(null);
      if (outcome.group === "positive") toast({ title: outcome.status === "closed_won" ? "🎉 Won! Great work." : "📅 Booked! Great work.", description: lead.business_name });
      else if (outcome.createTask) toast({ title: "Got it — follow-up task created for tomorrow.", description: lead.business_name });
      else toast({ title: "Logged.", description: lead.business_name });
    }

    (async () => {
      // Leads imported from Lead Sourcing have no CRM deal yet — create it on
      // the first logged outcome so the firm-type label carries into the pipeline.
      // Only once per lead: it used to add a new company + contact on EVERY logged outcome (Dec 6 fix).
      const dealId = lead.crm_deal_id || (lead as any).crm_contact_id ? null : await createCRMRecords({
        business_name: lead.business_name, owner_name: lead.owner_name || undefined,
        phone: lead.owner_direct_phone || lead.front_desk_phone || lead.phone || undefined,
        website: lead.website || undefined, niche: lead.niche, city: lead.city,
      }, lead.id);
      // Outcomes never move the deal's stage (same rule as the dialer): only forms, booked meetings and lost meetings do.
      void dealId;

      if (outcome.createTask) {
        const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(9, 0, 0, 0);
        await supabase.from("crm_tasks").insert({
          title: `Follow up with ${lead.business_name}`,
          description: `Outcome: ${outcome.label}${note ? `\nNote: ${note}` : ""}`,
          related_type: "lead", related_id: lead.id, assigned_user: user.id,
          due_date: tomorrow.toISOString(), status: "open", priority: "medium",
        } as any);
      }
      refreshLead(lead.id);
    })().catch(() => refreshLead(lead.id));

    return { promptObjection: !!outcome.promptObjection, lead, outcomeLabel: outcome.label };
  };

  const handleDeleteLead = async (lead: BdrLead) => {
    if (!user?.id) return;
    if (!(await askConfirm("Remove lead", `Remove "${lead.business_name}" from your leads? Its calls, meetings and notes stay on record.`))) return;
    setLeads(prev => prev.filter(l => l.id !== lead.id));
    // History is never erased: the database keeps a worked lead (and its deal and meetings) as released.
    const { error } = await (supabase as any).from("nl_bdr_leads").delete().eq("id", lead.id).eq("user_id", user.id);
    if (error) {
      toast({ title: "Couldn't remove lead", description: error.message, variant: "destructive" });
      fetchLeads();
      return;
    }
    toast({ title: "Lead removed", description: lead.business_name });
  };

  const toggleCalled = async (lead: BdrLead) => {
    if (!user?.id) return;
    const wasCalled = calledLeadIds.has(lead.id);
    const next = !wasCalled;
    setCalledLeadIds(prev => {
      const n = new Set(prev);
      if (next) n.add(lead.id); else n.delete(lead.id);
      return n;
    });
    const { error } = await (supabase as any).from("nl_bdr_leads")
      .update({ called: next }).eq("id", lead.id).eq("user_id", user.id);
    if (error) {
      setCalledLeadIds(prev => {
        const n = new Set(prev);
        if (wasCalled) n.add(lead.id); else n.delete(lead.id);
        return n;
      });
      toast({ title: "Couldn't update", description: error.message, variant: "destructive" });
    }
  };

  const deleteLeadsByIds = async (ids: string[], successMsg: string) => {
    if (!user?.id || ids.length === 0) return;
    setLeads(prev => prev.filter(l => !ids.includes(l.id)));
    setSelectedIds(new Set());
    setSelectMode(false);
    const { error } = await (supabase as any).from("nl_bdr_leads").delete().in("id", ids).eq("user_id", user.id);
    if (error) {
      toast({ title: "Couldn't delete leads", description: error.message, variant: "destructive" });
      fetchLeads();
      return;
    }
    toast({ title: successMsg });
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (!(await askConfirm("Delete selected leads", `Delete ${ids.length} selected lead${ids.length !== 1 ? "s" : ""} permanently? This cannot be undone.`))) return;
    await deleteLeadsByIds(ids, `${ids.length} lead${ids.length !== 1 ? "s" : ""} deleted`);
  };

  const handleDeleteAllInList = async () => {
    const ids = listScopedLeads.map(l => l.id);
    if (ids.length === 0) return;
    const isList = activeList !== "__all__";
    const label = isList ? `the list "${activeList}"` : "all leads";
    if (!(await askConfirm(
      isList ? `Delete list "${activeList}"` : "Delete all leads",
      `This permanently deletes ${label} and its ${ids.length} lead${ids.length !== 1 ? "s" : ""}. This cannot be undone.`,
      isList ? "Delete list" : "Delete all",
    ))) return;
    await deleteLeadsByIds(ids, isList ? `List "${activeList}" deleted` : `${ids.length} leads deleted`);
    if (isList) setActiveList("__all__");
  };

  const bookingCheckTargets = useMemo(
    () => listScopedLeads.filter(l => (l as any).website && !(l as any).booking_system_checked_at).map(l => l.id),
    [listScopedLeads],
  );

  const runBookingCheck = async () => {
    const ids = bookingCheckTargets.slice(0, 100);
    if (ids.length === 0) return;
    setBookingChecking(true);
    try {
      const { data, error } = await supabase.functions.invoke("check-booking-system", { body: { lead_ids: ids } });
      if (error) throw error;
      toast({ title: "Booking check complete", description: `Checked ${ids.length} site${ids.length !== 1 ? "s" : ""}.` });
      await fetchLeads();
    } catch (e: any) {
      toast({ title: "Booking check failed", description: e.message, variant: "destructive" });
    } finally {
      setBookingChecking(false);
    }
  };


  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // Reset selection when switching list/tab
  useEffect(() => { setSelectedIds(new Set()); setSelectMode(false); }, [activeList, activeTab]);

  const handleSaveObjection = async (leadId: string, businessName: string, outcomeLabel: string, category: string | null) => {
    if (!user?.id) return;
    if (category) {
      await (supabase as any).from("nl_bdr_objections").insert({
        user_id: user.id, lead_id: leadId, objection_category: category,
        outcome_logged: outcomeLabel, business_name: businessName,
        meeting_kind: meetingKindFromSource(latestMeetingByLead[leadId]?.source),
      });
      await (supabase as any).from("nl_bdr_leads").update({ objection_category: category }).eq("id", leadId);
    }
    setOutcomeLead(null);
    toast({ title: "Logged." });
    if (category) setLeads(prev => prev.map(l => l.id === leadId ? { ...l, objection_category: category } as BdrLead : l));
    refreshLead(leadId);
  };

  const dateLabel = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">My Leads</h1>
          <p className="text-sm text-muted-foreground">{dateLabel} · {todayCount} leads today · {leads.length} total</p>
        </div>
        <div className="overflow-x-auto whitespace-nowrap scrollbar-hide -mx-1 px-1">
          <div className="flex gap-2">
            <Button className="flex-shrink-0" variant="outline" size="sm" onClick={() => setShowImport(true)}><Upload className="h-4 w-4 mr-1" /> Import</Button>
            {/* Dec 30 2026 (Niko): NewLight's own SEC research queue / Master Prompt never shows in a firm account. */}
            {!getAccountScope() && <Button className="flex-shrink-0" variant="ghost" size="sm" onClick={() => setShowHowTo(true)}>How to import &amp; research queue</Button>}
            <Button className="flex-shrink-0" size="sm" onClick={() => setShowAdd(true)}><Plus className="h-4 w-4 mr-1" /> Add Lead</Button>
          </div>
        </div>
      </div>

      {!getAccountScope() && <HowToImportModal open={showHowTo} onClose={() => setShowHowTo(false)} />}

      {/* Tab switcher */}
      <div className="flex gap-1 rounded-xl p-1" style={{ background: "hsla(215,35%,10%,.6)" }}>
        {(["leads", "objections"] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className="flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            style={{
              background: activeTab === tab ? "hsl(211,96%,56%)" : "transparent",
              color: activeTab === tab ? "#fff" : "hsl(211,96%,56%)",
            }}>
            {tab === "leads" ? "My Leads" : "My Objections"}
          </button>
        ))}
      </div>

      {activeTab === "leads" ? (
        <>
          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {[
              { label: "Total", value: stats.total },
              { label: "Contacted", value: stats.contacted },
              { label: "Booked", value: stats.booked },
              { label: "Won", value: stats.won },
              { label: "Conv %", value: `${stats.rate}%` },
            ].map(s => (
              <div key={s.label} className="rounded-2xl p-3 text-center" style={{ background: "hsla(215,35%,10%,.8)", border: "1px solid hsla(211,96%,60%,.12)" }}>
                <p className="text-lg font-bold text-foreground">{s.value}</p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">{s.label}</p>
              </div>
            ))}
          </div>

          {/* Pipeline strip */}
          <div className="rounded-2xl p-3" style={{ background: "hsla(215,35%,10%,.8)", border: "1px solid hsla(211,96%,60%,.12)" }}>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Pipeline</p>
              <p className="text-[10px] text-muted-foreground">{listScopedLeads.length} total</p>
            </div>
            {(() => {
              const total = Math.max(1, listScopedLeads.length);
              return (
                <>
                  <div className="flex h-2 w-full rounded-full overflow-hidden" style={{ background: "hsla(0,0%,100%,.04)" }}>
                    {PIPELINE_STAGES.map(s => {
                      const pct = (stageCounts[s.key] / total) * 100;
                      if (pct === 0) return null;
                      return <div key={s.key} title={`${s.label}: ${stageCounts[s.key]}`} style={{ width: `${pct}%`, background: s.bar }} />;
                    })}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
                    {PIPELINE_STAGES.map(s => {
                      const active = filter === `stage:${s.key}`;
                      return (
                        <button
                          key={s.key}
                          onClick={() => setFilter(active ? "all" : `stage:${s.key}`)}
                          className="text-left rounded-lg px-2 py-1.5 transition-all"
                          style={{
                            background: active ? s.bg : "hsla(0,0%,100%,.02)",
                            border: `1px solid ${active ? s.border : "transparent"}`,
                          }}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.bar }} />
                            <span className="text-[10px] font-semibold uppercase tracking-wide truncate" style={{ color: s.text }}>{s.label}</span>
                          </div>
                          <p className="text-base font-bold text-foreground leading-tight mt-0.5">{stageCounts[s.key]}</p>
                          <p className="text-[9px] text-muted-foreground leading-tight truncate">{s.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </>
              );
            })()}
          </div>

          {lists.length > 0 && (
            <div className="-mx-4 px-4 overflow-x-auto scrollbar-none" style={{ WebkitOverflowScrolling: "touch" }}>
              <div className="flex gap-2 pb-2 w-max">
                <button onClick={() => setActiveList("__all__")}
                  className="shrink-0 px-4 py-2 rounded-full text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5"
                  style={{ background: activeList === "__all__" ? "hsl(211,96%,56%)" : "hsla(211,96%,60%,.08)", color: activeList === "__all__" ? "#fff" : "hsl(211,96%,56%)" }}>
                  All Lists <span className="opacity-70">({leads.length})</span>
                </button>
                {lists.map(([name, count]) => (
                  <div key={name} className="shrink-0 inline-flex items-center rounded-full"
                    style={{ background: activeList === name ? "hsl(211,96%,56%)" : "hsla(211,96%,60%,.08)", color: activeList === name ? "#fff" : "hsl(211,96%,56%)" }}>
                    <button onClick={() => setActiveList(name)}
                      className="pl-4 pr-1.5 py-2 text-xs font-medium whitespace-nowrap flex items-center gap-1.5">
                      {name} <span className="opacity-70">({count})</span>
                    </button>
                    {name !== "Unsorted" && (
                      <RenameListButton
                        listName={name}
                        existingLists={lists.map(([n]) => n).filter(n => n !== "Unsorted")}
                        onRenamed={(oldN, newN) => {
                          setLeads(prev => prev.map(l => l.list_name === oldN ? { ...l, list_name: newN } : l));
                          setActiveList(cur => cur === oldN ? newN : cur);
                        }}
                        className="mr-2 ml-0.5 inline-flex items-center justify-center rounded-full p-1 hover:bg-white/10 transition-colors"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bulk action toolbar */}
          {listScopedLeads.length > 0 && (
            <div className="flex items-center justify-between gap-2 flex-wrap rounded-xl px-3 py-2 overflow-hidden"
              style={{ background: selectMode ? "hsla(211,96%,56%,.08)" : "hsla(215,35%,10%,.6)", border: "1px solid hsla(211,96%,60%,.12)" }}>
              <p className="text-xs text-muted-foreground">
                {selectMode ? `${selectedIds.size} selected` : `${listScopedLeads.length} lead${listScopedLeads.length !== 1 ? "s" : ""} in ${activeList === "__all__" ? "all lists" : `"${activeList}"`}`}
              </p>
              <div className="flex items-center gap-2 w-full sm:w-auto min-w-0 overflow-x-auto scrollbar-none [&>button]:shrink-0 -mx-1 px-1 py-0.5" style={{ WebkitOverflowScrolling: "touch" }}>
                {selectMode ? (
                  <>
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setSelectMode(false); setSelectedIds(new Set()); }}>Cancel</Button>
                    <Button size="sm" variant="destructive" className="h-7 text-xs" disabled={selectedIds.size === 0} onClick={handleBulkDelete}>
                      <Trash2 className="h-3 w-3 mr-1" /> Delete Selected
                    </Button>
                  </>
                ) : (
                  <>
                    {/* Dec 31 2026: checking a prospect's online booking system is NewLight's own sales step, not a firm's. */}
                    {bookingCheckTargets.length > 0 && !getAccountScope() && (
                      <Button size="sm" variant="outline" className="h-7 text-xs" disabled={bookingChecking} onClick={runBookingCheck}>
                        <CalendarCheck className="h-3 w-3 mr-1" />
                        {bookingChecking ? "Checking booking systems…" : `Verify booking systems (${Math.min(bookingCheckTargets.length, 100)})`}
                      </Button>
                    )}

                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setSelectMode(true)}>Select</Button>
                    <Button size="sm" variant="outline" className="h-7 text-xs text-destructive border-destructive/40 hover:bg-destructive/10 hover:text-destructive" onClick={handleDeleteAllInList}>
                      <Trash2 className="h-3 w-3 mr-1" />
                      {activeList === "__all__" ? "Delete All" : `Delete list (${listScopedLeads.length})`}
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Filters + Search */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex gap-1 flex-wrap">
              {FILTER_TABS.filter(t => !(getAccountScope() && t.key === "no_booking")).map(t => (
                <button key={t.key} onClick={() => setFilter(t.key)}
                  className="px-3 py-1.5 rounded-full text-xs font-medium transition-colors"
                  style={{ background: filter === t.key ? "hsl(211,96%,56%)" : "hsla(211,96%,60%,.08)", color: filter === t.key ? "#fff" : "hsl(211,96%,56%)" }}>
                  {t.label}
                </button>
              ))}
              <button
                onClick={() => setFilter(filter === "unattended" ? "all" : "unattended")}
                className="px-3 py-1.5 rounded-full text-xs font-medium transition-colors"
                style={filter === "unattended"
                  ? { background: "hsl(0,72%,50%)", color: "#fff" }
                  : { background: "hsla(0,72%,50%,.10)", color: "hsl(0,72%,66%)", border: "1px solid hsla(0,72%,50%,.35)" }}>
                Unattended{leads.filter(l => !!l.unattended_since).length > 0 ? ` (${leads.filter(l => !!l.unattended_since).length})` : ""}
              </button>
            </div>
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search leads..." className="pl-9 h-8 text-sm" />
            </div>
          </div>

          {/* Lead cards */}
          {loading ? (
            <p className="text-sm text-muted-foreground text-center py-12">Loading...</p>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16"><p className="text-muted-foreground">{getAccountScope()?.firmType === "recruiter" ? "No leads yet. Your daily leads land here each morning, or add one with Add Lead." : getAccountScope() ? "No leads yet. Add a lead or import a list." : "No leads yet. Add your first lead or import from Claude."}</p></div>
          ) : (
            <div className="space-y-2">
              {filtered.slice(0, shown).map(lead => {
                const cfg = STATUS_CFG[lead.status] || STATUS_CFG.new_lead;
                const stage = STAGE_BY_KEY[derivePipelineStage(lead)];
                const history = lead.outcome_history || [];
                const expanded = expandedId === lead.id;
                return (
                  <div
                    key={lead.id}
                    onClick={selectMode ? () => toggleSelect(lead.id) : () => setProfileLeadId(lead.id)}
                    role="button"
                    aria-pressed={selectMode ? selectedIds.has(lead.id) : undefined}
                    className={`rounded-2xl overflow-hidden transition-all cursor-pointer active:scale-[0.99]`}
                    style={{
                      background: selectMode && selectedIds.has(lead.id) ? "hsla(211,96%,56%,.12)" : "hsla(215,35%,10%,.8)",
                      border: `1px solid ${selectMode && selectedIds.has(lead.id) ? "hsl(211,96%,56%)" : "hsla(211,96%,60%,.12)"}`,
                    }}
                  >
                    <div className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      {selectMode && (
                        <div className="flex-shrink-0 h-5 w-5 rounded-md inline-flex items-center justify-center"
                          style={{
                            background: selectedIds.has(lead.id) ? "hsl(211,96%,56%)" : "transparent",
                            border: `1.5px solid ${selectedIds.has(lead.id) ? "hsl(211,96%,56%)" : "hsla(211,96%,60%,.4)"}`,
                          }}>
                          {selectedIds.has(lead.id) && <CheckCircle2 className="h-3.5 w-3.5 text-white" />}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-foreground truncate">{lead.business_name}</span>
                          {lead.niche && (
                            <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
                              style={{ background: "hsla(262,80%,65%,.14)", color: "hsl(262,80%,78%)" }}
                              title="Firm type — copied from the SEC Focus classification at import">
                              {lead.niche}
                            </span>
                          )}
                          <span title={canOverrideStage ? undefined : "Stage changes automatically when the next form is filled out"}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild disabled={!canOverrideStage}>
                              <button
                                onClick={(e) => e.stopPropagation()}
                                disabled={!canOverrideStage}
                                title={canOverrideStage ? "Tap to change pipeline stage" : "Stage changes automatically when the next form is filled out"}
                                className="rounded-full px-2.5 py-0.5 text-[10px] font-bold inline-flex items-center gap-1 transition-opacity hover:opacity-80"
                                style={{ background: stage.bg, color: stage.text, border: `1px solid ${stage.border}` }}
                              >
                                {stage.label}
                                <ChevronDown className="h-3 w-3" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" onClick={(e) => e.stopPropagation()}>
                              {PIPELINE_STAGES.map(s => (
                                <DropdownMenuItem key={s.key} onClick={() => handleChangeStage(lead, s.key)}>
                                  <span className="h-2 w-2 rounded-full mr-2" style={{ background: s.bar }} />
                                  <div className="flex flex-col">
                                    <span className="text-xs font-medium">{s.label}</span>
                                    <span className="text-[10px] text-muted-foreground">{s.description}</span>
                                  </div>
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                          </span>
                          <span className="rounded-full px-2 py-0.5 text-[9px] font-medium" style={{ background: cfg.bg, color: cfg.text }}>{cfg.label}</span>
                          {lead.unattended_since && (
                            <span className="rounded-full px-2 py-0.5 text-[9px] font-bold"
                              title="No-show — auto-reverts 72 hours after the missed meeting"
                              style={{ background: "hsla(0,72%,50%,.16)", color: "hsl(0,72%,68%)", border: "1px solid hsla(0,72%,50%,.4)" }}>
                              Unattended · {unattendedHoursLeft(lead.unattended_since)}h left
                            </span>
                          )}
                        </div>
                        {(journeyByLead.get(lead.id)?.meetings ?? 0) > 0 && (
                          <div className="mt-1"><JourneyCompact journey={journeyByLead.get(lead.id)!} /></div>
                        )}
                        {(() => {
                          const m = overdueMeetingByLead[lead.id] || latestMeetingByLead[lead.id];
                          const leadOutcomes = outcomesByLead[lead.id] || [];
                          if (m && OUTCOME_KINDS.includes((m.meeting_kind || "") as any)) {
                            const hasOutcome = leadOutcomes.some(o => o.event_id === m.id && o.meeting_kind !== "pay_sign");
                            if (needsOutcome(m, hasOutcome)) {
                              return (
                                <div onClick={(e) => e.stopPropagation()}
                                  className="mt-2 flex flex-wrap items-center gap-2 rounded-lg px-2.5 py-1.5"
                                  style={{ background: "hsla(0,72%,50%,.08)", border: "1px solid hsla(0,72%,50%,.35)" }}>
                                  <span className="rounded-full px-2 py-0.5 text-[9px] font-bold"
                                    style={{ background: "hsla(0,72%,50%,.16)", color: "hsl(0,72%,68%)", border: "1px solid hsla(0,72%,50%,.4)" }}>
                                    Outcome needed
                                  </span>
                                  <span className="text-[11px] text-muted-foreground">
                                    {new Date(m.starts_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                                  </span>
                                  <Button size="sm" className="h-6 text-[11px] px-2" onClick={() => setOutcomeLeadSheet(lead)}>Log meeting outcome</Button>
                                </div>
                              );
                            }
                          }
                          if (leadOutcomes[0]) {
                            return (
                              <p className="mt-1.5 text-[11px] text-muted-foreground">{formatOutcomeSummary(leadOutcomes[0])}</p>
                            );
                          }
                          if (m && m.meeting_kind) return null;
                          const st = derivePipelineStage(lead);
                          const needsAttendance = !!m && (st === "warm" || st === "hot" || st === "won")
                            && m.attendance === "pending"
                            && new Date(m.starts_at).getTime() < Date.now()
                            && !lead.unattended_since;
                          if (!needsAttendance) return null;
                          return (
                            <div onClick={(e) => e.stopPropagation()}
                              className="mt-2 flex flex-wrap items-center gap-2 rounded-lg px-2.5 py-1.5"
                              style={{ background: "hsla(43,96%,55%,.08)", border: "1px solid hsla(43,96%,55%,.3)" }}>
                              <span className="text-[11px]" style={{ color: "hsl(43,96%,72%)" }}>
                                Meeting on {new Date(m!.starts_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} — did it happen?
                              </span>
                              <Button size="sm" className="h-6 text-[11px] px-2 bg-[hsl(142,72%,38%)] hover:bg-[hsl(142,72%,32%)]"
                                onClick={() => markAttendance(lead, true)}>Attended</Button>
                              <Button size="sm" variant="outline" className="h-6 text-[11px] px-2 text-destructive border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                                onClick={() => markAttendance(lead, false)}>No-Show</Button>
                            </div>
                          );
                        })()}
                        {lead.owner_name && <p className="text-sm text-muted-foreground">{lead.owner_name}</p>}
                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                          {getLeadPhones(lead).map((p) => {
                            const isOwner = p.kind === "owner_direct" || p.kind === "legacy_owner";
                            const isFrontDesk = p.kind === "front_desk" || p.kind === "legacy_front_desk";
                            return (
                              <span key={p.kind + p.number} className="inline-flex items-center gap-1">
                                <a href={`tel:${p.number}`} onClick={e => {
                                  e.stopPropagation();
                                  const block = callingHoursBlock((lead as any).state);
                                  if (block) { e.preventDefault(); toast({ title: "Can't call right now", description: block, variant: "destructive" }); }
                                }} className="text-xs flex items-center gap-1" style={{ color: "hsl(211,96%,56%)" }}><Phone className="h-3 w-3" /> {p.number}</a>
                                {isOwner ? (
                                  <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(142,72%,42%,.15)", color: "hsl(142,72%,42%)" }}>Owner Direct</span>
                                ) : isFrontDesk ? (
                                  <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(0,0%,50%,.15)", color: "hsl(0,0%,65%)" }}>Front Desk</span>
                                ) : (
                                  <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(0,0%,50%,.15)", color: "hsl(0,0%,65%)" }}>Phone</span>
                                )}
                              </span>
                            );
                          })}
                          {(lead.owner_booking_link_send_ready || lead.owner_booking_link) && (
                            <a
                              href={(lead.owner_booking_link_send_ready || lead.owner_booking_link)!.startsWith("http")
                                ? (lead.owner_booking_link_send_ready || lead.owner_booking_link)!
                                : `https://${lead.owner_booking_link_send_ready || lead.owner_booking_link}`}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-xs inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold hover:brightness-110 uppercase tracking-wide"
                              style={{ background: "linear-gradient(135deg, hsla(38,95%,55%,.28), hsla(38,95%,50%,.18))", color: "hsl(38,100%,72%)", border: "1px solid hsla(38,95%,55%,.6)" }}
                              title="Send-ready owner calendar link"
                            >
                              <Calendar className="h-3 w-3" /> Book with Owner
                            </a>
                          )}
                          {lead.booking_link && !(lead.owner_booking_link_send_ready || lead.owner_booking_link) && (
                            <a
                              href={lead.booking_link.startsWith("http") ? lead.booking_link : `https://${lead.booking_link}`}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-xs flex items-center gap-1 rounded-full px-2 py-0.5 font-medium hover:underline"
                              style={(lead.owner_calendar_confirmed ?? lead.booking_link_is_owner) === true
                                ? { background: "hsla(142,72%,42%,.15)", color: "hsl(142,72%,42%)" }
                                : (lead.owner_calendar_confirmed ?? lead.booking_link_is_owner) === false
                                  ? { background: "hsla(211,96%,56%,.12)", color: "hsl(211,96%,56%)", border: "1px dashed hsla(211,96%,60%,.35)" }
                                  : { background: "hsla(211,96%,56%,.12)", color: "hsl(211,96%,56%)" }}
                              title={lead.booking_link}
                            >
                              <Calendar className="h-3 w-3" />
                              {(lead.owner_calendar_confirmed ?? lead.booking_link_is_owner) === true
                                ? "Owner's Calendar"
                                : (lead.owner_calendar_confirmed ?? lead.booking_link_is_owner) === false
                                  ? "Booking Link (not owner)"
                                  : "Booking Link"}
                            </a>
                          )}
                          {lead.dialer_bookable === true && (
                            <span className="text-[10px] rounded-full px-2 py-0.5 font-bold uppercase tracking-wide" title="Platform supports embedded booking from the dialer"
                              style={{ background: "hsla(142,80%,45%,.22)", color: "hsl(142,85%,68%)", border: "1px solid hsla(142,80%,50%,.55)" }}>
                              Dialer-Bookable
                            </span>
                          )}
                          {lead.website ? (
                            <a
                              href={lead.website.startsWith("http") ? lead.website : `https://${lead.website}`}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-xs flex items-center gap-1 hover:underline truncate max-w-[180px]"
                              style={{ color: "hsl(211,96%,56%)" }}
                              title={lead.website}
                            >
                              <ExternalLink className="h-3 w-3 shrink-0" />
                              {lead.website.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "")}
                            </a>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                          {lead.city && <span className="text-xs text-muted-foreground">{lead.city}</span>}
                          <BookingSystemBadge lead={lead} />

                          {!selectMode && (
                            calledLeadIds.has(lead.id) ? (
                              <button
                                onClick={(e) => { e.stopPropagation(); toggleCalled(lead); }}
                                aria-pressed="true"
                                title="Click to mark as not called"
                                className="rounded-full px-2 py-0.5 text-[10px] font-bold flex items-center gap-1 transition-opacity hover:opacity-80"
                                style={{ background: "hsla(142,72%,42%,.15)", color: "hsl(142,72%,42%)" }}
                              >
                                <CheckCircle2 className="h-3 w-3" /> Called
                              </button>
                            ) : (
                              <button
                                onClick={(e) => { e.stopPropagation(); toggleCalled(lead); }}
                                aria-pressed="false"
                                title="Mark as called"
                                className="rounded-full px-2 py-0.5 text-[10px] font-medium flex items-center gap-1 transition-colors hover:text-foreground"
                                style={{ background: "hsla(0,0%,50%,.10)", color: "hsl(0,0%,65%)", border: "1px solid hsla(0,0%,50%,.25)" }}
                              >
                                <span className="h-3 w-3 inline-block rounded-sm border border-current" /> Mark Called
                              </button>
                            )
                          )}
                          {lead.list_name && activeList === "__all__" && (
                            <span className="rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ background: "hsla(211,96%,56%,.08)", color: "hsl(211,96%,56%)" }}>{lead.list_name}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex min-w-0 flex-wrap items-center gap-2 sm:shrink-0">
                        <span className="text-[10px] text-muted-foreground">{new Date(lead.created_at).toLocaleDateString()}</span>
                        {history.length > 0 && (
                          <button onClick={(e) => { e.stopPropagation(); setExpandedId(expanded ? null : lead.id); }} className="text-[10px] flex items-center gap-0.5 text-muted-foreground hover:text-foreground transition-colors">
                            {history.length} log{history.length > 1 ? "s" : ""} {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                          </button>
                        )}
                        {!selectMode && (lead.status === "new_lead" || lead.status === "contacted") && (
                          <Button size="sm" variant="outline" className="text-xs h-7" onClick={(e) => { e.stopPropagation(); setOutcomeLead(lead); }}>Log Outcome</Button>
                        )}
                        {!selectMode && getAccountScope() && <FirmLeadSteps lead={lead as any} onDone={fetchLeads} />}
                        {!getAccountScope() && <>{!selectMode && ( /* Onboarding Prep on every lead — Cold leads can skip Discovery Meeting (1) */
                          <Button
                            size="sm"
                            className="text-xs h-7 bg-[hsl(211,96%,56%)] hover:bg-[hsl(211,96%,48%)]"
                            onClick={(e) => { e.stopPropagation(); navigate(`/employee/close-prep/${lead.id}`); }}
                          >
                            Onboarding Prep
                          </Button>
                        )}
                        {!selectMode && lead.crm_deal_id && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs h-7 border-[hsl(150,70%,50%)]/40 text-[hsl(150,70%,60%)] hover:bg-[hsl(150,70%,50%)]/10"
                            onClick={(e) => { e.stopPropagation(); navigate(`/employee/pay-sign/${lead.crm_deal_id}`); }}
                          >
                            Pay &amp; Sign
                          </Button>
                        )}</>}
                        {!selectMode && !lead.crm_deal_id && !latestMeetingByLead[lead.id]?.meeting_kind && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs h-7"
                            onClick={(e) => { e.stopPropagation(); setExternalLead(lead); }}
                            title="First meeting booked in person, by phone, or on their calendar — counts as Discovery Meeting (1)"
                          >
                            Booked elsewhere
                          </Button>
                        )}
                        {!selectMode && !getAccountScope() && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs h-7"
                            onClick={(e) => { e.stopPropagation(); setNumbersLead(lead); }}
                            title="Discovery numbers — their goal, where they are, and the missed revenue opportunity"
                          >
                            Numbers
                          </Button>
                        )}
                        {!selectMode && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs h-7"
                            onClick={(e) => { e.stopPropagation(); setExtraMeetingLead(lead); }}
                            title="Schedule another meeting with this lead (not a reschedule)"
                          >
                            + Meeting
                          </Button>
                        )}
                        {!selectMode && (
                          <button
                            onClick={(e) => { e.stopPropagation(); setRescheduleLead(lead); }}
                            aria-label={`Reschedule ${lead.business_name}`}
                            className="h-7 w-7 inline-flex items-center justify-center rounded-md transition-colors text-muted-foreground hover:text-[hsl(211,96%,68%)] hover:bg-[hsl(211,96%,56%)]/10"
                          >
                            <Calendar className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {!selectMode && (
                          <button
                            onClick={(e) => { e.stopPropagation(); handleDeleteLead(lead); }}
                            aria-label={`Delete ${lead.business_name}`}
                            className="h-7 w-7 inline-flex items-center justify-center rounded-md transition-colors text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <AnimatePresence>
                      {expanded && history.length > 0 && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                          <div className="px-4 pb-4 space-y-1.5 border-t" style={{ borderColor: "hsla(211,96%,60%,.08)" }}>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide pt-3">Outcome History</p>
                            {history.slice().reverse().map((h, i) => (
                              <div key={i} className="flex items-start gap-2 text-xs">
                                <span className="text-muted-foreground whitespace-nowrap">{new Date(h.timestamp).toLocaleDateString()} {new Date(h.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                                <span className="text-foreground font-medium">{h.label}</span>
                                {h.note && <span className="text-muted-foreground italic">— {h.note}</span>}
                              </div>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    {!selectMode && (
                      <div className="px-4 pb-3 -mt-1" onClick={(e) => e.stopPropagation()}>
                        <LeadNotesField leadId={lead.id} userId={user?.id || ""} initial={lead.notes || ""} />
                      </div>
                    )}
                  </div>
                );
              })}
              {filtered.length > shown && (
                <div className="flex flex-col items-center gap-1 pt-2">
                  <Button variant="outline" size="sm" onClick={() => setShown(n => n + PAGE)}>
                    Show {Math.min(PAGE, filtered.length - shown)} more
                  </Button>
                  <span className="text-[11px] text-muted-foreground">Showing {shown} of {filtered.length} · search to find a lead faster</span>
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <ObjectionDashboard userId={user?.id} />
      )}

      {/* Modals */}
      <ImportModal open={showImport} onClose={() => setShowImport(false)} onImport={handleImport} existingLists={existingListsByRecency} />
      <AddLeadModal open={showAdd} onClose={() => setShowAdd(false)} onSave={handleAddLead} />
      <OutcomeSheet lead={outcomeLead} onClose={() => setOutcomeLead(null)} onSaveOutcome={handleSaveOutcome} onSaveObjection={handleSaveObjection} />
      <ScheduleExtraMeetingDialog
        lead={extraMeetingLead ? {
          id: extraMeetingLead.id,
          client_id: extraMeetingLead.client_id,
          business_name: extraMeetingLead.business_name,
          owner_name: extraMeetingLead.owner_name,
          phone: extraMeetingLead.owner_direct_phone || extraMeetingLead.phone || extraMeetingLead.front_desk_phone,
          email: (extraMeetingLead as any).email ?? null,
        } : null}
        onClose={() => setExtraMeetingLead(null)}
        onScheduled={() => refreshLead(extraMeetingLead?.id)}
      />
      <DiscoveryNumbersDialog
        lead={numbersLead ? { id: numbersLead.id, business_name: numbersLead.business_name } : null}
        onClose={() => setNumbersLead(null)}
      />
      <LogExternalMeetingDialog
        open={!!externalLead}
        lead={externalLead ? {
          id: externalLead.id,
          business_name: externalLead.business_name,
          owner_name: externalLead.owner_name,
          email: (externalLead as any).email ?? null,
          phone: externalLead.owner_direct_phone || externalLead.phone || externalLead.front_desk_phone,
        } : null}
        onClose={() => setExternalLead(null)}
        onLogged={() => refreshLead(externalLead?.id)}
      />
      <RescheduleModal
        lead={rescheduleLead}
        meeting={rescheduleLead ? latestMeetingByLead[rescheduleLead.id] : undefined}
        onClose={() => setRescheduleLead(null)}
        onConfirm={handleReschedule}
        onCancelMeeting={handleCancelMeeting}
      />
      <MeetingOutcomeSheet
        event={outcomeLeadSheet && (overdueMeetingByLead[outcomeLeadSheet.id] || latestMeetingByLead[outcomeLeadSheet.id])
          ? (() => { const sm = overdueMeetingByLead[outcomeLeadSheet.id] || latestMeetingByLead[outcomeLeadSheet.id]; return { ...sm, meeting_kind: sm.meeting_kind ?? null, attempt_number: sm.attempt_number ?? null, lead_id: outcomeLeadSheet.id }; })()
          : null}
        lead={outcomeLeadSheet}
        onCancel={() => setOutcomeLeadSheet(null)}
        onDone={() => { const id = outcomeLeadSheet?.id; setOutcomeLeadSheet(null); refreshLead(id); }}
      />
      <MeetingOutcomeSheet
        mode="cancel"
        event={cancelLeadSheet && latestMeetingByLead[cancelLeadSheet.id]
          ? { ...latestMeetingByLead[cancelLeadSheet.id], meeting_kind: latestMeetingByLead[cancelLeadSheet.id].meeting_kind ?? null, attempt_number: latestMeetingByLead[cancelLeadSheet.id].attempt_number ?? null, lead_id: cancelLeadSheet.id }
          : null}
        lead={cancelLeadSheet}
        onCancel={() => setCancelLeadSheet(null)}
        onDone={() => { const id = cancelLeadSheet?.id; setCancelLeadSheet(null); refreshLead(id); }}
      />
      <CustomerProfilePanel
        open={!!profileLeadId}
        onOpenChange={(v) => { if (!v) setProfileLeadId(null); }}
        leadId={profileLeadId}
        onUpdated={() => refreshLead(profileLeadId)}
      />

      <AlertDialog
        open={!!confirmState}
        onOpenChange={(o) => { if (!o) { confirmState?.resolve(false); setConfirmState(null); } }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmState?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmState?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { confirmState?.resolve(false); setConfirmState(null); }}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { confirmState?.resolve(true); setConfirmState(null); }}
            >
              {confirmState?.confirmLabel || "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>

  );
}

/* ═══════════════════════════════════════════════ */
/* Inline notes field with auto-save on blur       */
/* ═══════════════════════════════════════════════ */
function LeadNotesField({ leadId, userId, initial }: { leadId: string; userId: string; initial: string }) {
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [baseline, setBaseline] = useState(initial);
  useEffect(() => { setValue(initial); setBaseline(initial); }, [initial, leadId]);

  const save = async () => {
    if (!userId || value === baseline) return;
    setSaving(true);
    const { error } = await (supabase as any).from("nl_bdr_leads")
      .update({ notes: value }).eq("id", leadId).eq("user_id", userId);
    setSaving(false);
    if (error) {
      toast({ title: "Couldn't save notes", description: error.message, variant: "destructive" });
      return;
    }
    setBaseline(value);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1200);
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Call notes</span>
        {saving ? (
          <span className="text-[10px] text-muted-foreground">Saving…</span>
        ) : savedFlash ? (
          <span className="text-[10px]" style={{ color: "hsl(142,72%,42%)" }}>Saved ✓</span>
        ) : null}
      </div>
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        placeholder="Add notes from this call…"
        className="min-h-[44px] text-xs resize-y bg-background/40"
      />
    </div>
  );
}

/* ═══════════════════════════════════════════════ */
/* Outcome Bottom Sheet (with objection prompt)    */
/* ═══════════════════════════════════════════════ */
function OutcomeSheet({ lead, onClose, onSaveOutcome, onSaveObjection }: {
  lead: BdrLead | null;
  onClose: () => void;
  onSaveOutcome: (o: OutcomeDef, note: string) => Promise<{ promptObjection: boolean; lead: BdrLead; outcomeLabel: string }>;
  onSaveObjection: (leadId: string, businessName: string, outcomeLabel: string, category: string | null) => Promise<void>;
}) {
  const [selected, setSelected] = useState<OutcomeDef | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [objectionPhase, setObjectionPhase] = useState(false);
  const [pendingLead, setPendingLead] = useState<{ id: string; name: string; outcomeLabel: string } | null>(null);

  useEffect(() => { if (!lead) { setSelected(null); setNote(""); setObjectionPhase(false); setPendingLead(null); } }, [lead]);

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    const result = await onSaveOutcome(selected, note.trim());
    setSaving(false);
    if (result.promptObjection) {
      setPendingLead({ id: result.lead.id, name: result.lead.business_name, outcomeLabel: result.outcomeLabel });
      setObjectionPhase(true);
    }
  };

  const groups: OutcomeGroup[] = ["positive", "followup", "closed"];

  return (
    <Dialog open={!!lead} onOpenChange={() => onClose()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto p-0">
        {!objectionPhase ? (
          <>
            <div className="p-5 pb-0">
              <DialogHeader>
                <DialogTitle>What happened?</DialogTitle>
                <DialogDescription>{lead?.business_name}</DialogDescription>
              </DialogHeader>
            </div>
            <div className="px-5 pb-5 space-y-4">
              {!selected ? (
                groups.map(g => {
                  const items = OUTCOMES.filter(o => o.group === g);
                  const colors = GROUP_COLORS[g];
                  return (
                    <div key={g}>
                      <p className="text-[10px] uppercase tracking-widest font-bold mb-2" style={{ color: colors.accent }}>{GROUP_LABELS[g]}</p>
                      <div className="space-y-1.5">
                        {items.map(o => (
                          <button key={o.label} onClick={() => setSelected(o)}
                            className="w-full text-left rounded-xl px-4 py-3.5 text-sm font-medium transition-all active:scale-[0.98]"
                            style={{ background: colors.bg, border: `1px solid ${colors.border}`, color: "var(--foreground)" }}>
                            {o.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="space-y-4 pt-2">
                  <div className="rounded-xl px-4 py-3 text-sm font-medium"
                    style={{ background: GROUP_COLORS[selected.group].bg, border: `1px solid ${GROUP_COLORS[selected.group].border}`, color: GROUP_COLORS[selected.group].accent }}>
                    {selected.label}
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Add a note (optional)</label>
                    <Textarea value={note} onChange={e => setNote(e.target.value)} rows={3} className="mt-1" placeholder="What happened on this visit..." />
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setSelected(null)} className="flex-shrink-0">Back</Button>
                    <Button onClick={save} disabled={saving} className="flex-1">{saving ? "Saving..." : "Save Outcome"}</Button>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          /* ── objection prompt ── */
          <div className="p-5 space-y-4">
            <DialogHeader>
              <DialogTitle>What objection came up?</DialogTitle>
              <DialogDescription>This helps you track what to work on</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              {OBJECTION_CATEGORIES.map(cat => (
                <button key={cat.key}
                  onClick={() => pendingLead && onSaveObjection(pendingLead.id, pendingLead.name, pendingLead.outcomeLabel, cat.key)}
                  className="w-full text-left rounded-xl px-4 py-3.5 text-sm font-medium transition-all active:scale-[0.98]"
                  style={{ background: "hsla(211,96%,56%,.06)", border: "1px solid hsla(211,96%,60%,.15)", color: "var(--foreground)" }}>
                  {cat.label}
                </button>
              ))}
            </div>
            <button onClick={() => pendingLead && onSaveObjection(pendingLead.id, pendingLead.name, pendingLead.outcomeLabel, null)}
              className="w-full text-center text-xs text-muted-foreground hover:text-foreground transition-colors py-2">
              Skip
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ═══════════════════════════════════════════════ */
/* Objection Dashboard Tab                         */
/* ═══════════════════════════════════════════════ */
function ObjectionDashboard({ userId }: { userId?: string }) {
  const navigate = useNavigate();
  const [objections, setObjections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) return;
    (async () => {
      const { data } = await (supabase as any).from("nl_bdr_objections")
        .select("*").eq("user_id", userId).order("created_at", { ascending: false });
      setObjections(data || []);
      setLoading(false);
    })();
  }, [userId]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    OBJECTION_CATEGORIES.forEach(c => { map[c.key] = 0; });
    objections.forEach(o => { map[o.objection_category] = (map[o.objection_category] || 0) + 1; });
    return map;
  }, [objections]);

  const total = objections.length;
  const maxCount = Math.max(1, ...Object.values(counts));
  const topCategory = OBJECTION_CATEGORIES.reduce((best, cat) => counts[cat.key] > (counts[best.key] || 0) ? cat : best, OBJECTION_CATEGORIES[0]);

  const now = new Date();
  const weekStart = new Date(now); weekStart.setDate(now.getDate() - now.getDay());
  const lastWeekStart = new Date(weekStart); lastWeekStart.setDate(lastWeekStart.getDate() - 7);
  const thisWeek = objections.filter(o => new Date(o.created_at) >= weekStart).length;
  const lastWeek = objections.filter(o => { const d = new Date(o.created_at); return d >= lastWeekStart && d < weekStart; }).length;

  if (loading) return <p className="text-sm text-muted-foreground text-center py-12">Loading...</p>;

  return (
    <div className="space-y-5">
      {/* Stats cards */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Total Logged", value: total },
          { label: "Most Common", value: total > 0 ? topCategory.key.replace("_", " ") : "—" },
          { label: "This Week / Last", value: `${thisWeek} / ${lastWeek}` },
        ].map(s => (
          <div key={s.label} className="rounded-2xl p-3 text-center" style={{ background: "hsla(215,35%,10%,.8)", border: "1px solid hsla(211,96%,60%,.12)" }}>
            <p className="text-lg font-bold text-foreground truncate">{s.value}</p>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wide">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Bar chart */}
      {total === 0 ? (
        <div className="text-center py-12"><p className="text-muted-foreground">No objections logged yet. They'll show up here as you log outcomes.</p></div>
      ) : (
        <div className="space-y-2">
          {OBJECTION_CATEGORIES.map(cat => {
            const count = counts[cat.key] || 0;
            const pct = total ? Math.round((count / total) * 100) : 0;
            const barWidth = Math.max(2, (count / maxCount) * 100);
            return (
              <div key={cat.key} className="rounded-xl p-3" style={{ background: "hsla(215,35%,10%,.8)", border: "1px solid hsla(211,96%,60%,.08)" }}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-foreground">{cat.key.replace("_", " ")}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground">{count} ({pct}%)</span>
                    {count > 0 && (
                      <button onClick={() => navigate(`/employee/training`)}
                        className="text-[10px] font-medium flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors"
                        style={{ color: "hsl(211,96%,56%)", background: "hsla(211,96%,56%,.08)" }}>
                        <BookOpen className="h-3 w-3" /> Ch {cat.chapter}
                      </button>
                    )}
                  </div>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: "hsla(211,96%,56%,.08)" }}>
                  <div className="h-full rounded-full transition-all duration-500" style={{ width: `${barWidth}%`, background: "hsl(211,96%,56%)" }} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {total > 0 && (
        <div className="rounded-2xl p-4 text-center" style={{ background: "hsla(211,96%,56%,.06)", border: "1px solid hsla(211,96%,60%,.12)" }}>
          <p className="text-sm text-muted-foreground">
            Your most common objection is <span className="font-bold" style={{ color: "hsl(211,96%,56%)" }}>{topCategory.key.replace("_", " ")}</span>.
            {" "}Tap <span style={{ color: "hsl(211,96%,56%)" }}>Ch {topCategory.chapter}</span> above to go work on it.
          </p>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════ */
/* Import Modal                                    */
/* ═══════════════════════════════════════════════ */
function parseDelimitedLine(line: string, delim: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++; // skip the escaped quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delim && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function ImportModal({ open, onClose, onImport, existingLists }: { open: boolean; onClose: () => void; onImport: (rows: any[], listName: string) => void; existingLists: string[] }) {
  const [raw, setRaw] = useState("");
  const [listName, setListName] = useState("");
  const [listMode, setListMode] = useState<"existing" | "new">("new");
  const [parsed, setParsed] = useState<any[]>([]);
  const [checked, setChecked] = useState<boolean[]>([]);
  const [skippedCount, setSkippedCount] = useState(0);

  useEffect(() => {
    if (!open) { setRaw(""); setParsed([]); setChecked([]); setSkippedCount(0); return; }
    if (existingLists.length > 0) {
      setListMode("existing");
      setListName(existingLists[0]);
    } else {
      setListMode("new");
      setListName("");
    }
  }, [open, existingLists]);

  const parse = () => {
    // Extract "RAPPORT NOTES" addendum section (V17) before splitting the table.
    // Pattern: a header line matching /^rapport notes/i, followed by lines of
    // "Business Name: fact, source: where." — terminated by blank line or EOF.
    const rapportMap: Record<string, string> = {};
    const rapportHeaderRe = /^\s*rapport\s+notes\s*:?\s*$/i;
    const rawLinesForRapport = raw.split("\n");
    for (let i = 0; i < rawLinesForRapport.length; i++) {
      if (rapportHeaderRe.test(rawLinesForRapport[i])) {
        for (let j = i + 1; j < rawLinesForRapport.length; j++) {
          const line = rawLinesForRapport[j].trim();
          if (!line) break;
          if (/^(confidence\s+flag|session[-\s]?cap|━|---|===)/i.test(line)) break;
          const colon = line.indexOf(":");
          if (colon <= 0) continue;
          const name = line.slice(0, colon).trim().toLowerCase();
          const rest = line.slice(colon + 1).trim().replace(/^[-–—]\s*/, "");
          if (name && rest) rapportMap[name] = rest;
        }
        break;
      }
    }

    const linesRaw = raw.trim().split("\n").map(l => l.trim()).filter(Boolean);
    if (!linesRaw.length) return;

    // Detect delimiter from first line
    const first = linesRaw[0];
    const delim = first.includes("|") ? "|" : first.includes("\t") ? "\t" : ",";

    // Split all lines with RFC 4180-style quote awareness so delimiters inside
    // double-quoted fields (e.g. "502 State St, Santa Barbara, CA") do not
    // break the row. Escaped "" inside a quoted field becomes a single ".
    const allRows = linesRaw.map(l => parseDelimitedLine(l, delim));

    // Locate a header row (any of the first 3 rows containing "business name")
    let headerIdx = -1;
    for (let i = 0; i < Math.min(3, allRows.length); i++) {
      const joined = allRows[i].join(" ").toLowerCase();
      if (/business[\s_-]*name/.test(joined) || allRows[i].some((c) => /^(company|firm)( name)?$/i.test(c.trim()))) { headerIdx = i; break; }
    }

    // Column indices — -1 means "not present in this header"
    let biIdx = 0, owIdx = 1, phIdx = 2, ptIdx = -1, webIdx = 3,
        fdpIdx = -1,    // NEW V17.1 "Front Desk Phone"
        odpIdx = -1,    // NEW V17.1 "Owner Direct Phone"
        bkIdx = -1,     // legacy "Booking System" (platform name in old prompt)
        bseIdx = -1,    // "Booking System Exists" (Yes/No)
        bmIdx = -1,     // "Booking Methods" (pipe-separated detection route codes)

        bpIdx = -1,     // "Booking Platform" (name)
        blIdx = -1,
        bloIdx = -1,    // legacy V13 "Booking Link is Owner"
        occIdx = -1,    // V16 "Owner's Calendar Confirmed"
        oblIdx = -1,    // legacy V13 "Owner Booking Link"
        oblsrIdx = -1,  // V16 "Owner Booking Link (Send-Ready)"
        swIdx = -1, dbIdx = -1, mbIdx = -1, crdIdx = -1, cityIdx = -1,
        nicheIdx = -1, notesIdx = -1, lnIdx = -1;
    let expectedCols = -1;
    let dataRows: string[][];

    if (headerIdx >= 0) {
      const header = allRows[headerIdx].map(c => c.toLowerCase());
      expectedCols = header.length;
      biIdx = owIdx = phIdx = webIdx = -1;
      header.forEach((c, i) => {
        if (/business[\s_-]*name|^(company|firm)( name)?$/.test(c)) biIdx = i;
        else if (/owner[\s_-]*name|^(full[\s_-]*)?name$|^contact( name)?$/.test(c)) owIdx = i;
        else if (/front[\s_-]*desk[\s_-]*phone/.test(c)) fdpIdx = i;
        else if (/owner[\s_-]*direct[\s_-]*phone/.test(c)) odpIdx = i;
        else if (/phone[\s_-]*type|number[\s_-]*type/.test(c)) ptIdx = i;
        else if (/^phone$|^phone[\s_-]|[\s_-]phone$/.test(c)) phIdx = i;
        else if (/website|url|site/.test(c)) webIdx = i;
        else if (/owner.?s?[\s_-]*calendar[\s_-]*confirmed/.test(c)) occIdx = i;
        else if (/booking[\s_-]*link[\s_-]*is[\s_-]*owner/.test(c)) bloIdx = i;
        else if (/owner[\s_-]*booking[\s_-]*link[\s_-]*\(?[\s_-]*send.?ready/.test(c)) oblsrIdx = i;
        else if (/owner[\s_-]*booking[\s_-]*link/.test(c)) oblIdx = i;
        else if (/self.?booking[\s_-]*widget/.test(c)) swIdx = i;
        else if (/dialer.?bookable/.test(c)) dbIdx = i;
        else if (/booking[\s_-]*link/.test(c)) blIdx = i;
        else if (/booking[\s_-]*(system[\s_-]*)?methods?|detection[\s_-]*methods?/.test(c)) bmIdx = i;
        else if (/booking[\s_-]*system[\s_-]*exists/.test(c)) bseIdx = i;
        else if (/booking[\s_-]*platform/.test(c)) bpIdx = i;
        else if (/booking[\s_-]*system/.test(c)) bkIdx = i;

        else if (/meeting[\s_-]*booked/.test(c)) mbIdx = i;
        else if (/^crd$|crd[\s_-]*(number|#|no\.?)/.test(c)) crdIdx = i;
        else if (/^city$|city[\s_-]*\/?[\s_-]*state|location/.test(c)) cityIdx = i;
        else if (/niche|category|industry/.test(c)) nicheIdx = i;
        else if (/list[\s_-]*name|^list$/.test(c)) lnIdx = i;
        else if (/note/.test(c)) notesIdx = i;
      });
      dataRows = allRows.slice(headerIdx + 1);
      // Drop separator rows like "---|---|---"
      dataRows = dataRows.filter(r => !r.every(c => /^-{2,}$/.test(c) || c === ""));
    } else {
      dataRows = allRows;
      expectedCols = allRows[0].length;
    }

    // Skip trailing lines that don't match the expected column count
    // (e.g., "Confidence flag: ..." lines that follow the table) and track how many
    let malformedSkipped = 0;
    if (expectedCols > 1) {
      const before = dataRows.length;
      dataRows = dataRows.filter(r => r.length === expectedCols);
      malformedSkipped = before - dataRows.length;
    }

    // Tri-state: true=Yes, false=No, null=N/A/blank. Callers that need bool-only
    // fall back to null.
    const parseYesNoNA = (v: string): boolean | null => {
      const s = (v || "").trim().toLowerCase();
      if (!s || s === "n/a" || s === "na" || s === "-" || s === "—") return null;
      if (/^(y|yes|true|✓)$/.test(s)) return true;
      if (/^(n|no|false)$/.test(s)) return false;
      return null;
    };
    const parsePhoneType = (v: string): string | null => {
      const s = (v || "").trim().toLowerCase();
      if (!s) return null;
      if (/owner|personal|cell|mobile|direct/.test(s)) return "owner";
      if (/front|desk|reception|main/.test(s)) return "front_desk";
      return "front_desk";
    };
    // CSV cells may arrive wrapped in quotes ("Main St, Suite 2")
    const unquote = (v: string): string =>
      (v || "").trim().replace(/^"(.*)"$/s, "$1").replace(/""/g, '"').trim();

    // Legacy path: "Booking System" column held the platform name OR "No"
    const parseLegacyBookingSystem = (v: string): { platform: string | null; has: boolean } => {
      const s = (v || "").trim();
      if (!s || /^no$/i.test(s) || s === "-" || s === "—") return { platform: null, has: false };
      return { platform: s, has: true };
    };
    const parsePlatformName = (v: string): string | null => {
      const s = (v || "").trim();
      if (!s || /^no$/i.test(s) || s === "-" || s === "—" || /^n\/a$/i.test(s)) return null;
      return s;
    };
    const cleanLink = (v: string): string | null => {
      const s = (v || "").trim();
      if (!s || s === "-" || s === "—" || /^n\/a$/i.test(s) || /^blank$/i.test(s)) return null;
      return s;
    };

    const result = dataRows
      .filter(r => biIdx >= 0 && r[biIdx]?.trim())
      .map(r => {
        // V16 prefers separate "Booking System Exists" (Yes/No) + "Booking Platform" name
        let booking_system_exists: boolean | null;
        let has_booking_system: boolean | null;
        let booking_platform: string | null;
        if (bseIdx >= 0 || bpIdx >= 0) {
          const yes = bseIdx >= 0 ? parseYesNoNA(r[bseIdx] || "") : null;
          booking_platform = bpIdx >= 0 ? parsePlatformName(r[bpIdx] || "") : null;
          booking_system_exists = yes !== null ? yes : (booking_platform != null ? true : null);
          has_booking_system = booking_system_exists;
        } else {
          const bk = parseLegacyBookingSystem(bkIdx >= 0 ? r[bkIdx] : "");
          booking_platform = bk.platform;
          has_booking_system = bk.has;
          booking_system_exists = bk.has;
        }
        // Owner's Calendar Confirmed (V16) vs Booking Link is Owner (V13 legacy)
        // Yes = confirmed owner calendar; No = system exists but not owner's;
        // null = N/A (no system) or missing column
        const owner_calendar_confirmed = occIdx >= 0
          ? parseYesNoNA(r[occIdx] || "")
          : (bloIdx >= 0 ? parseYesNoNA(r[bloIdx] || "") : null);
        // Send-ready is the V16 rep-ready deep link; legacy owner_booking_link is fallback
        const owner_booking_link_send_ready = oblsrIdx >= 0
          ? cleanLink(r[oblsrIdx] || "")
          : (oblIdx >= 0 ? cleanLink(r[oblIdx] || "") : null);
        const owner_booking_link = oblIdx >= 0
          ? cleanLink(r[oblIdx] || "")
          : owner_booking_link_send_ready;

        // New V17.1 dual-phone columns take precedence when present. If only
        // the legacy "Phone"+"Phone Type" pair is in the header, map the
        // single phone into whichever new-format slot matches its type — that
        // way legacy pastes still get normalized into the new schema.
        const legacyPhone = phIdx >= 0 ? (r[phIdx]?.trim() || "") : "";
        const legacyPhoneType = ptIdx >= 0 ? parsePhoneType(r[ptIdx] || "") : null;
        const newFrontDesk = fdpIdx >= 0 ? (r[fdpIdx]?.trim() || "") : "";
        const newOwnerDirect = odpIdx >= 0 ? extractPhoneNumber(r[odpIdx]) : "";
        const hasNewCols = fdpIdx >= 0 || odpIdx >= 0;
        const front_desk_phone = hasNewCols
          ? (newFrontDesk || null)
          : (legacyPhoneType === "front_desk" ? (legacyPhone || null) : null);
        const owner_direct_phone = hasNewCols
          ? (newOwnerDirect || null)
          : (legacyPhoneType === "owner" ? (legacyPhone || null) : null);

        return {
          business_name: r[biIdx]?.trim() || "",
          owner_name: owIdx >= 0 ? (r[owIdx]?.trim() || "") : "",
          front_desk_phone,
          owner_direct_phone,
          // Legacy-shape fields kept only for the fallback branch in handleImport
          // (used when neither new column produced a value).
          phone: hasNewCols ? "" : legacyPhone,
          phone_type: hasNewCols ? null : legacyPhoneType,
          website: webIdx >= 0 ? (r[webIdx]?.trim() || "") : "",
          booking_platform,
          booking_system_platform: booking_platform,
          booking_system_methods: bmIdx >= 0
            ? (r[bmIdx] || "").split(/[|,;]/).map(s => s.trim().toLowerCase().replace(/\s+/g, "_")).filter(Boolean)
            : [],
          has_booking_system,
          booking_system_exists,

          booking_link: blIdx >= 0 ? cleanLink(r[blIdx] || "") : null,
          booking_link_is_owner: owner_calendar_confirmed, // kept in sync w/ V16
          owner_calendar_confirmed,
          owner_booking_link,
          owner_booking_link_send_ready,
          self_booking_widget_non_owner: swIdx >= 0 ? parseYesNoNA(r[swIdx] || "") : null,
          dialer_bookable: dbIdx >= 0 ? parseYesNoNA(r[dbIdx] || "") : null,
          meeting_booked: mbIdx >= 0 ? (r[mbIdx]?.trim() || null) : null,
          crd: crdIdx >= 0 ? (r[crdIdx]?.trim().replace(/[^0-9]/g, "") || null) : null,
          city: cityIdx >= 0 ? (unquote(r[cityIdx]) || null) : null,
          niche: nicheIdx >= 0 ? unquote(r[nicheIdx]) : "",
          notes: notesIdx >= 0 ? unquote(r[notesIdx]) : "",
          list_name: lnIdx >= 0 ? unquote(r[lnIdx]) : "",
          rapport_note: rapportMap[(r[biIdx] || "").trim().toLowerCase()] || null,
        };
      });
    setParsed(result); setChecked(result.map(() => true)); setSkippedCount(malformedSkipped);
    // Auto-fill the List Name input from the pasted list_name column when the
    // rep hasn't typed one themselves.
    if (lnIdx >= 0 && !listName.trim()) {
      const fromCsv = result.find(r => r.list_name)?.list_name;
      if (fromCsv) { setListMode("new"); setListName(fromCsv); }
    }
  };

  const flagsFor = (ownerName: string): string[] => parseLeadFlags(ownerName);

  const toggle = (i: number) => setChecked(prev => { const n = [...prev]; n[i] = !n[i]; return n; });
  const selectedCount = checked.filter(Boolean).length;
  const finalListName = listName.trim();

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{getAccountScope() ? "Import leads" : "Import from Claude"}</DialogTitle>
          <DialogDescription>{getAccountScope() ? "Paste a lead table (one lead per row, with a header row)." : "Paste your cleaned lead table from the Lead Researcher prompt."}</DialogDescription>
        </DialogHeader>
        {parsed.length === 0 ? (
          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">List</label>
              {existingLists.length > 0 && (
                <div className="mt-1 flex gap-1 mb-2">
                  <button type="button" onClick={() => { setListMode("existing"); setListName(existingLists[0]); }}
                    className="text-[11px] px-2 py-1 rounded-md border"
                    style={{ background: listMode === "existing" ? "hsla(211,96%,56%,.15)" : "transparent",
                             borderColor: listMode === "existing" ? "hsla(211,96%,56%,.5)" : "hsla(211,96%,60%,.15)",
                             color: listMode === "existing" ? "hsl(211,96%,70%)" : "hsl(var(--muted-foreground))" }}>
                    Append to existing
                  </button>
                  <button type="button" onClick={() => { setListMode("new"); setListName(""); }}
                    className="text-[11px] px-2 py-1 rounded-md border"
                    style={{ background: listMode === "new" ? "hsla(211,96%,56%,.15)" : "transparent",
                             borderColor: listMode === "new" ? "hsla(211,96%,56%,.5)" : "hsla(211,96%,60%,.15)",
                             color: listMode === "new" ? "hsl(211,96%,70%)" : "hsl(var(--muted-foreground))" }}>
                    Create new list
                  </button>
                </div>
              )}
              {listMode === "existing" && existingLists.length > 0 ? (
                <select value={listName} onChange={e => setListName(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm"
                  style={{ borderColor: "hsla(211,96%,60%,.2)" }}>
                  {existingLists.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
              ) : (
                <Input value={listName} onChange={e => setListName(e.target.value)} placeholder='e.g. "Texas RIAs — Austin"' className="mt-1 h-9" />
              )}
              <p className="text-[10px] text-muted-foreground mt-1">
                {listMode === "existing" ? "Adds these leads to the selected list; duplicates by business name within the list are skipped." : "Name this batch so you can switch between lists later."}
              </p>
            </div>
            <Textarea value={raw} onChange={e => setRaw(e.target.value)} rows={10}
              placeholder={getAccountScope() ? "Paste rows from a spreadsheet, LinkedIn or Indeed export, or your ATS, with a header row. Tabs, commas or | between columns all work. Columns it reads:\nBusiness Name (or Company / Firm) | Owner Name (or Name / Contact) | Phone | Website | City | CRD | Notes" : "Paste the Lead Researcher output (pipe-delimited table). Columns:\nBusiness Name | Owner Name | Front Desk Phone | Owner Direct Phone | Website | Booking System Exists | Booking Platform | Booking Link | Owner's Calendar Confirmed | Owner Booking Link (Send-Ready) | Dialer-Bookable | Meeting Booked"} />
            <Button onClick={parse} disabled={!raw.trim() || !finalListName} className="w-full">Parse Leads</Button>
          </div>
        ) : (
          <div className="space-y-3">

            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="text-sm text-muted-foreground">{parsed.length} leads found → <span className="text-foreground font-medium">"{finalListName}"</span></p>
              {skippedCount > 0 && (
                <span className="text-[11px] px-2 py-1 rounded" style={{ background: "hsla(0,72%,50%,.15)", color: "hsl(0,72%,68%)", border: "1px solid hsla(0,72%,50%,.35)" }}>
                  ⚠ {skippedCount} row{skippedCount !== 1 ? "s" : ""} skipped (wrong column count)
                </span>
              )}
            </div>
            <div className="max-h-60 overflow-y-auto space-y-1">
              {parsed.map((r, i) => {
                const flags = flagsFor(r.owner_name);
                return (
                <label key={i} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm cursor-pointer flex-wrap"
                  style={{ background: checked[i] ? "hsla(211,96%,56%,.06)" : "transparent", border: "1px solid hsla(211,96%,60%,.1)" }}>
                  <input type="checkbox" checked={checked[i]} onChange={() => toggle(i)} className="accent-[hsl(211,96%,56%)]" />
                  <span className="font-medium text-foreground truncate flex-1 min-w-0">{r.business_name}</span>
                  {flags.map(f => (
                    <span key={f} className="text-[10px] px-1.5 py-0.5 rounded font-bold" style={{ background: "hsla(0,72%,50%,.18)", color: "hsl(0,72%,72%)", border: "1px solid hsla(0,72%,50%,.4)" }}>{f}</span>
                  ))}
                  {r.booking_platform && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ background: "hsla(142,72%,42%,.15)", color: "hsl(142,72%,55%)" }}>{r.booking_platform}</span>
                  )}
                  {(r.owner_direct_phone || r.phone_type === "owner") && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ background: "hsla(38,92%,55%,.15)", color: "hsl(38,92%,65%)" }}>Owner Direct</span>
                  )}
                  {r.front_desk_phone && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ background: "hsla(211,50%,55%,.15)", color: "hsl(211,60%,72%)" }}>Front Desk</span>
                  )}
                </label>
                );
              })}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => { setParsed([]); setChecked([]); setSkippedCount(0); }}>Back</Button>
              <Button onClick={() => onImport(parsed.filter((_, i) => checked[i]), finalListName)} disabled={!selectedCount} className="flex-1">
                Import {selectedCount} Lead{selectedCount !== 1 ? "s" : ""} to "{finalListName}"
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ═══════════════════════════════════════════════ */
/* Add Lead Modal                                  */
/* ═══════════════════════════════════════════════ */
function AddLeadModal({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (f: Record<string, string>) => void }) {
  const emptyForm = { business_name: "", owner_name: "", front_desk_phone: "", owner_direct_phone: "", website: "", niche: "", city: "", notes: "" };
  const [form, setForm] = useState<Record<string, string>>(emptyForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (!open) setForm(emptyForm); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps


  const handleSave = async () => {
    if (!form.business_name.trim()) return;
    setSaving(true); await onSave(form); setSaving(false);
  };

  const field = (key: string, label: string, required = false) => (
    <div key={key}>
      <label className="text-xs font-medium text-muted-foreground">{label}{required && " *"}</label>
      {key === "notes" ? (
        <Textarea value={form[key]} onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))} rows={3} className="mt-1" />
      ) : (
        <Input value={form[key]} onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))} className="mt-1 h-9" />
      )}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Lead</DialogTitle>
          <DialogDescription>Enter a new lead manually.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 pt-1">
          {field("business_name", "Business Name", true)}
          {field("owner_name", "Owner Name")}
          {field("front_desk_phone", "Front Desk Phone")}
          {field("owner_direct_phone", "Owner Direct Phone")}
          {field("website", "Website")}
          {field("niche", "Niche")}
          {field("city", "City")}
          {field("notes", "Notes")}
          <Button onClick={handleSave} disabled={!form.business_name.trim() || saving} className="w-full">
            {saving ? "Saving..." : "Save Lead"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ──────────────────────────────────────────────── */
/* How to Import Leads Modal                         */
/* ──────────────────────────────────────────────── */
const MASTER_PROMPT_CHAPTER_ID = "96ab38ae-6b56-4536-af0d-a809b4ea181a";

const CLAUDE_PROJECT_INSTRUCTIONS = `NewLight Marketing is a digital marketing agency built entirely around financial firms — independent RIAs and wealth management firms, financial advisors and planners, venture capital firms, private equity firms, and hedge funds. This project researches and prepares sales leads in that world for NewLight's own outbound sales team.

Broker-dealer affiliated reps (Edward Jones, Merrill Lynch, and similar) are excluded — they require compliance department approval NewLight doesn't have. Bank-owned and large, well-established firms are usually a weak fit too — the strongest targets are solo and small/boutique firms that are actively growing and don't already have a marketing function of their own.

When given a raw lead list (SEC IAPD, SEC EDGAR Form D, state licensing/Blue Sky filings, Google Maps, etc.) together with the "LEAD RESEARCHER SYSTEM PROMPT," begin Phase 1 immediately — do not ask what to do with the files, do not ask clarifying questions. The system prompt is self-executing per its own Phase 0 rule, and its own exhaustiveness and formatting rules govern the output — follow them exactly rather than shortcutting.

Every lead matters — this data goes straight to a BDR's dialer. A wrong or guessed owner name or phone number wastes a real phone call, so when something can't be confirmed, mark it "Research in field" rather than guessing.

Condense all other responses outside of the lead tables themselves. No commentary beyond what's requested.`;

const CLAUDE_PROJECT_FIELDS = [
  { key: "name", label: "Project name:", value: "NewLight Lead Research" },
  { key: "working", label: "What are you working on:", value: "Sourcing and researching sales leads for NewLight Marketing, a digital marketing agency built entirely around financial firms: independent RIAs and wealth management firms, financial advisors and planners, venture capital firms, private equity firms, and hedge funds. The strongest targets are solo practitioners and small-to-boutique firms that are actively growing and don't already have an in-house marketing function or agency on retainer. The output of this project is a clean, dialer-ready lead list — a verified owner or principal name, a direct phone number, and, when available, a way to see their calendar." },
  { key: "achieve", label: "What are you trying to achieve:", value: "Turn raw scraped lists into dialer-ready leads with a confirmed owner/principal name and direct phone number, fast and in bulk. Sources vary by firm type: SEC IAPD / Form ADV Schedule A for RIAs and financial advisors, SEC EDGAR Form D filings and state Blue Sky filings for VC and PE firms, and SEC Form ADV (for hedge funds registered as advisers) plus CFTC/NFA registration lookups for unregistered hedge funds and fund managers." },
  { key: "instructions", label: "Project instructions:", value: CLAUDE_PROJECT_INSTRUCTIONS },
];

function HowToImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [promptText, setPromptText] = React.useState<string>("");
  const [loadingPrompt, setLoadingPrompt] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [copiedHandoff, setCopiedHandoff] = React.useState(false);
  const [copiedField, setCopiedField] = React.useState<string | null>(null);

  const promptVersion = useMemo(() => {
    const match = promptText.match(/—\s*(V\d+)/);
    return match?.[1] ?? null;
  }, [promptText]);


  const SEC_HANDOFF_LINE = "This list came from the SEC IAPD tool — go ahead and research each one.";

  React.useEffect(() => {
    if (!open) return;
    // Refetch every open — chapter content can change server-side; caching
    // in state across the whole session would silently serve stale prompts.
    let cancelled = false;
    setLoadingPrompt(true);
    supabase
      .from("nl_training_chapters")
      .select("content")
      .eq("id", MASTER_PROMPT_CHAPTER_ID)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        setPromptText((data?.content as string) ?? "");
        setLoadingPrompt(false);
      });
    return () => { cancelled = true; };
  }, [open]);

  const copyPrompt = async () => {
    if (!promptText) return;
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      toast({ title: "Master Prompt copied", description: `${promptText.length.toLocaleString()} characters copied to clipboard.` });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast({ title: "Copy failed", description: "Your browser blocked clipboard access.", variant: "destructive" });
    }
  };

  const copyHandoff = async () => {
    try {
      await navigator.clipboard.writeText(SEC_HANDOFF_LINE);
      setCopiedHandoff(true);
      toast({ title: "Handoff line copied" });
      setTimeout(() => setCopiedHandoff(false), 2500);
    } catch {
      toast({ title: "Copy failed", description: "Your browser blocked clipboard access.", variant: "destructive" });
    }
  };

  const copyProjectField = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      toast({ title: "Copied" });
      setTimeout(() => setCopiedField(null), 2500);
    } catch {
      toast({ title: "Copy failed", description: "Your browser blocked clipboard access.", variant: "destructive" });
    }
  };

  const proTips = [
    "Use the Copy Master Prompt button on the In-Person page to get the current desk-research protocol, then paste it into a fresh Claude chat with web search ON",
    "Paste the raw SEC output directly into the Master Prompt — Business Name | City | CRD is all it needs to start Phase 0",
    "For firms missing public contact info, the Master Prompt's tiered phone research (Phase 3, Tier 0 government databases plus the full route waterfall) will locate the best number",
    "If phone research only turns up a front-desk number, check data broker sites (RocketReach, Seamless.AI) for a partially-masked personal mobile — it won't give you the full number for free, but confirms whether a direct line exists at all before you spend on a paid lookup. No browser tool needed for this, only search.",
    "Verify each lead isn't already claimed by another rep before dialing — the import flow will flag duplicates automatically",
  ];

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:w-full max-w-2xl max-h-[85dvh] overflow-y-auto overflow-x-hidden">
        <DialogHeader className="text-left pr-8">
          <DialogTitle>How to Import Leads</DialogTitle>
          <DialogDescription>Use the SEC IAPD Sourcing Tool to pull registered financial advisor leads, then enrich them with the Master Prompt before importing. Chrome / browser tools are only needed for the booking-system verification piece (the flow-walk in the booking-verification section) — owner name and phone research are pure search and work without any browser connector.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 min-w-0">
          <div className="rounded-xl p-4 min-w-0" style={{ background: "hsla(158,70%,40%,.08)", border: "1px solid hsla(158,70%,45%,.35)" }}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded"
                    style={{ background: "hsla(158,70%,45%,.2)", color: "hsl(158,70%,65%)" }}>Recommended</span>
              <h3 className="text-sm font-semibold text-foreground">SEC IAPD Sourcing Tool (Financial Advisors)</h3>
            </div>
            <p className="text-xs leading-relaxed text-foreground/85 mb-3">
              For registered financial advisor / RIA leads, use the in-app SEC IAPD tool to pull a
              clean <span className="font-mono text-[11px]">Business Name | City | CRD</span> list by state + city, then paste it straight into
              the Master Prompt below — Phase 0 is already done for you.
            </p>
            <Button size="sm" onClick={() => { onClose(); navigate("/employee/lead-sourcing"); }}
              style={{ background: "hsla(158,70%,45%,.9)", color: "hsl(215,40%,8%)" }}>
              Open SEC Lead Sourcing Tool →
            </Button>

            <div className="mt-3 rounded-lg p-3" style={{ background: "hsla(158,70%,45%,.06)", border: "1px solid hsla(158,70%,45%,.2)" }}>
              <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                <Label className="text-xs font-medium text-foreground/90">Paste this before your list:</Label>
                <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={copyHandoff}>
                  {copiedHandoff ? "Copied ✓" : "Copy"}
                </Button>
              </div>
              <div className="rounded border border-white/10 bg-white/[0.03] px-3 py-2">
                <p className="text-xs text-foreground/85 italic">{SEC_HANDOFF_LINE}</p>
              </div>
            </div>
          </div>

          <ResearchQueueCard />


          <div className="rounded-xl p-4" style={{ background: "hsla(211,96%,56%,.06)", border: "1px solid hsla(211,96%,56%,.3)" }}>
            <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded"
                      style={{ background: "hsla(211,96%,56%,.2)", color: "hsl(211,96%,70%)" }}>
                  {promptVersion ? `Master Prompt · ${promptVersion}` : "Master Prompt"}
                </span>

                <h3 className="text-sm font-semibold text-foreground">Lead Researcher Protocol</h3>
              </div>
              <Button size="sm" onClick={copyPrompt} disabled={loadingPrompt || !promptText}>
                {copied ? "Copied ✓" : loadingPrompt ? "Loading…" : "Copy Prompt"}
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-foreground/85">
              Paste this into your Lead Researcher Claude Project (see Module 3 for setup) or a fresh Claude chat with web search ON.
              Then feed it your raw list from the SEC tool — it returns enriched, dial-ready rows.
              {promptText ? <span className="ml-1 text-foreground/60">({promptText.length.toLocaleString()} chars)</span> : null}
            </p>
          </div>

          <div className="rounded-xl p-4 min-w-0" style={{ background: "hsla(262,70%,58%,.07)", border: "1px solid hsla(262,70%,58%,.3)" }}>
            <h3 className="text-sm font-semibold text-foreground mb-1">Set Up a Dedicated Claude Project (one-time)</h3>
            <p className="text-xs leading-relaxed text-foreground/80 mb-3">
              Do this once — keeps every lead-research chat self-contained so it never asks what to do with the files.
            </p>
            <div className="space-y-2">
              {CLAUDE_PROJECT_FIELDS.map((f) => (
                <div key={f.key} className="rounded-lg p-3" style={{ background: "hsla(262,70%,58%,.05)", border: "1px solid hsla(262,70%,58%,.18)" }}>
                  <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                    <Label className="text-xs font-medium text-foreground/90">{f.label}</Label>
                    <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => copyProjectField(f.key, f.value)}>
                      {copiedField === f.key ? "Copied ✓" : "Copy"}
                    </Button>
                  </div>
                  <div className="rounded border border-white/10 bg-white/[0.03] px-3 py-2">
                    <p className="text-xs text-foreground/85 whitespace-pre-wrap">{f.value}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-foreground/85 mt-3">
              Create the project in Claude, paste these four fields in, then upload the Master Prompt above as a file in that project so it's always there.
            </p>
          </div>

          <div className="rounded-xl p-4" style={{ background: "hsla(38,92%,55%,.08)", border: "1px solid hsla(38,92%,55%,.25)" }}>
            <div className="flex items-center gap-2 mb-3">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded"
                    style={{ background: "hsla(38,92%,55%,.2)", color: "hsl(38,95%,70%)" }}>Pro Tips</span>
            </div>
            <ul className="space-y-2">
              {proTips.map((t, i) => (
                <li key={i} className="flex gap-2 text-xs leading-relaxed text-foreground/85">
                  <span style={{ color: "hsl(38,95%,65%)" }}>•</span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl p-4 space-y-4" style={{ background: "hsla(220,12%,25%,.18)", border: "1px solid hsla(220,12%,40%,.25)" }}>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded"
                    style={{ background: "hsla(220,12%,40%,.25)", color: "hsl(220,12%,70%)" }}>New Here? Follow These Steps</span>
            </div>
            <p className="text-xs leading-relaxed text-foreground/80">
              <span className="font-semibold text-foreground">Only use the SEC tool for financial advisors/RIAs.</span> For any other business type, skip straight to Path B — just tell Claude the state and business type directly.
            </p>

            <div className="space-y-3">
              <div className="rounded-lg p-3" style={{ background: "hsla(158,70%,40%,.06)", border: "1px solid hsla(158,70%,45%,.2)" }}>
                <h4 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "hsl(158,70%,65%)" }}>Path A — Financial Advisors (Use SEC)</h4>
                <ol className="space-y-1.5 text-xs leading-relaxed text-foreground/85 list-decimal list-inside">
                  <li>Tap the green <span className="font-semibold text-foreground">Open SEC Lead Sourcing Tool</span> button above</li>
                  <li>Type a state (like Texas) and a word like <span className="italic">wealth</span> or <span className="italic">financial advisor</span></li>
                  <li>Tap <span className="font-semibold text-foreground">Search</span></li>
                  <li>Tap <span className="font-semibold text-foreground">Copy for Claude Research</span></li>
                  <li>Open a new chat with Claude (make sure <span className="font-semibold text-foreground">web search</span> is turned on)</li>
                  <li>Paste the Master Prompt (copy button above) as your first message</li>
                  <li>Paste the small line <span className="italic text-foreground/70">"This list came from the SEC IAPD tool..."</span> (copy button above) as your second message, then paste your list right after it in the same message</li>
                  <li>Claude will research each business and give you a finished list</li>
                  <li>Copy that finished list</li>
                  <li>Come back here, tap <span className="font-semibold text-foreground">Import</span>, paste it, then tap <span className="font-semibold text-foreground">Parse Leads</span></li>
                </ol>
              </div>

              <div className="rounded-lg p-3" style={{ background: "hsla(211,96%,56%,.06)", border: "1px solid hsla(211,96%,56%,.2)" }}>
                <h4 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "hsl(211,96%,70%)" }}>Path B — Any Other Business Type</h4>
                <ol className="space-y-1.5 text-xs leading-relaxed text-foreground/85 list-decimal list-inside">
                  <li>Open a new chat with Claude (web search turned on)</li>
                  <li>Paste the Master Prompt as your first message</li>
                  <li>As your second message, just type the state and business type, like: <span className="font-mono text-[11px] text-foreground/80">"Texas, RIAs"</span> or <span className="font-mono text-[11px] text-foreground/80">"Ohio, wealth managers"</span></li>
                  <li>Claude will find the businesses itself and research each one</li>
                  <li>Copy the finished list</li>
                  <li>Come back here, tap <span className="font-semibold text-foreground">Import</span>, paste it, then tap <span className="font-semibold text-foreground">Parse Leads</span></li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ─── Reschedule / Cancel meeting modal ─── */
function RescheduleModal({ lead, meeting, onClose, onConfirm, onCancelMeeting }: {
  lead: BdrLead | null;
  meeting?: LatestMeeting;
  onClose: () => void;
  onConfirm: (lead: BdrLead, startIso: string, inviteClient?: boolean) => Promise<void>;
  onCancelMeeting: (lead: BdrLead) => Promise<void>;
}) {
  const [availability, setAvailability] = useState<any>(null);
  const [calTimezone, setCalTimezone] = useState("America/Los_Angeles");
  const [selectedSlot, setSelectedSlot] = useState("");
  const [busy, setBusy] = useState(false);
  const [inviteClient, setInviteClient] = useState(true);

  useEffect(() => {
    if (!lead) return;
    setSelectedSlot("");
    setInviteClient(true);
    (async () => {
      const cal = await ensureBdrCalendar();
      setAvailability(cal?.availability || null);
      setCalTimezone(cal?.timezone || "America/Los_Angeles");
    })();
  }, [lead?.id]);

  const slots = useMemo(() => {
    if (!availability) return [];
    return computeAvailableSlots(weeklyMapToRows(availability), {
      durationMinutes: 60,
      slotIntervalMinutes: 30,
      minNoticeMinutes: 0,
      daysAhead: 14,
      timeZone: calTimezone, skipUsHolidays: true,
    }).map((d) => ({
      date: d,
      label: d.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
    }));
  }, [availability, calTimezone]);

  if (!lead) return null;

  return (
    <Dialog open={!!lead} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reschedule Meeting</DialogTitle>
          <DialogDescription>{lead.business_name}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {meeting && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
              <div className="text-xs">
                <p className="text-muted-foreground">Current time</p>
                <p className="text-foreground font-medium">
                  {new Date(meeting.starts_at).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                className="text-xs h-7 text-destructive border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                onClick={async () => { setBusy(true); await onCancelMeeting(lead); setBusy(false); }}
              >
                Cancel Meeting
              </Button>
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-xs">New time (1-hour block)</Label>
            {slots.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No availability configured on your calendar yet. Set your availability first, then come back.
              </p>
            ) : (
              <select
                value={selectedSlot}
                onChange={(e) => setSelectedSlot(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-md px-3 py-2 text-sm text-foreground"
              >
                <option value="" className="bg-[hsl(215,35%,12%)]">— Select a time —</option>
                {slots.map(s => (
                  <option key={s.date.toISOString()} value={s.date.toISOString()} className="bg-[hsl(215,35%,12%)]">
                    {s.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* A first, hand-set meeting time (no meeting yet): the Zoom link + invite are created after saving. */}
          {!meeting && !lead.client_id && (
            <ClientInviteCheckbox id="myleads-zoom-invite" checked={inviteClient} onChange={setInviteClient} />
          )}

          <Button
            className="w-full bg-[hsl(211,96%,56%)] hover:bg-[hsl(211,96%,48%)]"
            disabled={busy || !selectedSlot}
            onClick={async () => { setBusy(true); await onConfirm(lead, selectedSlot, inviteClient); setBusy(false); }}
          >
            Confirm New Time
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
