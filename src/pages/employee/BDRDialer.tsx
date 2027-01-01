import { BookingLinkButton } from "@/components/employee/FormsMenu";
import { searchLabel } from "@/lib/searches";
import { startCall, voiceStatus } from "@/lib/softphone";
import { CallBar } from "@/components/employee/CallBar";
import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { CommissionAllowedButton } from "@/components/sales/CommissionAllowedButton";
import { FirmDialerBoard, CallWindowChip } from "@/components/employee/FirmDialerBoard";
import { FirmDialReady } from "@/components/employee/FirmDialReady";
import CallAppPicker from "@/components/firm/CallAppPicker";
import { PERSON_DIALER_TYPES } from "@/lib/firmLeadColumns";
import MetBeforeLine from "@/components/employee/MetBeforeLine";
import { isoDay, setWorked } from "@/lib/salesBoard";
import { ownerClientId } from "@/lib/newlightInternal";
import { useNavigate } from "react-router-dom";
import { Loader2, BookOpen, Phone, Calendar, CalendarClock, Search, X, Trash2, Trophy, ChevronDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { logDialerEvent } from "@/lib/bdrCalendar";
import { callingHoursBlock, leadLocalTime } from "@/lib/callingHours";
import { resolveEmployeeClientId } from "@/hooks/useEmployeeClientId";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { parseLeadFlags, stripLeadFlags, getLeadPhones } from "@/lib/leadFlags";
import CallScript from "@/components/employee/CallScript";
import { FirmCallScript } from "@/components/employee/FirmCallScript";
import RenameListButton from "@/components/employee/RenameListButton";
import { CORRECTION_MINUTES, NO_CONNECT, outcomesFor, outcomesForLead, leadCallStats } from "@/lib/bdrOutcomes";
import { signalDetail, laneLine, recruiterFit, LANE_LABEL, type SignalDetail } from "@/lib/signalDetail";
import { AUM_BANDS, RECRUITER_SORTS, SIGNAL_TYPE_LABEL, aumBand, bookAum, estFee, feeMissing, inRecords, matchCandidates, money, recordKey, signalTypesOf, urgency, type FeeTerms, type RecruiterSort } from "@/lib/recruiterDialer";
import { RecruiterFeesDialog, UrgencyExplain, FeeExplain } from "@/components/firm/RecruiterFees";
import { openLinkedIn } from "@/lib/linkedinPopup";
import { afterFirmOutcome } from "@/lib/firmOutcomeHook";
import { getAccountScope } from "@/lib/accountScope";
import { TIER_LABEL } from "@/lib/signalLeads"
import { PLATFORMS, platformLabel, platformsOf, filterByPlatforms, compareSignalLeads, type Platform } from "@/lib/signalSources";
import { LeadQuickSheet, type QuickLead } from "@/components/leadorg/LeadQuickSheet";
import { ShortfallBanner } from "@/components/firm/ShortfallBanner";
import { afterOutcome, callBlockedBy, parsePending, pendingKey, type PendingCall } from "@/lib/callOutcomeGate";
import { BookingSystemBadge } from "@/components/employee/LeadFields";
import FormsMenu from "@/components/employee/FormsMenu";
import DialerLeadDetail, { type DialerLeadDetails, FIRM_TYPE_LABEL, SIGNAL_LABEL, fmtAum } from "@/components/employee/DialerLeadDetail";



interface Lead {
  id: string;
  business_name: string;
  owner_name: string | null;
  phone: string | null;
  front_desk_phone: string | null;
  owner_direct_phone: string | null;
  city: string | null;
  niche: string | null;
  state?: string | null;
  list_name: string | null;
  called: boolean | null;
  dialed_at?: string | null;
  notes: string | null;
  callback_at?: string | null;
  website: string | null;
  has_booking_system: boolean | null;
  booking_system_exists: boolean | null;
  booking_platform: string | null;
  booking_system_platform?: string | null;
  booking_system_methods?: string[] | null;
  booking_system_checked_at?: string | null;
  phone_type: string | null;

  booking_link: string | null;
  booking_link_is_owner: boolean | null;
  owner_calendar_confirmed: boolean | null;
  owner_booking_link: string | null;
  owner_booking_link_send_ready: string | null;
  self_booking_widget_non_owner: boolean | null;
  dialer_bookable: boolean | null;
  pipeline_stage: string | null;
  closed_out_at?: string | null;
  signal_tier?: string | null;
  why_now?: string | null;
  signal_closed_reason?: string | null;
  signal_origins?: string[] | null;
  signal_lane?: string | null;
  signal_list?: string | null;
  search_id?: string | null;
  signal_pool_id?: string | null;
  crm_deal_id: string | null;
  pool_firm_id?: string | null;
  _claimConflict?: boolean;
}


interface OutcomeRow {
  id?: string;
  lead_id: string | null;
  outcome: string;
  objection_type: string | null;
  logged_at: string | null;
  direction?: string | null; // 'inbound' = they called us (Dec 18 2026)
}

interface DialLogRow {
  dialed_at: string | null;
}



// Outcome list lives in @/lib/bdrOutcomes.



const ALL_LIST = "__all__";
/** Reads past Supabase's 1000-row cap, 1000 at a time. */
async function fetchAllRows(page: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: any }>) {
  const out: any[] = [];
  for (let from = 0; from < 50000; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) return { data: out.length ? out : null, error };
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return { data: out, error: null };
}
const ALL_NICHES = "__all_niches__";
const NO_NICHE = "No firm type yet";
const ALL_STATES = "__all_states__";
const ALL_CITIES = "__all_cities__";
const NO_PLACE = "Unknown";
const stateOf = (l: { state?: string | null }) => (l.state || "").trim().toUpperCase() || NO_PLACE;
const cityOf = (l: { city: string | null }) => {
  const c = (l.city || "").split(",")[0].trim();
  return c ? c.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase()) : NO_PLACE;
};
const readPref = (k: string, d: string) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const nicheOf = (l: { niche: string | null }) => (l.niche || "").trim() || NO_NICHE;
/** Firm-type niches in a fixed order; anything a rep typed sorts after them, "No niche yet" last. */
const NICHE_ORDER = ["RIA", "Hybrid", "Advisor", "Insurance", "Recruiting agency"];
const nicheRank = (n: string) => (n === NO_NICHE ? 99 : NICHE_ORDER.indexOf(n) >= 0 ? NICHE_ORDER.indexOf(n) : 50);

function inBucket(dateStr: string | null, bucket: "today" | "week" | "month" | "all") {
  if (!dateStr) return false;
  if (bucket === "all") return true;
  const d = new Date(dateStr);
  const now = new Date();
  if (bucket === "today") return d.toDateString() === now.toDateString();
  if (bucket === "week") {
    const s = new Date(now); s.setDate(now.getDate() - now.getDay()); s.setHours(0, 0, 0, 0);
    return d >= s;
  }
  if (bucket === "month") return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  return false;
}

function NotesCell({ initial, onSave }: { initial: string; onSave: (v: string) => void | Promise<void> }) {
  const [value, setValue] = useState(initial);
  const [baseline, setBaseline] = useState(initial);
  useEffect(() => { setValue(initial); setBaseline(initial); }, [initial]);
  return (
    <textarea
      value={value}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setValue(e.target.value)}
      onBlur={async () => {
        if (value === baseline) return;
        await onSave(value);
        setBaseline(value);
      }}
      placeholder="Add notes…"
      rows={3}
      className="w-full bg-transparent text-white text-xs px-2 py-2 rounded border border-white/10 hover:border-white/20 focus:border-[hsl(211,96%,56%)] focus:outline-none resize-y min-h-[64px] leading-snug"
      style={{ background: value ? "hsla(211,96%,56%,.06)" : "hsla(0,0%,100%,.02)" }}
    />
  );
}

// #, Business, Decision makers, Front desk, Location, AUM, Empl., Calls, Website, Booking, Called, Outcome, Notes
const DIALER_COLS = [48, 220, 250, 170, 140, 96, 76, 110, 210, 110, 96, 260, 320];
const DIALER_TABLE_WIDTH = DIALER_COLS.reduce((a, b) => a + b, 0);
// Dec 29 2026 (Niko): recruiter accounts get their own columns — #, Lead, Outcome (right after the name, so it's
// reachable on a phone), Contacts (decision makers or the candidate, every number tappable), Role & fit, Location,
// AUM, Staff, Calls, Called, Notes. Front Desk, Website and Booking Sys are NewLight's own selling columns.
const RECRUITER_COLS = [48, 250, 230, 230, 260, 300, 120, 96, 76, 110, 110, 300];
const RECRUITER_TABLE_WIDTH = RECRUITER_COLS.reduce((a, b) => a + b, 0);

export default function BDRDialer() {
  // Dec 23 2026: a recruiter account logs recruiting outcomes (bdrOutcomes.ts outcomesFor).
  // Dec 31 2026: the firm's own call buttons (Training → Call buttons) can arrive after the Dialer opens.
  const [outcomeVer, setOutcomeVer] = useState(0);
  useEffect(() => { const f = () => setOutcomeVer((v) => v + 1); window.addEventListener("nl-custom-outcomes", f); return () => window.removeEventListener("nl-custom-outcomes", f); }, []);
  const OUTCOMES = useMemo(() => outcomesFor(getAccountScope()?.firmType), [outcomeVer]); // eslint-disable-line react-hooks/exhaustive-deps
  // Recruiter accounts: calls to advisors (candidate list) use the candidate outcomes; lookups and stats know both.
  const ALL_OUTCOMES = useMemo(() => { if (getAccountScope()?.firmType !== "recruiter") return OUTCOMES; const cand = outcomesForLead("recruiter", { signal_list: "candidate" }); return [...OUTCOMES, ...cand.filter((o) => !OUTCOMES.some((x) => x.label === o.label))]; }, [OUTCOMES]);
  const [quickLead, setQuickLead] = useState<QuickLead | null>(null);
  const navigate = useNavigate();
  const { activeClientId } = useWorkspace();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [outcomes, setOutcomes] = useState<OutcomeRow[]>([]);
  const [dialLog, setDialLog] = useState<DialLogRow[]>([]);
  // First discovery meetings this rep booked (not reschedules, not extra meetings) — for dials per meeting.
  const [firstMeetings, setFirstMeetings] = useState<string[]>([]);
  const [latestOutcomeByLead, setLatestOutcomeByLead] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  // Outcome gate (Dec 16 2026): the last tapped call waits for its outcome before the next call (src/lib/callOutcomeGate.ts).
  const [pendingCall, setPendingCallState] = useState<PendingCall | null>(null);
  const setPendingCall = useCallback((p: PendingCall | null) => {
    setPendingCallState(p);
    if (!userId) return;
    try { if (p) localStorage.setItem(pendingKey(userId), JSON.stringify(p)); else localStorage.removeItem(pendingKey(userId)); } catch { /* storage off */ }
  }, [userId]);
  useEffect(() => {
    if (!userId) return;
    try { setPendingCallState(parsePending(localStorage.getItem(pendingKey(userId)))); } catch { /* storage off */ }
  }, [userId]);
  const [activeList, setActiveList] = useState<string>(ALL_LIST);
  // Recruiter accounts: one list per platform (AdvizorPro core + CFP Board, Indeed, LinkedIn), any combination at once.
  const isRecruiterAcct = getAccountScope()?.firmType === "recruiter";
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  // Firm facts + decision makers for signal leads (kept on firm_lead_pool.data by the pull), and job-search titles.
  const [sigDet, setSigDet] = useState<Record<string, SignalDetail>>({});
  // Dec 29 2026: recruiter extras — signal types and dates per pool row, fee terms, names already in their records, filters.
  const [sigMeta, setSigMeta] = useState<Record<string, { types: string[]; last: string | null }>>({});
  const [feeTerms, setFeeTerms] = useState<FeeTerms | null>(null);
  const [knownNames, setKnownNames] = useState<Set<string>>(new Set());
  const [rType, setRType] = useState("all");
  const [rAum, setRAum] = useState("all");
  const [rCust, setRCust] = useState("all");
  const [rSort, setRSort] = useState<RecruiterSort>("signal");
  const [feesOpen, setFeesOpen] = useState(false);
  const [explainId, setExplainId] = useState<string | null>(null);
  // "Already in Loxo": names/phones of the leads on screen that are in the firm's connected Loxo (firm_crm_names).
  const [inLoxo, setInLoxo] = useState<Set<string>>(new Set());
  const [searchTitles, setSearchTitles] = useState<Record<string, string>>({});
  // Area/town order = the salesman's city queue (Territories). Lists show in the order they're worked,
  // and leads inside an area list are sorted town by town.
  const [listOrder, setListOrder] = useState<Record<string, number>>({});
  const [townOrder, setTownOrder] = useState<Record<string, number>>({});
  const autoPicked = useRef(false);
  const workedLogged = useRef("");
  const [showDialed, setShowDialed] = useState(false);
  // Dec 18 2026 (Niko): how many times each lead has been called (from the dial log) → "Called (1)", "Called (2)"…
  // and the come-back view filters by it.
  const [leadCalls, setLeadCalls] = useState<Map<string, { n: number; last: string }>>(new Map());
  const [calledFilter, setCalledFilter] = useState<"all" | "1" | "2" | "3+" | "stale" | "answered" | "never" | "vm">("all");
  const [justCalled, setJustCalled] = useState<{ leadId: string; rowId: string } | null>(null);
  // "They called us": the next outcome logged on this lead is their call back (direction 'inbound').
  const [inboundFor, setInboundFor] = useState<string | null>(null);
  // A different outcome picked within a few minutes of the last one: replace it (a correction) or add it to the call.
  const [outcomeChoice, setOutcomeChoice] = useState<{ lead: Lead; label: string; callbackAt?: string | null; prev: OutcomeRow } | null>(null);
  // Firm-size sort: off = default order, asc = smallest firms (0 / unknown AUM) first, desc = biggest first.
  const [aumSort, setAumSort] = useState<"off" | "asc" | "desc">("off");
  // Firm type + state + city filters. They all combine, on top of the list tab, and are remembered per browser.
  const [activeNiche, setActiveNiche] = useState<string>(() => readPref("nl_dialer_niche", ALL_NICHES));
  const [activeState, setActiveState] = useState<string>(() => readPref("nl_dialer_state", ALL_STATES));
  const [activeCity, setActiveCity] = useState<string>(() => readPref("nl_dialer_city", ALL_CITIES));
  useEffect(() => {
    try {
      localStorage.setItem("nl_dialer_niche", activeNiche);
      localStorage.setItem("nl_dialer_state", activeState);
      localStorage.setItem("nl_dialer_city", activeCity);
    } catch { /* private mode */ }
  }, [activeNiche, activeState, activeCity]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [callbackLead, setCallbackLead] = useState<Lead | null>(null);
  const [callbackDate, setCallbackDate] = useState<string>("");
  const [callbackTime, setCallbackTime] = useState<string>("");
  const [ownerSearch, setOwnerSearch] = useState<string>("");
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  // Rows render in batches as you scroll (a full list of heavy rows made scrolling choppy).
  const PAGE = 30;
  const [renderCount, setRenderCount] = useState(PAGE);
  const sentinelRef = useRef<HTMLTableRowElement | null>(null);
  const [confirmState, setConfirmState] = useState<
    { title: string; description: string; confirmLabel: string; resolve: (v: boolean) => void } | null
  >(null);
  const [detailsByLead, setDetailsByLead] = useState<Record<string, DialerLeadDetails>>({});
  // Firms a teammate (or I) already texted / messaged on LinkedIn — shown as a flag so nobody calls them cold.
  const [textFlags, setTextFlags] = useState<Record<string, { rep: string; mine: boolean; result: string | null }>>({});
  const [detailLead, setDetailLead] = useState<Lead | null>(null);
  // Do-not-call numbers among the rep's own (non-pool) leads, as 10-digit strings.
  const [dncDigits, setDncDigits] = useState<Set<string>>(new Set());
  // Last time a dial was logged per lead, so clicking the number and then flipping "Mark Dialed" counts as ONE call.
  const recentDials = useRef<Map<string, number>>(new Map());
  // Leads just marked Dialed stay on screen for a few seconds (with Undo) so the
  // next row doesn't slide under the rep's finger and get marked by accident.
  const [stickyDialed, setStickyDialed] = useState<Set<string>>(new Set());

  // Pool-lead intel (decision makers, firm data, call history, DNC) via one batched RPC.
  const fetchDetails = useCallback(async (ids: string[]) => {
    if (!ids.length) return;
    const { data, error } = await (supabase as any).rpc("nl_dialer_lead_details", { _lead_ids: ids });
    if (error || !data) return;
    setDetailsByLead(prev => ({ ...prev, ...(data as Record<string, DialerLeadDetails>) }));
  }, []);
  const refreshLeadDetails = useCallback((id: string) => fetchDetails([id]), [fetchDetails]);
  // window.confirm() is blocked in the installed PWA / embedded app shell, which
  // silently cancelled every destructive action. Use a real dialog instead.
  const askConfirm = useCallback(
    (title: string, description: string, confirmLabel = "Delete") =>
      new Promise<boolean>(resolve => setConfirmState({ title, description, confirmLabel, resolve })),
    [],
  );

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }
      setUserId(user.id);
      (supabase as any).from("nl_lead_territories").select("city, state, area, position, created_at")
        .eq("rep_user_id", user.id).eq("active", true).not("city", "is", null)
        .order("position", { ascending: true, nullsFirst: false }).order("created_at")
        .then(({ data }: { data: { city: string; state: string; area: string | null }[] | null }) => {
          const lists: Record<string, number> = {}; const towns: Record<string, number> = {};
          (data || []).forEach((t, i) => {
            const st = String(t.state).toUpperCase();
            const listKey = `${t.area || t.city}, ${st}`.toLowerCase();
            if (!(listKey in lists)) lists[listKey] = i;
            const townKey = `${t.city}, ${st}`.toLowerCase();
            if (!(townKey in towns)) towns[townKey] = i;
          });
          setListOrder(lists); setTownOrder(towns);
        });
      // Speed (Dec 6): resolve the workspace at the same time as the lead reads, not before them.
      const cidP = activeClientId ? Promise.resolve(activeClientId) : resolveEmployeeClientId(user.id);
      cidP.then((cid) => setClientId(cid));
      // Supabase returns at most 1000 rows per request. With 150 new leads a day the Dialer passes that within a week,
      // so read every table in pages.
      const db = supabase as any;
      const [{ data: leadRows }, { data: outcomeRows }, { data: dialRows }, { data: meetRows }] = await Promise.all([
        fetchAllRows((from, to) => db.from("nl_bdr_leads")
          .select("id, business_name, owner_name, phone, front_desk_phone, owner_direct_phone, city, state, niche, list_name, called, dialed_at, notes, callback_at, website, has_booking_system, booking_system_exists, booking_platform, booking_system_platform, booking_system_methods, booking_system_checked_at, phone_type, booking_link, booking_link_is_owner, owner_calendar_confirmed, owner_booking_link, owner_booking_link_send_ready, self_booking_widget_non_owner, dialer_bookable, pipeline_stage, crm_deal_id, pool_firm_id, closed_out_at, signal_tier, why_now, signal_closed_reason, signal_origins, signal_lane, signal_list, search_id, signal_pool_id, created_at, lead_source, source_type, customer_notes, estimated_annual_value, dead_at, intake" + (getAccountScope() ? ", contact_basis, received_at, vendor" : ""))
          .eq("user_id", user.id).is("released_at", null)
          .order("created_at", { ascending: false }).order("id").range(from, to)),
        fetchAllRows((from, to) => db.from("bdr_call_outcomes")
          .select("id, lead_id, outcome, objection_type, logged_at, direction")
          .eq("bdr_user_id", user.id)
          .order("logged_at", { ascending: false })
          .order("id").range(from, to)),
        fetchAllRows((from, to) => db.from("nl_bdr_dial_log")
          .select("dialed_at")
          .eq("bdr_user_id", user.id).order("dialed_at").range(from, to)),
        fetchAllRows((from, to) => db.from("bdr_calendar_events")
          .select("created_at, reschedule_count")
          .eq("user_id", user.id).eq("meeting_kind", "discovery").eq("is_extra", false)
          .order("created_at").range(from, to)),
      ]);
      setFirstMeetings((meetRows || []).filter((m: any) => !m.reschedule_count).map((m: any) => m.created_at));
      setLeads(leadRows || []);
      const all: OutcomeRow[] = (outcomeRows || []).map((r: any) => ({
        id: r.id, lead_id: r.lead_id, outcome: r.outcome, objection_type: r.objection_type,
        logged_at: r.logged_at || null, direction: r.direction || "outbound",
      }));
      setOutcomes(all);
      setDialLog((dialRows || []).map((r: any) => ({ dialed_at: r.dialed_at })));
      const latest: Record<string, string> = {};
      for (const r of (outcomeRows || [])) {
        if (r.lead_id && !latest[r.lead_id]) latest[r.lead_id] = r.outcome;
      }
      setLatestOutcomeByLead(latest);
      // Show the Dialer now; the extra flags below fill in a moment later.
      setLoading(false);
      // Defensive: flag any of my leads whose phone also exists under another rep
      const ids = (leadRows || []).map((l: any) => l.id).filter(Boolean);
      if (ids.length) {
        (supabase as any).rpc("list_lead_conflicts", { _lead_ids: ids }).then(({ data: conflicts }: any) => {
          const conflictIds = new Set((conflicts || []).map((r: any) => r.lead_id));
          if (conflictIds.size > 0) {
            setLeads(prev => prev.map(l => conflictIds.has(l.id) ? { ...l, _claimConflict: true } : l));
          }
        });
      }
      // Batch-load pool-lead details (decision makers, firm intel, call history) in one RPC.
      const firmIds = Array.from(new Set((leadRows || []).map((l: any) => l.pool_firm_id).filter(Boolean))) as string[];
      (async () => {
        const merged: Record<string, any> = {};
        const parts: string[][] = [];
        for (let i = 0; i < firmIds.length; i += 400) parts.push(firmIds.slice(i, i + 400));
        const results = await Promise.all(parts.map((p) => (supabase as any).rpc("nl_text_flags", { _firm_ids: p })));
        results.forEach(({ data }: any) => { if (data) Object.assign(merged, data); });
        setTextFlags(merged);
      })().catch(() => {});
      const poolIds = (leadRows || []).filter((l: any) => l.pool_firm_id).map((l: any) => l.id);
      if (poolIds.length) fetchDetails(poolIds);
      setLoading(false);
    })();
  }, [activeClientId]);


  useEffect(() => {
    if (!userId) return;
    (async () => {
      const m = new Map<string, { n: number; last: string }>();
      for (let from = 0; from < 50000; from += 1000) {
        const { data, error } = await (supabase as any).from("nl_bdr_dial_log").select("lead_id, dialed_at").eq("bdr_user_id", userId)
          .not("lead_id", "is", null).order("dialed_at", { ascending: false }).range(from, from + 999);
        if (error || !data?.length) break;
        for (const r of data as any[]) { const c = m.get(r.lead_id); if (c) c.n++; else m.set(r.lead_id, { n: 1, last: r.dialed_at }); }
        if (data.length < 1000) break;
      }
      setLeadCalls(m);
    })().catch(() => {});
  }, [userId, activeClientId]);
  // Answered / voicemail counts per lead from the logged outcomes (rule in src/lib/bdrOutcomes.ts).
  const answeredBy = useMemo(() => leadCallStats([], outcomes), [outcomes]);
  const callsFor = (l: Lead) => Math.max(leadCalls.get(l.id)?.n || (l.called ? 1 : 0), answeredBy.get(l.id) ? (answeredBy.get(l.id)!.calls) : 0);

  // Show Dialed filter: OFF = not yet dialed, ON = dialed but not won. Won leads never show here.
  const modeLeads = useMemo(() => leads.filter(l => {
    if (l.pipeline_stage === "won") return false;
    // Won or Lost on another list (Dialer or texting) takes the firm off this list too.
    if (l.closed_out_at) return false;
    if (!showDialed) return !l.called || stickyDialed.has(l.id);
    if (!l.called) return false;
    const n = leadCalls.get(l.id)?.n || 1;
    const last = leadCalls.get(l.id)?.last || l.dialed_at;
    if (calledFilter === "1") return n === 1;
    if (calledFilter === "2") return n === 2;
    if (calledFilter === "3+") return n >= 3;
    if (calledFilter === "stale") return !last || Date.now() - Date.parse(last) > 7 * 86400_000;
    const a = answeredBy.get(l.id);
    if (calledFilter === "answered") return !!a?.answered;
    if (calledFilter === "never") return !a?.answered;
    if (calledFilter === "vm") return !!a?.voicemails;
    return true;
  }), [leads, showDialed, stickyDialed, leadCalls, calledFilter, answeredBy]);

  const lists = useMemo(() => {
    const map = new Map<string, number>();
    leads.forEach(l => {
      const name = l.list_name || "Uncategorized";
      if (!map.has(name)) map.set(name, 0);
    });
    modeLeads.forEach(l => {
      const name = l.list_name || "Uncategorized";
      map.set(name, (map.get(name) || 0) + 1);
    });
    // Areas with leads left first, in the order they're worked; finished areas and other lists after.
    const rank = (n: string) => listOrder[n.toLowerCase()] ?? Number.MAX_SAFE_INTEGER;
    return Array.from(map.entries()).sort((a, b) =>
      (a[1] > 0 ? 0 : 1) - (b[1] > 0 ? 0 : 1) || rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]));
  }, [leads, modeLeads, listOrder]);
  const isArea = useCallback((n: string) => n.toLowerCase() in listOrder, [listOrder]);
  // Open on the first area that still has leads to call, instead of everything mixed together.
  useEffect(() => {
    if (autoPicked.current || loading || !Object.keys(listOrder).length) return;
    autoPicked.current = true;
    const first = lists.find(([n, c]) => c > 0 && isArea(n));
    if (first && activeList === ALL_LIST) setActiveList(first[0]);
  }, [loading, listOrder, lists, isArea, activeList]);
  const nextArea = lists.find(([n, c]) => c > 0 && isArea(n) && n !== activeList)?.[0] ?? null;
  const activeAreaDone = activeList !== ALL_LIST && isArea(activeList) && (lists.find(([n]) => n === activeList)?.[1] ?? 0) === 0;
  const townRank = useCallback((l: Lead) => townOrder[`${l.city || ""}, ${String(l.state || "").toUpperCase()}`.toLowerCase()] ?? Number.MAX_SAFE_INTEGER, [townOrder]);

  // Each filter's counts respect the OTHER filters, so a number always equals what tapping it shows.
  const listLeads = useMemo(() => {
    const base = activeList === ALL_LIST ? modeLeads : modeLeads.filter(l => (l.list_name || "Uncategorized") === activeList);
    const rows = isRecruiterAcct ? filterByPlatforms(base, platforms) : base;
    // Recruiters: strongest signal first (tier, AdvizorPro-confirmed, more platforms, newest), then town by town.
    // Everyone else: town by town (queue order); stable, so the existing order is kept within a town.
    return rows.map((l, i) => [l, i] as const)
      .sort((a, b) => (isRecruiterAcct ? compareSignalLeads(a[0], b[0]) : 0) || townRank(a[0]) - townRank(b[0]) || a[1] - b[1]).map(([l]) => l);
  }, [modeLeads, activeList, townRank, isRecruiterAcct, platforms]);
  const platformCounts = useMemo(() => {
    const c: Record<string, number> = {};
    if (isRecruiterAcct) for (const l of modeLeads) for (const p of platformsOf(l)) c[p] = (c[p] || 0) + 1;
    return c;
  }, [modeLeads, isRecruiterAcct]);
  useEffect(() => {
    if (!isRecruiterAcct) return;
    const pools = [...new Set(leads.map((l) => l.signal_pool_id).filter((x): x is string => !!x && !(x in sigDet)))].slice(0, 400);
    const searches = [...new Set(leads.map((l) => l.search_id).filter((x): x is string => !!x && !(x in searchTitles)))];
    if (!pools.length && !searches.length) return;
    (async () => {
      const db = supabase as any;
      const add: Record<string, SignalDetail> = {};
      for (let i = 0; i < pools.length; i += 200) {
        const { data } = await db.from("firm_lead_pool").select("id, data, signals, last_signal_at").in("id", pools.slice(i, i + 200));
        for (const p of data || []) add[p.id] = signalDetail(p.data);
        setSigMeta((prev) => ({ ...prev, ...Object.fromEntries((data || []).map((p: any) => [p.id, { types: signalTypesOf(p.signals), last: p.last_signal_at || null }])) }));
      }
      for (const id of pools) if (!add[id]) add[id] = signalDetail(null);
      setSigDet((prev) => ({ ...prev, ...add }));
      if (searches.length) {
        // Dec 31 2026: the hiring firm rides along ("Lead Advisor for Harbor Wealth · Dallas"); Mike always sees it.
        const { data } = await db.from("firm_searches").select("id, title, location, hiring_firm").in("id", searches);
        setSearchTitles((prev) => ({ ...prev, ...Object.fromEntries((data || []).map((s: any) => [s.id, searchLabel(s)])) }));
      }
    })();
  }, [leads, isRecruiterAcct]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const cid = getAccountScope()?.clientId;
    if (!isRecruiterAcct || !cid) return;
    (async () => {
      const db = supabase as any;
      const [{ data: rs }, { data: hh }] = await Promise.all([
        db.from("firm_recruiter_settings").select("addons").eq("client_id", cid).maybeSingle(),
        db.from("firm_households").select("name").eq("client_id", cid).limit(5000),
      ]);
      setFeeTerms((rs?.addons?.fees as FeeTerms) || null);
      setKnownNames(new Set((hh || []).map((h: any) => recordKey(h.name)).filter(Boolean)));
    })();
  }, [isRecruiterAcct]);
  useEffect(() => {
    const cid = getAccountScope()?.clientId;
    if (!isRecruiterAcct || !cid || !leads.length) return;
    const keys = [...new Set(leads.map((l) => recordKey(l.business_name)).filter(Boolean))];
    const phones = [...new Set(leads.map((l) => String(l.phone || "").replace(/\D/g, "").slice(-10)).filter((x) => x.length === 10))];
    (async () => {
      const db = supabase as any;
      const hit = new Set<string>();
      for (let i = 0; i < keys.length; i += 300) {
        const { data } = await db.from("firm_crm_names").select("name_key").eq("client_id", cid).eq("provider", "loxo").in("name_key", keys.slice(i, i + 300));
        for (const r of data || []) hit.add("n:" + r.name_key);
      }
      for (let i = 0; i < phones.length; i += 300) {
        const { data } = await db.from("firm_crm_names").select("phone10").eq("client_id", cid).eq("provider", "loxo").in("phone10", phones.slice(i, i + 300));
        for (const r of data || []) hit.add("p:" + r.phone10);
      }
      setInLoxo(hit);
    })();
  }, [leads, isRecruiterAcct]);
  const isInLoxo = useCallback((l: Lead) => inLoxo.has("n:" + recordKey(l.business_name)) || inLoxo.has("p:" + String(l.phone || "").replace(/\D/g, "").slice(-10)), [inLoxo]);
  const rInfo = useCallback((l: Lead) => {
    const sd = l.signal_pool_id ? sigDet[l.signal_pool_id] : undefined;
    const meta = l.signal_pool_id ? sigMeta[l.signal_pool_id] : undefined;
    const u = urgency(l, sd, meta?.last || null);
    const fee = estFee(l, sd, feeTerms);
    return { sd, meta, u, fee, aum: sd?.firm?.aum ?? null, gap: bookAum(l, sd) || 0 };
  }, [sigDet, sigMeta, feeTerms]);
  const okNiche = useCallback((l: Lead) => activeNiche === ALL_NICHES || nicheOf(l) === activeNiche, [activeNiche]);
  const okState = useCallback((l: Lead) => activeState === ALL_STATES || stateOf(l) === activeState, [activeState]);
  const okCity = useCallback((l: Lead) => activeCity === ALL_CITIES || cityOf(l) === activeCity, [activeCity]);
  const countBy = (rows: Lead[], key: (l: Lead) => string) => {
    const map = new Map<string, number>();
    rows.forEach(l => map.set(key(l), (map.get(key(l)) || 0) + 1));
    return map;
  };
  const niches = useMemo(() => Array.from(countBy(listLeads.filter(l => okState(l) && okCity(l)), nicheOf).entries())
    .sort((a, b) => nicheRank(a[0]) - nicheRank(b[0]) || b[1] - a[1] || a[0].localeCompare(b[0])), [listLeads, okState, okCity]);
  const placeSort = (a: [string, number], b: [string, number]) =>
    (a[0] === NO_PLACE ? 1 : 0) - (b[0] === NO_PLACE ? 1 : 0) || a[0].localeCompare(b[0]);
  const states = useMemo(() => Array.from(countBy(listLeads.filter(okNiche), stateOf).entries()).sort(placeSort), [listLeads, okNiche]);
  const cities = useMemo(() => Array.from(countBy(listLeads.filter(l => okNiche(l) && okState(l)), cityOf).entries()).sort(placeSort),
    [listLeads, okNiche, okState]);
  // A saved filter that no longer exists here falls back to "all".
  useEffect(() => {
    if (loading) return;
    if (activeNiche !== ALL_NICHES && !niches.some(([n]) => n === activeNiche)) setActiveNiche(ALL_NICHES);
    if (activeState !== ALL_STATES && !states.some(([n]) => n === activeState)) setActiveState(ALL_STATES);
    if (activeCity !== ALL_CITIES && !cities.some(([n]) => n === activeCity)) setActiveCity(ALL_CITIES);
  }, [niches, states, cities, activeNiche, activeState, activeCity, loading]);
  const filtersOn = activeNiche !== ALL_NICHES || activeState !== ALL_STATES || activeCity !== ALL_CITIES;
  const clearFilters = () => { setActiveNiche(ALL_NICHES); setActiveState(ALL_STATES); setActiveCity(ALL_CITIES); };

  // A saved view sent from Lead Organization: work exactly those leads, in that order, until cleared.
  const [queue, setQueue] = useState<{ name: string; ids: string[] } | null>(() => {
    try { const q = JSON.parse(sessionStorage.getItem("nl_dialer_queue") || "null"); return q && Array.isArray(q.ids) && q.ids.length ? q : null; } catch { return null; }
  });
  const clearQueue = () => { try { sessionStorage.removeItem("nl_dialer_queue"); } catch { /* ignore */ } setQueue(null); };
  const visibleLeads = useMemo(() => {
    if (queue) {
      const byId = new Map(leads.map((l) => [l.id, l]));
      return queue.ids.map((id) => byId.get(id)).filter(Boolean) as typeof leads;
    }
    let base = filtersOn ? listLeads.filter(l => okNiche(l) && okState(l) && okCity(l)) : listLeads;
    if (isRecruiterAcct) {
      if (rType !== "all" || rAum !== "all" || rCust !== "all") base = base.filter((l) => {
        const sd = l.signal_pool_id ? sigDet[l.signal_pool_id] : undefined;
        const meta = l.signal_pool_id ? sigMeta[l.signal_pool_id] : undefined;
        return (rType === "all" || (meta?.types || []).includes(rType) || (rType === "lane:" + l.signal_lane))
          && (rAum === "all" || aumBand(sd?.firm?.aum) === rAum)
          && (rCust === "all" || (sd?.firm?.custodians || []).includes(rCust));
      });
      if (rSort !== "signal" && aumSort === "off") {
        const key = (l: Lead) => { const r = rInfo(l); return rSort === "urgency" ? r.u.score : rSort === "fee" ? (r.fee?.amount || 0) : rSort === "gap" ? r.gap : Date.parse(r.meta?.last || (l as any).created_at || "") || 0; };
        return [...base].sort((a, b) => key(b) - key(a));
      }
    }
    if (aumSort !== "off") {
      const aumOf = (l: any) => { const v = l.pool_firm_id ? detailsByLead[l.id]?.firm?.aum : l.signal_pool_id ? sigDet[l.signal_pool_id]?.firm?.aum : null; return v != null && isFinite(v) ? Number(v) : 0; };
      const dir = aumSort === "asc" ? 1 : -1;
      return [...base].sort((a, b) => (aumOf(a) - aumOf(b)) * dir);
    }
    if (!showDialed) return base;
    // Most recently dialed first; legacy rows with no dialed_at go last (stable).
    // Stale view: longest since the last call first; otherwise most recently called first.
    const lastOf = (l: Lead) => { const t = leadCalls.get(l.id)?.last || l.dialed_at; return t ? Date.parse(t) : -Infinity; };
    if (calledFilter === "stale") return [...base].sort((a, b) => lastOf(a) - lastOf(b));
    return [...base].sort((a, b) => {
      const ta = lastOf(a);
      const tb = lastOf(b);
      if (ta === tb) return 0;
      return tb > ta ? 1 : -1;
    });
  }, [queue, leads, listLeads, filtersOn, okNiche, okState, okCity, showDialed, aumSort, detailsByLead, leadCalls, calledFilter, isRecruiterAcct, rType, rAum, rCust, rSort, sigDet, sigMeta, rInfo]);

  useEffect(() => { if (!highlightId) setRenderCount(PAGE); }, [activeList, activeNiche, activeState, activeCity, showDialed, aumSort]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) setRenderCount((n) => n + PAGE);
    }, { rootMargin: "900px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [renderCount, visibleLeads.length]);

  // Search by owner, business name, or any phone number (front desk, owner, or any decision maker at a pool firm).
  const searchDigits = ownerSearch.replace(/\D/g, "");
  const isPhoneSearch = searchDigits.length >= 4 && /^[\d\s()+.-]+$/.test(ownerSearch.trim());
  const [contactHits, setContactHits] = useState<{ lead_id: string; matched_name: string | null; matched_phone: string | null }[]>([]);
  useEffect(() => {
    if (!isPhoneSearch) { setContactHits([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      const { data } = await (supabase as any).rpc("nl_dialer_find_by_phone", { _digits: searchDigits });
      if (!cancelled) setContactHits(data || []);
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [isPhoneSearch, searchDigits]);
  const searchMatches = useMemo(() => {
    const q = ownerSearch.trim().toLowerCase();
    if (!q) return [] as (Lead & { matchNote?: string })[];
    const digitsOf = (v?: string | null) => (v || "").replace(/\D/g, "");
    const out = new Map<string, Lead & { matchNote?: string }>();
    for (const l of leads) {
      if (out.size >= 8) break;
      if (isPhoneSearch) {
        const hit = [l.front_desk_phone, l.owner_direct_phone, l.phone].find(v => digitsOf(v).includes(searchDigits));
        if (hit) out.set(l.id, { ...l, matchNote: hit });
      } else if ((l.owner_name || "").toLowerCase().includes(q) || (l.business_name || "").toLowerCase().includes(q)) {
        out.set(l.id, l);
      }
    }
    if (isPhoneSearch) {
      const byId = new Map(leads.map(l => [l.id, l]));
      for (const h of contactHits) {
        if (out.size >= 8) break;
        const l = byId.get(h.lead_id);
        if (l && !out.has(l.id)) out.set(l.id, { ...l, matchNote: [h.matched_name, h.matched_phone].filter(Boolean).join(" · ") });
      }
    }
    return [...out.values()];
  }, [leads, ownerSearch, isPhoneSearch, searchDigits, contactHits]);

  const jumpToLead = useCallback((lead: Lead) => {
    if (lead.pipeline_stage === "won") {
      setOwnerSearch("");
      toast({
        title: `${lead.business_name} is Won`,
        description: "Won leads live in My Leads under the Won tab.",
        action: <ToastAction altText="Open My Leads" onClick={() => navigate("/employee/leads")}>Open My Leads</ToastAction>,
      });
      return;
    }
    setShowDialed(!!lead.called);
    if (activeNiche !== ALL_NICHES && nicheOf(lead) !== activeNiche) setActiveNiche(ALL_NICHES);
    if (activeState !== ALL_STATES && stateOf(lead) !== activeState) setActiveState(ALL_STATES);
    if (activeCity !== ALL_CITIES && cityOf(lead) !== activeCity) setActiveCity(ALL_CITIES);
    if (lead.list_name && (lead.list_name || "Uncategorized") !== activeList) {
      setActiveList(lead.list_name || "Uncategorized");
    } else if (!lead.list_name && activeList !== ALL_LIST && activeList !== "Uncategorized") {
      setActiveList(ALL_LIST);
    }
    setOwnerSearch("");
    setHighlightId(lead.id);
    setRenderCount(100000); // make sure the row exists before scrolling to it
    setTimeout(() => {
      rowRefs.current[lead.id]?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);
    setTimeout(() => setHighlightId(null), 2400);
  }, [activeList, activeNiche, activeState, activeCity, navigate]);


  const stats = useMemo(() => {
    const counts: Record<string, number> = Object.fromEntries(ALL_OUTCOMES.map(o => [o.label, 0]));
    let total = 0;
    const visibleIds = new Set(visibleLeads.map(l => l.id));
    for (const o of outcomes) {
      if ((activeList !== ALL_LIST || filtersOn) && (!o.lead_id || !visibleIds.has(o.lead_id))) continue;
      total += 1;
      if (counts[o.outcome] !== undefined) counts[o.outcome] += 1;
    }
    return { total, counts };
  }, [outcomes, visibleLeads, activeList, filtersOn]);

  // Dec 23 2026: calls/outcomes per lead in the last 24 hours, for the 3-per-day cap (voiceRules).
  const attemptsToday = useMemo(() => {
    const m = new Map<string, number>(); const cut = Date.now() - 86_400_000;
    for (const o of outcomes) if (o.lead_id && o.logged_at && Date.parse(o.logged_at) > cut) m.set(o.lead_id, (m.get(o.lead_id) || 0) + 1);
    return m;
  }, [outcomes]);

  const callCounts = useMemo(() => {
    const buckets: Array<"today" | "week" | "month" | "all"> = ["today", "week", "month", "all"];
    const result: Record<"today" | "week" | "month" | "all", number> = {} as any;
    for (const b of buckets) {
      result[b] = dialLog.filter(d => inBucket(d.dialed_at, b)).length;
    }
    return result;
  }, [dialLog]);

  // Connect rate = calls where they reached the owner or a decision maker ÷ dials. Dials per meeting = dials ÷ first meetings booked.
  const effectiveness = useMemo(() => {
    const calc = (b: "week" | "month" | "all") => {
      const dials = dialLog.filter(d => inBucket(d.dialed_at, b)).length;
      // Their calls back to us aren't the rep's dials, so they stay out of the connect rate.
      const talks = outcomes.filter(o => inBucket(o.logged_at, b) && o.direction !== "inbound" && !NO_CONNECT.has(o.outcome)).length;
      const meetings = firstMeetings.filter(m => inBucket(m, b)).length;
      return {
        dials, talks, meetings,
        connect: dials ? Math.round((talks / dials) * 1000) / 10 : null,
        perMeeting: meetings ? Math.round((dials / meetings) * 10) / 10 : null,
      };
    };
    return { week: calc("week"), month: calc("month"), all: calc("all") };
  }, [dialLog, outcomes, firstMeetings]); // eslint-disable-line react-hooks/exhaustive-deps
  const [effRange, setEffRange] = useState<"week" | "month" | "all">("month");

  // Flag do-not-call numbers among the rep's own (non-pool) leads.
  useEffect(() => {
    if (getAccountScope()) return; // Dec 31 2026 (Niko): firm accounts call without do-not-call blocks
    const nums = Array.from(new Set(leads.filter(l => !l.pool_firm_id).flatMap(l => getLeadPhones(l).map(p => String(p.number)))));
    if (!nums.length) return;
    let cancelled = false;
    (async () => {
      const found = new Set<string>();
      for (let i = 0; i < nums.length; i += 500) {
        const { data } = await (supabase as any).rpc("nl_dnc_flags", { _phones: nums.slice(i, i + 500) });
        (data || []).forEach((d: any) => found.add(String(typeof d === "string" ? d : Object.values(d)[0])));
      }
      if (!cancelled) setDncDigits(found);
    })();
    return () => { cancelled = true; };
  }, [leads.length]);

  // Calling-hours gate for every tap-to-call link in the table (the lead sheet has its own copy of this check).
  const hoursGuard = (e: React.MouseEvent, state: string | null | undefined) => {
    const block = callingHoursBlock(state);
    if (!block) return true;
    e.preventDefault();
    e.stopPropagation();
    toast({ title: "Can't call right now", description: block, variant: "destructive" });
    return false;
  };
  /** Blocks a call while the last call (to another lead) still has no outcome; otherwise marks this call pending. */
  const outcomeGuard = (e: React.MouseEvent | null, lead: { id: string; business_name?: string | null }) => {
    const block = callBlockedBy(pendingCall, lead.id);
    if (block) {
      e?.preventDefault();
      e?.stopPropagation();
      toast({ title: "Log the last call first", description: block, variant: "destructive" });
      return false;
    }
    setPendingCall({ leadId: lead.id, name: lead.business_name || "this lead", at: Date.now() });
    return true;
  };

  const recordDial = useCallback(async (leadId: string) => {
    if (!userId) return;
    recentDials.current.set(leadId, Date.now());
    const nowIso = new Date().toISOString();
    setDialLog(prev => [{ dialed_at: nowIso }, ...prev]);
    const { data: row, error } = await (supabase as any).from("nl_bdr_dial_log").insert({
      bdr_user_id: userId,
      lead_id: leadId,
      dialed_at: nowIso,
    }).select("id").maybeSingle();
    if (error) {
      setDialLog(prev => prev.filter(d => d.dialed_at !== nowIso));
      return null;
    }
    setLeadCalls(prev => { const m = new Map(prev); const c = m.get(leadId); m.set(leadId, { n: (c?.n || 0) + 1, last: nowIso }); return m; });
    // Dec 9 2026 (Niko): the first dial of the day logs it as a worked day — with the time and his browser's
    // time zone — so nobody has to switch anything on. Duplicates are ignored by setWorked.
    const today = isoDay(new Date());
    if (workedLogged.current !== today) {
      workedLogged.current = today;
      setWorked(userId, new Date(), true).catch(() => { workedLogged.current = ""; });
    }
    return (row?.id as string) || null;
  }, [userId]);

  // In-app calling (Dec 23 2026): when ready for this account, number links call from the browser instead of the phone's dialer.
  const voiceClientId = getAccountScope()?.clientId ?? null;
  const [voice, setVoice] = useState<{ ready: boolean }>({ ready: false });
  useEffect(() => { voiceStatus(voiceClientId).then(setVoice); }, [voiceClientId]);
  const appDial = useCallback((ev: { defaultPrevented: boolean; preventDefault: () => void }, lead: Lead, number: string) => {
    if (!voice.ready || ev.defaultPrevented) return;
    ev.preventDefault();
    startCall({ leadId: lead.id, leadName: (lead as any).owner_name || lead.business_name, clientId: voiceClientId, to: number }).catch(() => {});
  }, [voice.ready, voiceClientId]);

  const logPoolCall = useCallback((lead: Lead, contactId: string | null, phone: string, kind: "mobile" | "office" | "front_desk") => {
    recordDial(lead.id);
    (supabase as any).rpc("nl_log_call", {
      _lead_id: lead.id,
      _contact_id: contactId,
      _phone: phone,
      _phone_kind: kind,
      _outcome: null,
      _notes: null,
    }).then(() => refreshLeadDetails(lead.id)).catch((e: any) => console.warn("nl_log_call failed", e));
  }, [recordDial, refreshLeadDetails]);

  const toggleCalled = useCallback(async (lead: Lead) => {
    if (!userId) return;
    const next = !lead.called;
    const prevDialedAt = lead.dialed_at ?? null;
    const nextDialedAt = next ? new Date().toISOString() : null;
    setStickyDialed(prev => {
      const s = new Set(prev);
      if (next) s.add(lead.id); else s.delete(lead.id);
      return s;
    });
    if (next) {
      setTimeout(() => setStickyDialed(prev => {
        if (!prev.has(lead.id)) return prev;
        const s = new Set(prev); s.delete(lead.id); return s;
      }), 4000);
    }
    // Marking a lead dialed completes its callback once that callback is due (a future one is kept).
    const clearCb = next && !!lead.callback_at && new Date(lead.callback_at).getTime() <= Date.now();
    setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, called: next, dialed_at: nextDialedAt, ...(clearCb ? { callback_at: null } : {}) } : l));
    const { error } = await (supabase as any).from("nl_bdr_leads")
      .update({ called: next, dialed_at: nextDialedAt, ...(clearCb ? { callback_at: null } : {}) }).eq("id", lead.id).eq("user_id", userId);
    if (error) {
      setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, called: !next, dialed_at: prevDialedAt } : l));
      toast({ title: "Couldn't update", description: error.message, variant: "destructive" });
      return;
    }
    if (next) {
      // A tap-to-call click already logged this dial: don't count the same call twice.
      const last = recentDials.current.get(lead.id) || 0;
      if (Date.now() - last > 2 * 60_000) recordDial(lead.id);
      logDialerEvent({
        leadId: lead.id,
        businessName: lead.business_name,
        ownerName: lead.owner_name,
        notes: lead.notes,
      }).catch(() => {});
    }
  }, [userId, recordDial]);

  /** "Called" button: the first press marks the lead called (Called (1)); every later press logs another call
   *  (Called (2), (3)…). A tap on the phone number already logged that call, so a press within 2 minutes of it
   *  doesn't count twice. The last press can be undone for a few seconds. */
  const pressCalled = useCallback(async (lead: Lead) => {
    if (!userId) return;
    if (!lead.called) { await toggleCalled(lead); return; }
    const last = recentDials.current.get(lead.id) || 0;
    if (Date.now() - last < 2 * 60_000) { toast({ title: "Already counted", description: "That call was logged when you tapped the number." }); return; }
    const rowId = await recordDial(lead.id);
    const nowIso = new Date().toISOString();
    setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, dialed_at: nowIso } : l));
    (supabase as any).from("nl_bdr_leads").update({ dialed_at: nowIso }).eq("id", lead.id).eq("user_id", userId).then(() => {});
    if (rowId) { setJustCalled({ leadId: lead.id, rowId }); setTimeout(() => setJustCalled((j) => (j?.rowId === rowId ? null : j)), 6000); }
  }, [userId, toggleCalled, recordDial]);
  const undoCall = useCallback(async () => {
    if (!justCalled) return;
    const { leadId, rowId } = justCalled;
    setJustCalled(null);
    const { error } = await (supabase as any).from("nl_bdr_dial_log").delete().eq("id", rowId);
    if (error) return toast({ title: "Couldn't undo", description: error.message, variant: "destructive" });
    recentDials.current.delete(leadId);
    setLeadCalls(prev => { const m = new Map(prev); const c = m.get(leadId); if (c) m.set(leadId, { ...c, n: Math.max(1, c.n - 1) }); return m; });
  }, [justCalled]);

  const saveNotes = useCallback(async (lead: Lead, value: string) => {
    if (!userId) return;
    if ((lead.notes || "") === value) return;
    const prev = lead.notes;
    setLeads(p => p.map(l => l.id === lead.id ? { ...l, notes: value } : l));
    const { error } = await (supabase as any).from("nl_bdr_leads")
      .update({ notes: value }).eq("id", lead.id).eq("user_id", userId);
    if (error) {
      setLeads(p => p.map(l => l.id === lead.id ? { ...l, notes: prev } : l));
      toast({ title: "Couldn't save notes", description: error.message, variant: "destructive" });
    }
  }, [userId]);

  const setOutcomeFor = useCallback(async (lead: Lead, label: string, callbackAt?: string | null, mode?: "replace" | "add") => {
    if (!userId || !label) return;
    const def = ALL_OUTCOMES.find(o => o.label === label);
    if (!def) return;
    const inbound = inboundFor === lead.id;
    if (def.label === "Schedule Callback" && !callbackAt) {
      // Open the date/time picker; actual save happens after confirmation
      const now = new Date();
      now.setDate(now.getDate() + 1);
      setCallbackLead(lead);
      setCallbackDate(now.toISOString().slice(0, 10));
      setCallbackTime("10:00");
      return;
    }
    // Dec 18 2026: a different outcome within CORRECTION_MINUTES of the last one on this lead → ask first.
    const prev = outcomes.find(o => o.lead_id === lead.id);
    if (!mode && !inbound && prev && prev.direction !== "inbound" && prev.outcome !== label && prev.logged_at
        && Date.now() - Date.parse(prev.logged_at) < CORRECTION_MINUTES * 60_000) {
      setOutcomeChoice({ lead, label, callbackAt, prev });
      return;
    }
    setSavingId(lead.id);
    setLatestOutcomeByLead(prev => ({ ...prev, [lead.id]: label }));
    const optimistic: OutcomeRow = { lead_id: lead.id, outcome: label, objection_type: def.objection, logged_at: new Date().toISOString(), direction: inbound ? "inbound" : "outbound" };
    setOutcomes(prev => [optimistic, ...prev]);
    if (inbound) setInboundFor(null);
    if (callbackAt) {
      setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, callback_at: callbackAt } : l));
    }
    try {
      const { data: saved, error } = await (supabase as any).from("bdr_call_outcomes").insert({
        bdr_user_id: userId,
        client_id: ownerClientId(clientId),
        lead_id: lead.id,
        outcome: def.label,
        objection_type: def.objection,
        direction: inbound ? "inbound" : "outbound",
      }).select("id, logged_at").maybeSingle();
      if (error) throw error;
      if (saved?.id) setOutcomes(p => p.map(o => (o === optimistic ? { ...o, id: saved.id, logged_at: saved.logged_at || o.logged_at } : o)));
      if (mode === "replace" && outcomeChoice?.prev?.id) {
        // A correction: the earlier outcome on this call is removed, so it isn't counted twice.
        const old = outcomeChoice.prev;
        await (supabase as any).from("bdr_call_outcomes").delete().eq("id", old.id);
        setOutcomes(p => p.filter(o => o.id !== old.id));
      }
      if (!inbound && (def.label !== "Schedule Callback" || callbackAt)) setPendingCall(afterOutcome(pendingCall, lead.id));
      // Dec 26 2026 (Niko · cold calling): in a firm account the outcome also schedules the next try (or a 90-day
      // rest), unlocks texting on "OK to Text", and puts "Asked Not to Be Called" on the firm's Do Not Call list.
      if (getAccountScope()?.clientId) afterFirmOutcome(lead as any, def.label, outcomes.filter(o => o.lead_id === lead.id).length + 1).then((patch) => {
        if (patch) setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, intake: patch } as any : l));
      }).catch(() => {});
      // Stage only moves on form completion / lost meetings — dialer outcomes never change it.
      const pipelineStage = lead.pipeline_stage || "cold";
      // Logging an outcome never moves the lead to "dialed" — only the Mark Dialed switch does.
      const leadPatch: Record<string, unknown> = {};
      if (callbackAt) {
        leadPatch.callback_at = callbackAt;
        leadPatch.callback_set_at = new Date().toISOString();
      } else if (def.label !== "Schedule Callback" && lead.callback_at && new Date(lead.callback_at).getTime() <= Date.now()) {
        // Logging a new outcome on a lead whose callback is due completes that callback.
        leadPatch.callback_at = null;
        setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, callback_at: null } : l));
      }
      if (Object.keys(leadPatch).length) {
        const { error: patchErr } = await (supabase as any).from("nl_bdr_leads")
          .update(leadPatch).eq("id", lead.id).eq("user_id", userId);
        if (patchErr) {
          setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, callback_at: lead.callback_at ?? null } : l));
          toast({ title: "Outcome saved, but the callback time didn't", description: patchErr.message, variant: "destructive" });
        }
      }
      logDialerEvent({
        leadId: lead.id,
        businessName: lead.business_name,
        ownerName: lead.owner_name,
        outcome: def.label,
        stage: pipelineStage,
        notes: lead.notes,
      }).catch(() => {});
      if (def.objection) {
        const { count } = await (supabase as any)
          .from("bdr_call_outcomes")
          .select("id", { count: "exact", head: true })
          .eq("bdr_user_id", userId)
          .eq("objection_type", def.objection);
        if (count === 50) {
          toast({
            title: "🎉 Training module unlocked",
            description: `You've logged 50 "${def.objection}" objections. The extension training module is now unlocked.`,
          });
        } else {
          toast({ title: "Outcome logged", description: count ? `${count}/50 toward ${def.objection} unlock.` : undefined });
        }
      } else if (def.label === "Schedule Callback" && callbackAt) {
        toast({ title: "Callback scheduled", description: new Date(callbackAt).toLocaleString() });
      } else {
        toast({ title: mode === "replace" ? `Changed to ${def.label}` : inbound ? "Logged their call back" : "Outcome logged" });
      }
    } catch (e: any) {
      setOutcomes(prev => prev.filter(o => o !== optimistic));
      toast({ title: "Failed to log outcome", description: e.message, variant: "destructive" });
    } finally {
      setSavingId(null);
    }
  }, [userId, clientId, recordDial, pendingCall, setPendingCall, outcomes, inboundFor, outcomeChoice]);

  const confirmCallback = useCallback(async () => {
    if (!callbackLead || !callbackDate || !callbackTime) return;
    const iso = new Date(`${callbackDate}T${callbackTime}`).toISOString();
    const lead = callbackLead;
    setCallbackLead(null);
    await setOutcomeFor(lead, "Schedule Callback", iso);
  }, [callbackLead, callbackDate, callbackTime, setOutcomeFor]);

  const handleDeleteLead = async (lead: Lead) => {
    if (!userId) return;
    if (lead.crm_deal_id) {
      const { data: deal } = await (supabase as any).from("crm_deals")
        .select("pay_sign_status, service_agreement_envelope_id, provisioned_client_id").eq("id", lead.crm_deal_id).maybeSingle();
      if (deal && (deal.provisioned_client_id || deal.service_agreement_envelope_id || ["signed", "paid", "complete", "completed"].includes(String(deal.pay_sign_status || "").toLowerCase()))) {
        toast({ title: "Can't delete this lead", description: "It has a contract or client attached. Ask an admin to remove it.", variant: "destructive" });
        return;
      }
    }
    if (!(await askConfirm("Remove lead", `Remove "${lead.business_name}" from your leads? Its calls, meetings and notes stay on record.`))) return;
    setLeads(prev => prev.filter(l => l.id !== lead.id));
    const { error } = await (supabase as any).from("nl_bdr_leads").delete().eq("id", lead.id).eq("user_id", userId);
    if (error) {
      toast({ title: "Couldn't delete lead", description: error.message, variant: "destructive" });
      setLeads(prev => [...prev, lead]);
      return;
    }
    // History is never erased: the database keeps a worked lead (and its deal, calls and meetings) as released.
    toast({ title: "Lead removed", description: lead.business_name });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="h-6 w-6 animate-spin text-white/40" />
      </div>
    );
  }

  if (!leads.length) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-2xl font-bold text-white">Dialer</h1>{!getAccountScope() && <CommissionAllowedButton />}</div>
        <Card className="border-0 bg-white/[0.04]">
          <CardContent className="p-8 text-center">
            <p className="text-white/50 text-sm">No leads in your queue. Add leads from the My Leads page to start dialing.</p>
            <Button className="mt-4" onClick={() => navigate("/employee/leads")}>Go to My Leads</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Dec 31 2026 (Niko): firm accounts count their own buttons (recruiting outcomes, or the firm's edited ones).
  const CAT_TONE: Record<string, string> = { closed: "hsl(142,72%,42%)", positive: "hsl(168,76%,48%)", no_contact: "hsl(215,14%,55%)", objection: "hsl(38,92%,55%)" };
  const FIRM_PILLS: { label: string; key: string; tone: string }[] | null = getAccountScope()
    ? [{ label: "Total Calls", key: "__total__", tone: "hsl(211,96%,60%)" }, ...ALL_OUTCOMES.map((o) => ({ label: o.label, key: o.label, tone: o.label === "Lost" ? "hsl(0,72%,55%)" : CAT_TONE[o.category] || "hsl(0,0%,70%)" }))]
    : null;
  const STAT_PILLS: { label: string; key: string; tone: string }[] = FIRM_PILLS || [
    { label: "Total Calls", key: "__total__", tone: "hsl(211,96%,60%)" },
    { label: "Won", key: "Won", tone: "hsl(142,72%,42%)" },
    { label: "Lost", key: "Lost", tone: "hsl(0,72%,55%)" },
    { label: "Will Reach Out", key: "Said They Would Reach Out", tone: "hsl(168,76%,48%)" },
    { label: "No Answer", key: "Didn't Answer", tone: "hsl(215,14%,55%)" },
    { label: "Voicemail", key: "Left a Voicemail", tone: "hsl(215,30%,65%)" },
    { label: "Callbacks", key: "Schedule Callback", tone: "hsl(190,90%,55%)" },
    { label: "Gatekeeper", key: "Gatekeeper", tone: "hsl(38,92%,55%)" },
    { label: "Didn't Get Past Gatekeeper", key: "Didn't Get Past Gatekeeper", tone: "hsl(28,90%,55%)" },
    { label: "Not Interested", key: "Not Interested", tone: "hsl(0,0%,70%)" },
    { label: "Don't See the Value", key: "Don't See the Value", tone: "hsl(0,0%,60%)" },
    { label: "Need to Think", key: "Need to Think", tone: "hsl(48,96%,55%)" },
    { label: "Need to Talk to Someone", key: "Need to Talk to Someone", tone: "hsl(48,80%,45%)" },
    { label: "Too Expensive", key: "Too Expensive", tone: "hsl(280,80%,65%)" },
    { label: "What's Your Pricing", key: "What's Your Pricing", tone: "hsl(280,60%,55%)" },
    { label: "Bad Experience", key: "Bad Experience", tone: "hsl(15,80%,60%)" },
    { label: "Already Have Someone", key: "Already Have Someone", tone: "hsl(15,60%,50%)" },
    { label: "In-House Team", key: "In-House Team", tone: "hsl(25,70%,55%)" },
    { label: "Stacked Objections", key: "Stacked Objections", tone: "hsl(187,80%,55%)" },
  ];

  return (
    // Spans the full screen width and clips sideways overflow, so a sideways swipe only ever moves the table (never the page).
    <div className="space-y-4 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10" style={{ overflowX: "clip" }}>
      <LeadQuickSheet lead={quickLead} onClose={() => setQuickLead(null)} />
      {isRecruiterAcct && <RecruiterFeesDialog open={feesOpen} onClose={() => setFeesOpen(false)} initial={feeTerms} onSaved={(f) => setFeeTerms(f)} />}
      {getAccountScope()?.firmType === "recruiter" && <ShortfallBanner />}
      {voice.ready && <CallBar firmName={getAccountScope()?.name?.replace(/\s*·.*$/, "")} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Dialer</h1>
          <p className="text-xs text-white/50 mt-1">{visibleLeads.length} lead{visibleLeads.length !== 1 ? "s" : ""} {activeList !== ALL_LIST && `in "${activeList}"`}{activeNiche !== ALL_NICHES && ` · ${activeNiche}`}{activeCity !== ALL_CITIES && ` · ${activeCity}`}{activeState !== ALL_STATES && ` · ${activeState}`}</p>
        </div>
        <div className="flex items-center gap-2">
          {!getAccountScope() && <CommissionAllowedButton />}
          {getAccountScope() && <CallAppPicker />}
          {getAccountScope() && <BookingLinkButton />}
          {/* Dec 29 2026 (Niko): every firm type gets the Start dialing guide; financial firms have it in FirmDialerBoard's toolbar. */}
          {getAccountScope() && !(PERSON_DIALER_TYPES.has(String(getAccountScope()?.firmType || "")) && getAccountScope()?.firmType !== "recruiter") && <FirmDialReady leadCount={leads.length} />}
          {getAccountScope() ? <FirmCallScript hasBusinessLeads={(leads as any[]).some((l) => l.intake?.kind === "business" || l.contact_basis === "b2b_public")} /> : <CallScript />}
          <Button variant="ghost" size="sm" onClick={() => navigate(getAccountScope() ? "/firm/training" : "/employee/training")} className="text-white/60">
            <BookOpen className="h-4 w-4 mr-1" /> Training
          </Button>
        </div>
      </div>

      {/* Dec 23 2026 (Niko): financial firms get lanes, Today's 10 and the pre-call briefing (FirmDialerBoard). */}
      {getAccountScope() && PERSON_DIALER_TYPES.has(String(getAccountScope()?.firmType || "")) && getAccountScope()?.firmType !== "recruiter" && (
        <FirmDialerBoard leads={leads as any} outcomes={outcomes as any} onOpen={(l) => setQuickLead(l as any)}
          onCall={(l) => { const num = (l as any).owner_direct_phone || l.phone || (l as any).front_desk_phone; if (!num) return; recordDial(l.id); if (voice.ready) { startCall({ leadId: l.id, leadName: (l as any).owner_name || l.business_name, clientId: voiceClientId, to: num }).catch(() => {}); return; } window.location.href = `tel:${num}`; }} />
      )}

      {queue && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm"
          style={{ background: "hsla(197,100%,55%,.12)", border: "1px solid hsla(197,100%,60%,.45)" }}>
          <span className="text-white">Working view <b>{queue.name}</b> · {visibleLeads.length} lead{visibleLeads.length !== 1 ? "s" : ""} in order</span>
          <button onClick={clearQueue} className="rounded-md border border-white/20 px-2.5 py-1 text-xs font-semibold text-white/80 hover:text-white">Clear · back to all lists</button>
        </div>
      )}

      {/* Owner search */}
      <div className="relative">
        <div className="flex items-center h-10 rounded-lg px-3 gap-2"
          style={{ background: "hsla(215,35%,10%,.8)", border: "1px solid hsla(211,96%,60%,.18)" }}>
          <Search className="h-4 w-4 text-white/40 shrink-0" />
          <input
            value={ownerSearch}
            onChange={(e) => setOwnerSearch(e.target.value)}
            placeholder="Search owner, business, or phone number..."
            className="bg-transparent outline-none text-sm text-white placeholder:text-white/35 w-full"
          />
          {ownerSearch && (
            <button onClick={() => setOwnerSearch("")} className="text-white/40 hover:text-white/70 shrink-0" aria-label="Clear search">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {ownerSearch.trim() && (
          <div className="absolute z-40 mt-1 w-full rounded-lg overflow-hidden shadow-lg"
            style={{ background: "hsl(215,35%,10%)", border: "1px solid hsla(211,96%,60%,.25)" }}>
            {searchMatches.length === 0 ? (
              <div className="px-3 py-3 text-xs text-white/40">No leads match "{ownerSearch}".</div>
            ) : searchMatches.map(m => (
              <button key={m.id} onClick={() => jumpToLead(m)}
                className="w-full text-left px-3 py-2 hover:bg-white/[0.06] transition-colors border-b border-white/5 last:border-b-0">
                <div className="text-sm text-white break-words">{stripLeadFlags(m.owner_name) || <span className="italic text-white/40">No owner name</span>}</div>
                <div className="text-[11px] text-white/50 break-words">{m.business_name}{m.list_name ? ` · ${m.list_name}` : ""}</div>
                {m.matchNote && <div className="text-[11px] text-[hsl(197,100%,68%)] break-words">Number: {m.matchNote}</div>}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Call count summary */}

      {/* Phones: 2 × 2 so nothing runs off the screen; computers: one row */}
      <div>
        <div className="grid-preserve grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { label: "Today", key: "today" as const, tone: "hsl(211,96%,60%)" },
            { label: "This Week", key: "week" as const, tone: "hsl(152,76%,55%)" },
            { label: "This Month", key: "month" as const, tone: "hsl(43,96%,65%)" },
            { label: "Total Calls", key: "all" as const, tone: "hsl(262,80%,72%)" },
          ].map(p => (
            <div key={p.key}
              className="rounded-lg px-3 py-2 flex flex-col justify-between min-w-0"
              style={{ background: "hsla(215,35%,10%,.8)", border: `1px solid ${p.tone}33` }}>
              <span className="text-[9px] uppercase tracking-wider leading-tight text-white/55 line-clamp-2">{p.label}</span>
              <span className="text-lg font-bold mt-1" style={{ color: p.tone }}>{callCounts[p.key]}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Effectiveness: connect rate and dials per meeting */}
      <div className="grid-preserve grid grid-cols-2 gap-2">
        {(() => {
          const e = effectiveness[effRange];
          return ([
            { label: "Connect rate", value: e.connect == null ? "—" : `${e.connect}%`, sub: `${e.talks} conversations / ${e.dials} dials`, tone: "hsl(168,76%,48%)" },
            { label: "Dials per meeting", value: e.perMeeting == null ? "—" : String(e.perMeeting), sub: `${e.dials} dials / ${e.meetings} first meetings`, tone: "hsl(28,90%,60%)" },
          ]).map(t => (
            <div key={t.label} className="rounded-lg px-3 py-2 min-w-0" style={{ background: "hsla(215,35%,10%,.8)", border: `1px solid ${t.tone}33` }}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[9px] uppercase tracking-wider text-white/55">{t.label}</span>
                {t.label === "Connect rate" && (
                  <select value={effRange} onChange={(ev) => setEffRange(ev.target.value as any)} aria-label="Period"
                    className="bg-transparent text-[10px] text-white/60 outline-none" style={{ colorScheme: "dark" }}>
                    <option value="week">This week</option><option value="month">This month</option><option value="all">All time</option>
                  </select>
                )}
              </div>
              <span className="block text-lg font-bold mt-1 tabular-nums" style={{ color: t.tone }}>{t.value}</span>
              <span className="block text-[10px] text-white/45 truncate">{t.sub}</span>
            </div>
          ));
        })()}
      </div>

      {/* Stats bar */}
      {/* 19 outcome counts: one row that scrolls sideways */}
      <div className="overflow-x-auto -mx-1 px-1">
        <div className="flex items-stretch gap-2 min-w-max pb-1">
          {STAT_PILLS.map(p => {
            const count = p.key === "__total__" ? stats.total : (stats.counts[p.key] || 0);
            return (
              <div key={p.key}
                className="rounded-lg px-3 py-2 flex flex-col justify-between min-w-[112px]"
                style={{ background: "hsla(215,35%,10%,.8)", border: `1px solid ${p.tone}33` }}>
                <span className="text-[9px] uppercase tracking-wider leading-tight text-white/55 line-clamp-2">{p.label}</span>
                <span className="text-lg font-bold mt-1" style={{ color: p.tone }}>{count}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Show Dialed toggle */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={showDialed}
          aria-label="Show called leads"
          onClick={() => setShowDialed(v => !v)}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[36px]"
          style={{
            background: showDialed ? "hsla(211,96%,56%,.15)" : "hsla(215,35%,10%,.6)",
            color: showDialed ? "hsl(211,96%,72%)" : "hsl(0,0%,70%)",
            border: `1px solid ${showDialed ? "hsla(211,96%,56%,.4)" : "hsla(211,96%,60%,.12)"}`,
          }}
        >
          <span className="relative inline-block h-4 w-7 rounded-full transition-colors" style={{ background: showDialed ? "hsl(211,96%,56%)" : "hsla(0,0%,100%,.2)" }}>
            <span className="absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all" style={{ left: showDialed ? 14 : 2 }} />
          </span>
          Called
        </button>
        <WonHistoryButton userId={userId} onOpenLead={() => navigate("/employee/leads?filter=stage:won")} />
        {showDialed && (
          <div className="flex flex-wrap gap-1" role="group" aria-label="Times called">
            {([["all", "All called"], ["1", "Called once"], ["2", "Twice"], ["3+", "3+ times"], ["answered", "Answered"], ["never", "Never answered"], ["vm", "Voicemail left"], ["stale", "Not called in 7+ days"]] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setCalledFilter(k)} aria-pressed={calledFilter === k}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold min-h-[32px] ${calledFilter === k ? "bg-[hsl(211,96%,56%)] text-white" : "border border-white/10 text-white/60 hover:text-white"}`}>{l}</button>
            ))}
          </div>
        )}
        <span className="text-[11px] text-white/40">
          {showDialed ? (calledFilter === "stale" ? "Called before, longest since the last call first" : "Called, not yet won: most recently called first") : "Not called yet"}
        </span>
      </div>

      {/* Platform lists (recruiters): tap one or more to dial them together */}
      {isRecruiterAcct && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] uppercase tracking-wider text-white/40 mr-1">Platforms</span>
          <button onClick={() => setPlatforms([])}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${platforms.length === 0 ? "border-[hsla(211,96%,56%,.4)] bg-[hsla(211,96%,56%,.15)] text-[hsl(211,96%,72%)]" : "border-white/10 text-white/60"}`}>Every lead</button>
          {PLATFORMS.map((p) => {
            const on = platforms.includes(p.k);
            return (
              <button key={p.k} title={p.how}
                onClick={() => setPlatforms((cur) => on ? cur.filter((x) => x !== p.k) : [...cur, p.k])}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${on ? "border-[hsla(211,96%,56%,.4)] bg-[hsla(211,96%,56%,.15)] text-[hsl(211,96%,72%)]" : "border-white/10 text-white/60"}`}>
                {p.l}{p.core ? " ★" : ""} <span className="opacity-60 ml-0.5">{platformCounts[p.k] || 0}</span>
              </button>
            );
          })}
          {platforms.length > 1 && <span className="text-[11px] text-white/45">Combined · a lead on more than one shows once</span>}
        </div>
      )}

      {/* List tabs */}
      <div
        className="flex items-center gap-1.5 flex-nowrap overflow-x-auto -mx-1 px-1 pb-1"
        style={{ WebkitOverflowScrolling: "touch", overscrollBehaviorX: "contain" }}
      >
        <button
          onClick={() => setActiveList(ALL_LIST)}
          className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors"
          style={{
            background: activeList === ALL_LIST ? "hsla(211,96%,56%,.15)" : "hsla(215,35%,10%,.6)",
            color: activeList === ALL_LIST ? "hsl(211,96%,72%)" : "hsl(0,0%,70%)",
            border: `1px solid ${activeList === ALL_LIST ? "hsla(211,96%,56%,.4)" : "hsla(211,96%,60%,.12)"}`,
          }}
        >
          All Leads <span className="opacity-60 ml-1">{modeLeads.length}</span>
        </button>
        {lists.map(([name, count]) => (
          <div key={name} className="shrink-0 inline-flex items-center rounded-lg"
            style={{
              background: activeList === name ? "hsla(211,96%,56%,.15)" : "hsla(215,35%,10%,.6)",
              color: activeList === name ? "hsl(211,96%,72%)" : "hsl(0,0%,70%)",
              border: `1px solid ${activeList === name ? "hsla(211,96%,56%,.4)" : "hsla(211,96%,60%,.12)"}`,
            }}>
            <button onClick={() => setActiveList(name)}
              className="pl-3 pr-1 py-1.5 text-xs font-medium whitespace-nowrap">
              {name} <span className="opacity-60 ml-1">{count}</span>
            </button>
            {name !== "Uncategorized" && (
              <RenameListButton
                listName={name}
                existingLists={lists.map(([n]) => n).filter(n => n !== "Uncategorized")}
                onRenamed={(oldN, newN) => {
                  setLeads(prev => prev.map(l => l.list_name === oldN ? { ...l, list_name: newN } : l));
                  setActiveList(cur => cur === oldN ? newN : cur);
                }}
                className="mr-1.5 ml-0.5 inline-flex items-center justify-center rounded p-1 hover:bg-white/10 transition-colors"
              />
            )}
          </div>
        ))}
      </div>

      {activeAreaDone && !showDialed && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[hsla(152,62%,52%,.4)] bg-[hsla(152,62%,40%,.12)] px-4 py-3 text-sm text-white">
          <span><b>{activeList}</b> is done. Every lead in this area has been dialed.</span>
          {nextArea && (
            <button type="button" onClick={() => setActiveList(nextArea)} className="rounded-lg bg-[hsla(152,62%,45%,.25)] px-3 py-1.5 text-xs font-semibold text-[hsl(152,70%,75%)]">
              Next area: {nextArea} →
            </button>
          )}
        </div>
      )}

      {/* Filters — firm type, state and city all combine, on top of the list tab */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {isRecruiterAcct && (() => {
          const types = new Map<string, number>(); const custs = new Map<string, number>();
          for (const l of listLeads) {
            for (const t of (l.signal_pool_id ? sigMeta[l.signal_pool_id]?.types : []) || []) types.set(t, (types.get(t) || 0) + 1);
            for (const c of (l.signal_pool_id ? sigDet[l.signal_pool_id]?.firm?.custodians : []) || []) custs.set(c, (custs.get(c) || 0) + 1);
          }
          const sel = "rounded-full border border-white/15 bg-[hsla(215,35%,16%,.5)] px-2.5 py-1 text-[11px] font-semibold text-white/90 focus:outline-none";
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <select aria-label="Signal type" value={rType} onChange={(e) => setRType(e.target.value)} className={sel}>
                <option value="all" className="bg-[hsl(220,35%,12%)]">All signal types</option>
                {[...types.entries()].map(([t, n]) => <option key={t} value={t} className="bg-[hsl(220,35%,12%)]">{SIGNAL_TYPE_LABEL[t] || t} ({n})</option>)}
                <option value="lane:salary" className="bg-[hsl(220,35%,12%)]">Salary roles</option>
                <option value="lane:ma" className="bg-[hsl(220,35%,12%)]">M&amp;A targets</option>
                {/* Candidates: the Hiring firms / Candidates / Both switch at the top of the page (Dec 31 2026, Niko) */}
              </select>
              <select aria-label="AUM" value={rAum} onChange={(e) => setRAum(e.target.value)} className={sel}>
                <option value="all" className="bg-[hsl(220,35%,12%)]">Any AUM</option>
                {AUM_BANDS.map((b) => <option key={b.k} value={b.k} className="bg-[hsl(220,35%,12%)]">{b.l}</option>)}
              </select>
              <select aria-label="Custodian" value={rCust} onChange={(e) => setRCust(e.target.value)} className={sel}>
                <option value="all" className="bg-[hsl(220,35%,12%)]">Any custodian</option>
                {[...custs.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => <option key={c} value={c} className="bg-[hsl(220,35%,12%)]">{c} ({n})</option>)}
              </select>
              <select aria-label="Sort" value={rSort} onChange={(e) => setRSort(e.target.value as RecruiterSort)} className={sel}>
                {RECRUITER_SORTS.map((o) => <option key={o.k} value={o.k} className="bg-[hsl(220,35%,12%)]">Sort: {o.l}</option>)}
              </select>
              {(rType !== "all" || rAum !== "all" || rCust !== "all" || rSort !== "signal") && <button onClick={() => { setRType("all"); setRAum("all"); setRCust("all"); setRSort("signal"); }} className="px-1.5 text-[11px] font-semibold text-white/80 hover:text-white">Reset</button>}
            </div>
          );
        })()}
        <div className={`${isRecruiterAcct ? "hidden" : "flex"} min-w-0 max-w-full items-center gap-1.5 flex-nowrap overflow-x-auto -mx-1 px-1 pb-0.5`}
          style={{ WebkitOverflowScrolling: "touch", overscrollBehaviorX: "contain" }}>
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-white/85 mr-0.5">Firm type</span>
          {[[ALL_NICHES, niches.reduce((x, [, c]) => x + c, 0)] as [string, number], ...niches].map(([name, count]) => {
            const on = activeNiche === name;
            return (
              <button key={name} onClick={() => setActiveNiche(name)}
                className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors"
                style={{
                  background: on ? "hsla(262,80%,65%,.32)" : "hsla(215,35%,16%,.5)",
                  color: on ? "hsl(0,0%,100%)" : name === NO_NICHE ? "hsl(0,0%,78%)" : "hsl(0,0%,94%)",
                  border: `1px solid ${on ? "hsla(262,90%,78%,.85)" : "hsla(211,96%,75%,.4)"}`,
                  fontWeight: on ? 700 : 600,
                }}>
                {name === ALL_NICHES ? "All" : name === "Advisor" ? "Financial advisor" : name} <span className="opacity-85 ml-1">{count}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5">
          <FilterSelect label="State" value={activeState} allValue={ALL_STATES} allLabel="All states" options={states}
            onChange={(v) => { setActiveState(v); setActiveCity(ALL_CITIES); }} />
          <FilterSelect label="City" value={activeCity} allValue={ALL_CITIES} allLabel="All cities" options={cities} onChange={setActiveCity} />
          {filtersOn && (
            <button onClick={clearFilters} className="text-[11px] font-semibold text-white/80 hover:text-white px-1.5">Clear</button>
          )}
          <button onClick={() => setAumSort(v => v === "off" ? "asc" : v === "asc" ? "desc" : "off")}
              className={`text-[11px] font-semibold rounded-full border px-2.5 py-1 whitespace-nowrap ${aumSort !== "off" ? "border-[hsl(197,100%,60%)] text-[hsl(197,100%,75%)] bg-[hsla(197,100%,55%,.1)]" : "border-white/15 text-white/70"}`}>
              {aumSort === "asc" ? "Smallest firms first ↑" : aumSort === "desc" ? "Biggest firms first ↓" : "Sort by firm size"}
            </button>
        </div>
      </div>

      {pendingCall && (() => {
        const pl = leads.find((l) => l.id === pendingCall.leadId);
        return (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2" style={{ borderColor: "hsla(38,92%,55%,.45)", background: "hsla(38,92%,50%,.08)" }}>
            <p className="text-xs text-white/85 flex-1 min-w-[200px]"><b>How did the call to {pendingCall.name} go?</b> Log it to make your next call.</p>
            {pl ? (
              <select
                defaultValue=""
                disabled={savingId === pl.id}
                onChange={(e) => e.target.value && setOutcomeFor(pl, e.target.value)}
                className="bg-transparent text-white text-xs px-2 py-1.5 rounded border border-white/20 focus:outline-none"
              >
                <option value="" className="bg-[hsl(220,35%,12%)]">— Pick the outcome —</option>
                {OUTCOMES.map((o) => <option key={o.label} value={o.label} className="bg-[hsl(220,35%,12%)]">{o.label}</option>)}
              </select>
            ) : (
              <button onClick={() => setPendingCall(null)} className="text-[11px] font-semibold text-white/70 hover:text-white underline">This lead is no longer in your list: clear</button>
            )}
          </div>
        );
      })()}

      {/* Spreadsheet */}
      {/* Full width: cancels the page's side padding so the table runs edge to edge */}
      <div className="-mx-4 sm:-mx-6 lg:-mx-10" style={{ borderTop: "1px solid hsla(211,96%,60%,.12)", borderBottom: "1px solid hsla(211,96%,60%,.12)", background: "hsl(215,35%,8%)" }}>
        <div
          className="overflow-x-auto"
          style={{ WebkitOverflowScrolling: "touch", overscrollBehaviorX: "contain", touchAction: "pan-x pan-y" }}
        >
          {/* Fixed column widths: the table's width never changes as more rows load, so the sideways scroll range stays put. */}
          <table className="text-sm border-collapse" style={{ tableLayout: "fixed", width: isRecruiterAcct ? RECRUITER_TABLE_WIDTH : DIALER_TABLE_WIDTH, minWidth: isRecruiterAcct ? RECRUITER_TABLE_WIDTH : DIALER_TABLE_WIDTH, maxWidth: isRecruiterAcct ? RECRUITER_TABLE_WIDTH : DIALER_TABLE_WIDTH }}>
            <colgroup>{(isRecruiterAcct ? RECRUITER_COLS : DIALER_COLS).map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>
            <thead className="sticky top-0 z-30" style={{ background: "hsl(215,35%,12%)" }}>
              <tr className="text-left text-[10px] uppercase tracking-wider text-white/55">
                <th className="px-3 py-3 font-semibold border-b border-white/10 w-10 min-w-[40px] max-w-[40px] sticky left-0 z-40" style={{ background: "hsl(215,35%,12%)", boxShadow: "1px 0 0 rgba(255,255,255,.08)" }}>#</th>
                {isRecruiterAcct ? (<>
                  <th className="px-3 py-3 font-semibold border-b border-white/10" style={{ background: "hsl(215,35%,12%)" }}>Lead</th>
                  <th className="px-3 py-3 font-semibold border-b border-white/10">Outcome</th>
                <th className="px-3 py-3 font-semibold border-b border-white/10" title="Urgency 0–100 and the estimated fee if filled">Urgency · fee <button type="button" onClick={() => setFeesOpen(true)} className="ml-1 rounded border border-white/20 px-1.5 py-0.5 text-[9px] normal-case tracking-normal text-white/80 hover:text-white">Your fees</button></th>
                  <th className="px-3 py-3 font-semibold border-b border-white/10">Contacts</th>
                  <th className="px-3 py-3 font-semibold border-b border-white/10">Role &amp; fit</th>
                  <th className="px-3 py-3 font-semibold border-b border-white/10">Location</th>
                  <th className="px-3 py-3 font-semibold border-b border-white/10">
                    <button type="button" onClick={() => setAumSort(s => s === "off" ? "asc" : s === "asc" ? "desc" : "off")}
                      className={`inline-flex items-center gap-0.5 uppercase tracking-wider ${aumSort !== "off" ? "text-[hsl(197,100%,70%)]" : ""}`}
                      title="Sort by firm size (AUM)">AUM{aumSort === "asc" ? " ↑" : aumSort === "desc" ? " ↓" : " ↕"}</button>
                  </th>
                  <th className="px-3 py-3 font-semibold border-b border-white/10">Staff</th>
                  <th className="px-3 py-3 font-semibold border-b border-white/10">Calls</th>
                  <th className="px-3 py-3 font-semibold border-b border-white/10 text-center">Called</th>
                  <th className="px-3 py-3 font-semibold border-b border-white/10">Notes</th>
                </>) : (<>
                <th className="px-3 py-3 font-semibold border-b border-white/10 min-w-[200px]" style={{ background: "hsl(215,35%,12%)" }}>Business Name</th>
                <th className="px-3 py-3 font-semibold border-b border-white/10 min-w-[180px]">Decision Makers</th>
                <th className="px-3 py-3 font-semibold border-b border-white/10 min-w-[140px]">Front Desk</th>
                <th className="px-3 py-3 font-semibold border-b border-white/10 min-w-[100px]">Location</th>
                <th className="px-3 py-3 font-semibold border-b border-white/10 w-20">
                  <button type="button" onClick={() => setAumSort(s => s === "off" ? "asc" : s === "asc" ? "desc" : "off")}
                    className={`inline-flex items-center gap-0.5 uppercase tracking-wider ${aumSort !== "off" ? "text-[hsl(197,100%,70%)]" : ""}`}
                    title="Sort by firm size (AUM)">AUM{aumSort === "asc" ? " ↑" : aumSort === "desc" ? " ↓" : " ↕"}</button>
                </th>
                <th className="px-3 py-3 font-semibold border-b border-white/10 w-16">Empl.</th>
                <th className="px-3 py-3 font-semibold border-b border-white/10 w-24">Calls</th>
                <th className="px-3 py-3 font-semibold border-b border-white/10 min-w-[180px]">Website</th>
                <th className="px-3 py-3 font-semibold border-b border-white/10 w-24 text-center">Booking Sys</th>
                <th className="px-3 py-3 font-semibold border-b border-white/10 text-center w-16">Called</th>
                <th className="px-3 py-3 font-semibold border-b border-white/10 w-[260px]">Outcome</th>
                <th className="px-3 py-3 font-semibold border-b border-white/10 min-w-[320px]">Notes</th>
                </>)}
              </tr>
            </thead>
            <tbody>
              {visibleLeads.length === 0 ? (
                <tr>
                  <td colSpan={isRecruiterAcct ? RECRUITER_COLS.length : 13} className="text-center text-white/40 py-12 text-xs">No leads in this list.</td>
                </tr>
              ) : visibleLeads.slice(0, renderCount).map((lead, i) => {
                const current = latestOutcomeByLead[lead.id] || "";
                const pinned = false;
                const det = lead.pool_firm_id ? detailsByLead[lead.id] : undefined;
                const isPool = !!lead.pool_firm_id;
                const sd = lead.signal_pool_id ? sigDet[lead.signal_pool_id] : undefined;
                const rowOutcomes = outcomesForLead(getAccountScope()?.firmType, lead);
                const outcomeCell = (
                    <td className="px-3 py-3 border-b border-white/5">
                      {current && (
                        <div className="mb-1 inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold truncate" style={{ background: "hsla(211,96%,56%,.18)", color: "hsl(211,96%,78%)" }} title={`Last outcome: ${current}`}>
                          {current}
                        </div>
                      )}
                      <select
                        value={current}
                        onClick={(e) => e.stopPropagation()}
                        disabled={savingId === lead.id}
                        onChange={(e) => setOutcomeFor(lead, e.target.value)}
                        className={`w-full bg-transparent text-white text-xs px-2 py-2 rounded border ${inboundFor === lead.id ? "border-violet-400/70" : "border-white/10"} hover:border-white/20 focus:border-[hsl(211,96%,56%)] focus:outline-none cursor-pointer`}
                        style={{ background: current ? "hsla(211,96%,56%,.08)" : "hsla(0,0%,100%,.02)" }}
                      >
                        <option value="" className="bg-[hsl(220,35%,12%)]">— Select outcome —</option>
                        {current && !rowOutcomes.some(o => o.label === current) && (
                          <option value={current} className="bg-[hsl(220,35%,12%)]">{current}</option>
                        )}
                        <optgroup label="No Contact">
                          {rowOutcomes.filter(o => o.category === "no_contact").map(o => (
                            <option key={o.label} value={o.label} className="bg-[hsl(220,35%,12%)]">{o.label}</option>
                          ))}
                        </optgroup>
                        <optgroup label="Positive">
                          {rowOutcomes.filter(o => o.category === "positive").map(o => (
                            <option key={o.label} value={o.label} className="bg-[hsl(220,35%,12%)]">{o.label}</option>
                          ))}
                        </optgroup>
                        <optgroup label="Objections">
                          {rowOutcomes.filter(o => o.category === "objection").map(o => (
                            <option key={o.label} value={o.label} className="bg-[hsl(220,35%,12%)]">{o.label}</option>
                          ))}
                        </optgroup>
                        <optgroup label="Closed">
                          {rowOutcomes.filter(o => o.category === "closed").map(o => (
                            <option key={o.label} value={o.label} className="bg-[hsl(220,35%,12%)]">{o.label}</option>
                          ))}
                        </optgroup>
                      </select>
                      <button type="button" onClick={(e) => { e.stopPropagation(); setInboundFor(inboundFor === lead.id ? null : lead.id); }}
                        className={`mt-1 text-[10px] ${inboundFor === lead.id ? "text-violet-300 font-semibold" : "text-white/40 hover:text-white/70"}`}
                        title="They called you: the outcome you pick next is logged as their call back, not as one of your dials">
                        {inboundFor === lead.id ? "They called us ✓ · now pick the outcome" : "They called us?"}
                      </button>
                      {/* Forms on every lead: Discovery Meeting (1) (booking, filled in for this lead) and Onboarding Prep (2) (Onboarding Prep). */}
                      <div className="mt-2 flex justify-end">
                        <FormsMenu lead={{
                          id: lead.id, business_name: lead.business_name, owner_name: (lead as any).owner_name,
                          phone: (lead as any).owner_direct_phone || (lead as any).phone, email: (lead as any).email,
                          crm_deal_id: (lead as any).crm_deal_id ?? null,
                        }} />
                      </div>
                    </td>
                );
                // Recruiter rows: one tap-to-call link used by the Contacts column (same checks as every other number).
                const dialTo = (n: string | null | undefined, label: string) => {
                  if (!n) return null;
                  const digits = String(n).replace(/\D/g, "").slice(-10);
                  if (dncDigits.has(digits)) return <span key={label + n} className="mr-2 inline-flex items-center gap-1 font-mono text-[11px] text-white/50"><Phone className="h-3 w-3" />{label} {n}<span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(0,72%,50%,.18)", color: "hsl(0,72%,72%)" }}>DNC</span></span>;
                  return <a key={label + n} href={`tel:${n}`} onClick={(e) => { e.stopPropagation(); if (!hoursGuard(e, lead.state) || !outcomeGuard(e, lead)) return; recordDial(lead.id); appDial(e, lead, String(n)); }}
                    className="mr-2 inline-flex items-center gap-1 font-mono text-[11px] hover:underline" style={{ color: "hsl(211,96%,68%)" }}><Phone className="h-3 w-3" />{label} {n}</a>;
                };
                return (
                  <tr key={lead.id}
                    ref={(el) => { rowRefs.current[lead.id] = el; }}
                    onClick={isPool ? () => setDetailLead(lead) : undefined}
                    className={`md:hover:bg-white/[0.03] align-top ${isPool ? "cursor-pointer" : ""} ${highlightId === lead.id ? "ring-2 ring-[hsl(211,96%,60%)]" : ""}`}
                    style={highlightId === lead.id ? { background: "hsla(211,96%,56%,.12)" } : pinned ? { background: "hsla(38,92%,55%,.08)" } : undefined}>

                    <td className="px-3 py-3 border-b border-white/5 w-10 min-w-[40px] max-w-[40px] sticky left-0 z-20" style={{ background: pinned ? "linear-gradient(hsla(38,92%,55%,.10),hsla(38,92%,55%,.10)), hsl(215,35%,8%)" : "hsl(215,35%,8%)", boxShadow: pinned ? "inset 3px 0 0 hsl(38,92%,55%), 1px 0 0 rgba(255,255,255,.08)" : "1px 0 0 rgba(255,255,255,.08)" }} title={pinned ? `Pinned: ${current}` : undefined}>
                      <div className="flex flex-col items-center gap-1">
                        <span className="text-white/40 text-[11px]">{i + 1}</span>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleDeleteLead(lead); }}
                          aria-label={`Delete ${lead.business_name}`}
                          className="h-7 w-7 inline-flex items-center justify-center rounded-md transition-colors text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-3 border-b border-white/5 text-white font-medium break-words leading-snug min-w-[200px]" style={{ background: "hsl(215,35%,8%)" }}>
                      <button type="button" onClick={() => setQuickLead(lead)} className="text-left hover:underline" title="Notes and full history">{lead.business_name}</button>
                      <CallWindowChip state={lead.state} attempts24h={attemptsToday.get(lead.id) || 0} firm={!!getAccountScope()} recruiter={isRecruiterAcct} />
                      <div><MetBeforeLine leadId={lead.id} className="mt-1" /></div>
                      {/* Dec 23 2026: signal leads say why they're here (tier + why-now with date and source) */}
                      {lead.signal_tier && (
                        <div className="mt-1 space-y-0.5">
                          <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(0,85%,60%,.16)", color: "hsl(0,85%,75%)" }}
                            title={isRecruiterAcct ? "Letter = signal strength, then which list it's on (Salary role, M&A or Candidate). A: an advisor left, a job post, an acquisition or a breakaway. B: growth, a team move, a new advisor or firm. C: timing, like a tenure milestone or succession." : undefined}>
                            {isRecruiterAcct ? `${["A", "B", "C"].includes(String(lead.signal_tier)) ? lead.signal_tier : TIER_LABEL[lead.signal_tier as keyof typeof TIER_LABEL] || lead.signal_tier} ${lead.signal_lane === "ma" ? "M&A" : lead.signal_lane === "candidate" ? "Candidate" : "Salary role"}` : `Signal · ${TIER_LABEL[lead.signal_tier as keyof typeof TIER_LABEL] || lead.signal_tier}`}</span>
                          {platformsOf(lead).map((p) => <span key={p} className="ml-1 rounded px-1.5 py-0.5 text-[9px] font-semibold text-white/70" style={{ background: "hsla(0,0%,100%,.07)" }}>{platformLabel(p)}</span>)}
                          {platformsOf(lead).length > 1 && <span className="ml-1 rounded px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(152,60%,45%,.16)", color: "hsl(152,60%,70%)" }}>Duplicate · on {platformsOf(lead).length} platforms</span>}
                          {lead.why_now && <p className="text-[11px] font-normal text-white/60" title={lead.why_now}>{lead.why_now.split("\n")[0]}</p>}
                        </div>
                      )}
                      
                      {!isRecruiterAcct && sd && (() => { const ln = laneLine(lead.signal_lane, sd, lead.search_id ? searchTitles[lead.search_id] : null); return ln ? <p className="mt-0.5 text-[11px] font-normal text-[hsl(211,96%,74%)]">{ln}</p> : null; })()}
                      {lead.signal_closed_reason && (
                        <div className="mt-1"><span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(38,95%,58%,.16)", color: "hsl(38,95%,70%)" }} title={lead.signal_closed_reason}>Signal closed · you decide</span></div>
                      )}
                      {lead.pool_firm_id && textFlags[lead.pool_firm_id] && (
                        <div className="mt-1">
                          <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(38,95%,58%,.16)", color: "hsl(38,95%,70%)" }}
                            title="This firm was already messaged by text or LinkedIn">
                            Texted by {textFlags[lead.pool_firm_id].mine ? "you" : textFlags[lead.pool_firm_id].rep}
                          </span>
                        </div>
                      )}
                      {lead.niche && (
                        <div className="mt-1">
                          <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(262,80%,65%,.14)", color: "hsl(262,80%,78%)" }}>{lead.niche}</span>
                        </div>
                      )}
                      {isPool && det?.firm && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {det.firm.firm_type && (
                            <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(211,96%,56%,.14)", color: "hsl(211,96%,70%)" }}>
                              {FIRM_TYPE_LABEL[det.firm.firm_type] || det.firm.firm_type}
                            </span>
                          )}
                          {det.firm.size_tier && (
                            <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(0,0%,50%,.15)", color: "hsl(0,0%,70%)" }}>
                              {det.firm.size_tier}
                            </span>
                          )}
                          {det.firm.signal && (
                            <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(38,95%,55%,.16)", color: "hsl(38,100%,72%)", border: "1px solid hsla(38,95%,55%,.4)" }}>
                              {SIGNAL_LABEL[det.firm.signal] || det.firm.signal}
                            </span>
                          )}
                          {det.firm.fee_structures?.[0] && (
                            <span className="rounded-full px-1.5 py-0.5 text-[9px] font-medium" style={{ background: "hsla(262,80%,65%,.14)", color: "hsl(262,80%,78%)" }} title="How they earn">
                              {det.firm.fee_structures[0]}
                            </span>
                          )}
                          {det.firm.aum_growth_1y_pct != null && (
                            <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold"
                              style={det.firm.aum_growth_1y_pct >= 0
                                ? { background: "hsla(142,72%,42%,.15)", color: "hsl(142,72%,55%)" }
                                : { background: "hsla(0,72%,50%,.15)", color: "hsl(0,72%,72%)" }}
                              title="1-year AUM growth">
                              {det.firm.aum_growth_1y_pct >= 0 ? "+" : ""}{det.firm.aum_growth_1y_pct}% AUM 1y
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    {isRecruiterAcct && outcomeCell}
                    {isRecruiterAcct && (() => {
                      const r = rInfo(lead);
                      const tone = r.u.score >= 75 ? "hsl(0,85%,70%)" : r.u.score >= 50 ? "hsl(38,95%,65%)" : "hsl(211,96%,72%)";
                      return (
                        <td className="px-3 py-3 border-b border-white/5 text-xs leading-snug">
                          <button type="button" onClick={(e) => { e.stopPropagation(); setExplainId(explainId === lead.id ? null : lead.id); }} className="inline-flex items-baseline gap-1 rounded-lg px-2 py-0.5 font-bold hover:brightness-125" style={{ background: "hsla(0,0%,100%,.05)", color: tone }} title="How this score and fee are worked out"><span className="text-base">{r.u.score}</span><span className="text-[10px] font-semibold opacity-80">/100</span><span className="ml-1 text-[9px] font-semibold text-white/50">{explainId === lead.id ? "hide" : "why?"}</span></button>
                          {explainId !== lead.id && r.u.reasons.map((t) => <p key={t} className="mt-0.5 text-[10px] text-white/50">{t}</p>)}
                          {explainId !== lead.id && (r.fee ? <p className="mt-1.5 font-semibold text-emerald-300" title={r.fee.basis}>Est. fee {money(r.fee.amount)}<span className="block text-[10px] font-normal text-white/45">{r.fee.basis}</span></p>
                            : <p className="mt-1.5 text-[10px] text-white/40">{feeMissing(lead, r.sd, feeTerms)}</p>)}
                          {explainId === lead.id && <div className="mt-1.5 space-y-2 rounded-lg border border-white/10 bg-black/30 p-2" onClick={(e) => e.stopPropagation()}>
                            <p className="text-[10px] font-bold uppercase tracking-wide text-white/45">Why {r.u.score}</p>
                            <UrgencyExplain score={r.u.score} parts={r.u.parts} />
                            <p className="text-[10px] font-bold uppercase tracking-wide text-white/45">Est. fee</p>
                            <FeeExplain fee={r.fee} missing={feeMissing(lead, r.sd, feeTerms)} />
                            <button type="button" onClick={() => setFeesOpen(true)} className="text-[10px] font-semibold text-[hsl(211,96%,72%)] hover:underline">Change your fees</button>
                          </div>}
                        </td>
                      );
                    })()}
                    <td className="px-3 py-3 border-b border-white/5 text-white/70 break-words leading-snug">
                      {isPool ? (
                        <div className="flex flex-col gap-1">
                          {(det?.contacts || []).slice(0, 2).map(c => {
                            const dial = !c.do_not_call
                              ? (c.mobile_phone && !c.mobile_dnc
                                ? { phone: c.mobile_phone, kind: "mobile" as const }
                                : c.office_phone && !c.office_dnc
                                  ? { phone: c.office_phone, kind: "office" as const }
                                  : null)
                              : null;
                            return (
                            <div key={c.id} className="text-xs leading-snug">
                              <span className="text-white/80 font-medium">{c.full_name || "Unnamed"}</span>
                              {c.title && <span className="text-white/45"> · {c.title}</span>}
                              {dial && (
                                <a
                                  href={`tel:${dial.phone}`}
                                  onClick={(e) => { e.stopPropagation(); if (!hoursGuard(e, (det?.firm as any)?.state || lead.state) || !outcomeGuard(e, lead)) return; logPoolCall(lead, c.id, dial.phone, dial.kind); appDial(e, lead, dial.phone); }}
                                  className="ml-1 font-mono hover:underline"
                                  style={{ color: "hsl(211,96%,68%)" }}
                                  title={`Call ${c.full_name || "contact"} (${dial.kind})`}
                                >
                                  {dial.phone}
                                </a>
                              )}
                              {(c.do_not_call || (c.mobile_dnc && c.office_dnc)) && (
                                <span className="ml-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(0,72%,50%,.18)", color: "hsl(0,72%,72%)" }}>DNC</span>
                              )}
                            </div>
                            );
                          })}
                          {(det?.contacts?.length || 0) > 2 && (
                            <span className="text-[10px] text-white/40">+{(det?.contacts?.length || 0) - 2} more</span>
                          )}
                          {!det && <span className="text-white/30 text-xs">…</span>}
                          {det && det.contacts.length === 0 && <span className="text-white/30 text-xs">—</span>}
                        </div>
                      ) : (() => {
                        const flags = parseLeadFlags(lead.owner_name);
                        const cleaned = stripLeadFlags(lead.owner_name);
                        if (isRecruiterAcct) {
                          if (lead.signal_lane === "candidate") {
                            const p = sd?.contacts?.[0];
                            return (
                              <div className="flex flex-col gap-1 text-xs leading-snug">
                                <span className="font-semibold text-white">{p?.full_name || lead.business_name}</span>
                                <div>{dialTo(p?.mobile_phone, "Mobile")}{dialTo(p?.office_phone, "Office")}{!p?.mobile_phone && !p?.office_phone && dialTo(lead.phone, "Phone")}</div>
                                {p?.email && <span className="text-[10px] text-white/45">{p.email}</span>}
                                <button type="button" onClick={(e) => { e.stopPropagation(); openLinkedIn(p?.linkedin_url || sd?.linkedin, p?.full_name || lead.business_name, sd?.currentFirm); }} className="w-fit text-left text-[10px] font-semibold hover:underline" style={{ color: "hsl(211,96%,68%)" }}>{p?.linkedin_url || sd?.linkedin ? "Open LinkedIn" : "Find on LinkedIn"} ↗</button>
                              </div>
                            );
                          }
                          const people = sd?.contacts || [];
                          return (
                            <div className="flex flex-col gap-1.5 text-xs leading-snug">
                              {(sd?.firm?.main_phone || (!people.length && lead.phone)) && <div className="text-[10px] uppercase tracking-wide text-white/40">Main line {dialTo(sd?.firm?.main_phone || lead.phone, "")}</div>}
                              {people.slice(0, 3).map((c) => (
                                <div key={c.full_name}>
                                  <span className="font-semibold text-white">{c.full_name}</span>{c.is_owner ? <span className="ml-1 rounded px-1 text-[9px] font-bold" style={{ background: "hsla(142,72%,42%,.15)", color: "hsl(142,72%,52%)" }}>Owner</span> : null}
                                  {c.title && <span className="block text-[11px] text-white/50">{c.title}</span>}
                                  <div>{dialTo(c.mobile_phone, "Mobile")}{dialTo(c.office_phone, "Office")}</div>
                                  {c.email && <span className="block text-[10px] text-white/45">{c.email}</span>}
                                  <button type="button" onClick={(e) => { e.stopPropagation(); openLinkedIn(c.linkedin_url, c.full_name, lead.business_name); }} className="text-[10px] font-semibold hover:underline" style={{ color: "hsl(211,96%,68%)" }}>{c.linkedin_url ? "LinkedIn" : "Find on LinkedIn"} ↗</button>
                                </div>
                              ))}
                              {people.length > 3 && <span className="text-[10px] text-white/40">+{people.length - 3} more in the lead sheet</span>}
                              {!people.length && <span className="text-white/70">{cleaned || "—"}</span>}
                            </div>
                          );
                        }
                        if (sd && sd.contacts.length && lead.signal_lane !== "candidate") return (
                          <div className="flex flex-col gap-1.5">
                            {sd.contacts.slice(0, 3).map((c) => (
                              <div key={c.full_name} className="text-xs leading-snug">
                                <span className="font-semibold text-white">{c.full_name}</span>{c.is_owner ? <span className="ml-1 rounded px-1 text-[9px] font-bold" style={{ background: "hsla(142,72%,42%,.15)", color: "hsl(142,72%,52%)" }}>Owner</span> : null}
                                {c.title && <span className="block text-[11px] text-white/50">{c.title}</span>}
                                {[["Mobile", c.mobile_phone], ["Office", c.office_phone]].filter(([, n]) => n).map(([k, n]) => (
                                  <a key={k} href={`tel:${n}`} onClick={(e) => { e.stopPropagation(); if (!hoursGuard(e, lead.state) || !outcomeGuard(e, lead)) return; recordDial(lead.id); }}
                                    className="mr-2 inline-flex items-center gap-1 font-mono text-[11px] hover:underline" style={{ color: "hsl(211,96%,68%)" }}><Phone className="h-3 w-3" />{k} {n}</a>
                                ))}
                                {c.email && <span className="block text-[10px] text-white/45">{c.email}</span>}
                              </div>
                            ))}
                            {sd.contacts.length > 3 && <span className="text-[10px] text-white/40">+{sd.contacts.length - 3} more in the lead sheet</span>}
                          </div>
                        );
                        return (
                          <div className="flex flex-col gap-1">
                            <span>{cleaned || "—"}</span>
                            {flags.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {flags.map(f => {
                                  const isFitRisk = f.startsWith("FIT-RISK");
                                  return (
                                    <span key={f} className="text-[9px] px-1.5 py-0.5 rounded-full font-bold"
                                      style={isFitRisk
                                        ? { background: "hsla(38,92%,55%,.18)", color: "hsl(38,92%,68%)", border: "1px solid hsla(38,92%,55%,.4)" }
                                        : { background: "hsla(0,72%,50%,.18)", color: "hsl(0,72%,72%)", border: "1px solid hsla(0,72%,50%,.4)" }}>
                                      {f}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    {isRecruiterAcct ? (() => {
                      const fv = recruiterFit(lead.signal_lane, sd, lead.search_id ? searchTitles[lead.search_id] : null);
                      return (
                        <td className="px-3 py-3 border-b border-white/5 break-words text-xs leading-snug">
                          {fv.headline && <p className="font-semibold text-white">{fv.headline}</p>}
                          {fv.facts.map((t) => <p key={t} className="text-white/65">{t}</p>)}
                          {fv.chips.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{fv.chips.map((c) => <span key={c} className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(211,96%,56%,.14)", color: "hsl(211,96%,72%)" }}>{c}</span>)}</div>}
                          {!fv.headline && !fv.facts.length && !fv.chips.length && <span className="text-white/30">—</span>}
                          {isInLoxo(lead) && <p className="mt-1"><span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(28,95%,55%,.18)", color: "hsl(28,95%,72%)" }}>Already in Loxo</span></p>}
                          {inRecords(lead.business_name, knownNames) && <p className="mt-1"><span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(152,60%,45%,.16)", color: "hsl(152,60%,70%)" }}>Already in your records</span></p>}
                          {lead.signal_lane === "salary" && (() => {
                            const cands = leads.filter((x) => x.signal_lane === "candidate" && x.id !== lead.id).map((x) => ({ id: x.id, name: x.business_name, state: x.state, sd: x.signal_pool_id ? sigDet[x.signal_pool_id] : null }));
                            const m = matchCandidates(lead, sd, cands);
                            return m.length ? (
                              <div className="mt-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-white/45">Pitch these candidates</p>
                                {m.map((c) => <button key={c.id} type="button" onClick={(e) => { e.stopPropagation(); const cl = leads.find((x) => x.id === c.id); if (cl) setQuickLead(cl); }} className="block text-left text-[11px] text-[hsl(211,96%,72%)] hover:underline">{c.name}<span className="text-white/45"> · {c.why}</span></button>)}
                              </div>
                            ) : null;
                          })()}
                        </td>
                      );
                    })() : (
                    <td className="px-3 py-3 border-b border-white/5 break-words">
                      <div className="flex flex-col gap-1">
                        {isPool ? (
                          det ? (
                            <>
                              {(det.firm?.main_phone || lead.front_desk_phone) ? (
                                <span className="inline-flex items-center gap-1 flex-wrap">
                                  {det.front_desk_dnc ? (
                                    <span className="font-mono inline-flex items-center gap-1 text-xs text-white/70">
                                      <Phone className="h-3 w-3" /> {det.firm?.main_phone || lead.front_desk_phone}
                                    </span>
                                  ) : (
                                    <a
                                      href={`tel:${det.firm?.main_phone || lead.front_desk_phone}`}
                                      onClick={(e) => { e.stopPropagation(); if (!hoursGuard(e, (det.firm as any)?.state || lead.state) || !outcomeGuard(e, lead)) return; logPoolCall(lead, null, (det.firm?.main_phone || lead.front_desk_phone)!, "front_desk"); appDial(e, lead, (det.firm?.main_phone || lead.front_desk_phone)!); }}
                                      className="font-mono inline-flex items-center gap-1 text-xs hover:underline"
                                      style={{ color: "hsl(211,96%,68%)" }}
                                    >
                                      <Phone className="h-3 w-3" /> {det.firm?.main_phone || lead.front_desk_phone}
                                    </a>
                                  )}
                                  {det.front_desk_dnc && (
                                    <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(0,72%,50%,.18)", color: "hsl(0,72%,72%)" }}>DNC</span>
                                  )}
                                </span>
                              ) : <span className="text-white/30">—</span>}
                            </>
                          ) : <span className="text-white/30 text-xs">…</span>
                        ) : (() => {
                          const phones = getLeadPhones(lead);
                          if (phones.length === 0) return <span className="text-white/30">—</span>;
                          return phones.map((p) => {
                            const isOwner = p.kind === "owner_direct" || p.kind === "legacy_owner";
                            const isFrontDesk = p.kind === "front_desk" || p.kind === "legacy_front_desk";
                            return (
                              <span key={p.kind + p.number} className="inline-flex items-center gap-1 flex-wrap">
                                {dncDigits.has(String(p.number).replace(/\D/g, "").slice(-10)) ? (
                                  <span className="font-mono inline-flex items-center gap-1 text-xs text-white/70">
                                    <Phone className="h-3 w-3" /> {p.number}
                                    <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(0,72%,50%,.18)", color: "hsl(0,72%,72%)" }}>DNC</span>
                                  </span>
                                ) : <a href={`tel:${p.number}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!hoursGuard(e, lead.state) || !outcomeGuard(e, lead)) return;
                                    // Count the call for stats only; lead stays in its list until "Mark Dialed" is flipped.
                                    recordDial(lead.id);
                                    appDial(e, lead, p.number);
                                  }}
                                  className="font-mono inline-flex items-center gap-1 hover:underline text-xs" style={{ color: "hsl(211,96%,68%)" }}>
                                  <Phone className="h-3 w-3" /> {p.number}
                                </a>}
                                {isOwner ? (
                                  <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(142,72%,42%,.15)", color: "hsl(142,72%,42%)" }}>Owner Direct</span>
                                ) : isFrontDesk ? (
                                  <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(0,0%,50%,.15)", color: "hsl(0,0%,65%)" }}>Front Desk</span>
                                ) : (
                                  <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: "hsla(0,0%,50%,.15)", color: "hsl(0,0%,65%)" }}>Phone</span>
                                )}
                              </span>
                            );
                          });
                        })()}
                        {(lead.owner_booking_link_send_ready || lead.owner_booking_link) && (
                          <a
                            href={(lead.owner_booking_link_send_ready || lead.owner_booking_link)!.startsWith("http")
                              ? (lead.owner_booking_link_send_ready || lead.owner_booking_link)!
                              : `https://${lead.owner_booking_link_send_ready || lead.owner_booking_link}`}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-xs inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold hover:brightness-110 w-fit uppercase tracking-wide"
                            style={{ background: "linear-gradient(135deg, hsla(38,95%,55%,.28), hsla(38,95%,50%,.18))", color: "hsl(38,100%,72%)", border: "1px solid hsla(38,95%,55%,.6)", boxShadow: "0 0 0 1px hsla(38,95%,55%,.15) inset" }}
                            title={`Send-ready owner calendar link: ${lead.owner_booking_link_send_ready || lead.owner_booking_link}`}
                          >
                            <Calendar className="h-3 w-3" />
                            Book with Owner
                          </a>
                        )}
                        {lead.booking_link && !(lead.owner_booking_link_send_ready || lead.owner_booking_link) && (() => {
                          const conf = lead.owner_calendar_confirmed ?? lead.booking_link_is_owner;
                          return (
                            <a
                              href={lead.booking_link.startsWith("http") ? lead.booking_link : `https://${lead.booking_link}`}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-xs inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium hover:underline w-fit"
                              style={conf === true
                                ? { background: "hsla(142,72%,42%,.15)", color: "hsl(142,72%,42%)" }
                                : { background: "hsla(211,96%,56%,.12)", color: "hsl(211,96%,68%)", border: "1px dashed hsla(211,96%,60%,.35)" }}
                              title={lead.booking_link}
                            >
                              <Calendar className="h-3 w-3" />
                              {conf === true ? "Owner's Calendar" : conf === false ? "Booking Link (not owner)" : "Booking Link"}
                            </a>
                          );
                        })()}
                        {lead.self_booking_widget_non_owner && (lead.owner_calendar_confirmed ?? lead.booking_link_is_owner) !== true && (
                          <span
                            className="text-[10px] inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium w-fit"
                            style={{ background: "hsla(280,70%,60%,.15)", color: "hsl(280,80%,78%)", border: "1px solid hsla(280,70%,60%,.4)" }}
                            title="Self-booking widget exists but not confirmed as the owner's"
                          >
                            <CalendarClock className="h-3 w-3" />
                            Self-Booking Widget
                          </span>
                        )}
                      </div>
                    </td>
                    )}
                    <td className="px-3 py-3 border-b border-white/5 text-xs text-white/60 whitespace-nowrap">
                      {isPool && det?.firm
                        ? ([det.firm.city, det.firm.state].filter(Boolean).join(", ") || "—")
                        : ([lead.city, lead.state].filter(Boolean).join(", ") || "—")}
                    </td>
                    <td className="px-3 py-3 border-b border-white/5 text-xs text-white/70 whitespace-nowrap">
                      {isPool ? (fmtAum(det?.firm?.aum) || "—") : isRecruiterAcct && lead.signal_lane === "candidate" && sd?.contacts?.[0]?.book_aum ? <span title="Estimated book (the advisor's own clients)">{fmtAum(sd.contacts[0].book_aum)}<span className="block text-[10px] text-white/45">book</span></span> : sd?.firm?.aum ? <span title={[sd.firm.aum_growth_1y_pct != null ? `1 yr ${sd.firm.aum_growth_1y_pct}%` : null, sd.firm.aum_growth_3y_pct != null ? `3 yr ${sd.firm.aum_growth_3y_pct}%` : null].filter(Boolean).join(" · ")}>{fmtAum(sd.firm.aum)}{sd.firm.aum_growth_1y_pct != null ? <span className="block text-[10px] text-white/45">{sd.firm.aum_growth_1y_pct > 0 ? "+" : ""}{Math.round(sd.firm.aum_growth_1y_pct)}% 1y</span> : null}</span> : "—"}
                    </td>
                    <td className="px-3 py-3 border-b border-white/5 text-xs text-white/70 whitespace-nowrap">
                      {isPool ? (det?.firm?.employees != null ? det.firm.employees : "—") : sd?.firm?.employees != null ? <span>{sd.firm.employees}{sd.firm.total_reps != null ? <span className="block text-[10px] text-white/45">{sd.firm.total_reps} advisors</span> : null}</span> : "—"}
                    </td>
                    <td className="px-3 py-3 border-b border-white/5 text-xs text-white/70 whitespace-nowrap">
                      {isPool ? (
                        det ? (
                          <span title={det.calls[0]?.called_at ? `Last call ${new Date(det.calls[0].called_at).toLocaleString()}` : "No calls yet"}>
                            {det.calls.length}{det.calls[0]?.called_at ? ` · ${new Date(det.calls[0].called_at).toLocaleDateString([], { month: "short", day: "numeric" })}` : ""}
                          </span>
                        ) : "…"
                      ) : leadCalls.get(lead.id) ? (() => { const c = leadCalls.get(lead.id)!; return <span title={`Last call ${new Date(c.last).toLocaleString()}`}>{c.n} · {new Date(c.last).toLocaleDateString([], { month: "short", day: "numeric" })}</span>; })() : (isRecruiterAcct ? "0" : "—")}
                    </td>
                    {!isRecruiterAcct && (<>
                    <td className="px-3 py-3 border-b border-white/5 break-words">
                      {lead.website ? (
                        <a
                          href={lead.website.startsWith("http") ? lead.website : `https://${lead.website}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-xs hover:underline break-all inline-block align-middle"
                          style={{ color: "hsl(211,96%,68%)" }}
                          title={lead.website}
                        >
                          {lead.website.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "")}
                        </a>
                      ) : <span className="text-white/30">—</span>}
                    </td>
                    <td className="px-3 py-3 border-b border-white/5 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <BookingSystemBadge lead={lead} />
                        {lead.dialer_bookable === true && (
                          <span className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide" title="Platform supports embedded booking from the dialer" style={{ background: "hsla(142,80%,45%,.22)", color: "hsl(142,85%,68%)", border: "1px solid hsla(142,80%,50%,.55)" }}>Dialer-Bookable</span>
                        )}
                        {lead._claimConflict && (
                          <span className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide" title="This phone number also exists under another rep's account. Contact an admin to resolve." style={{ background: "hsla(38,90%,55%,.18)", color: "hsl(38,95%,68%)", border: "1px solid hsla(38,90%,55%,.55)" }}>Claim Conflict</span>
                        )}

                      </div>
                    </td>
                    </>)}

                    <td className="px-3 py-3 border-b border-white/5 text-center">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={!!lead.called}
                        onClick={(e) => { e.stopPropagation(); if (lead.called && stickyDialed.has(lead.id)) toggleCalled(lead); else pressCalled(lead); }}
                        title={lead.called ? `Called ${callsFor(lead)} time${callsFor(lead) === 1 ? "" : "s"}${leadCalls.get(lead.id)?.last ? ` · last ${new Date(leadCalls.get(lead.id)!.last).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : ""}. Press again after another call.` : "Press after you call"}
                        aria-label={lead.called ? `${lead.business_name}: called ${callsFor(lead)} times. Log another call` : `Mark ${lead.business_name} as called`}
                        className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors min-h-[36px]"
                        style={{
                          background: lead.called ? "hsla(142,72%,42%,.15)" : "hsla(215,35%,10%,.6)",
                          color: lead.called ? "hsl(142,72%,62%)" : "hsl(0,0%,70%)",
                          border: `1px solid ${lead.called ? "hsla(142,72%,42%,.45)" : "hsla(211,96%,60%,.12)"}`,
                        }}
                      >
                        <span className="relative inline-block h-4 w-7 rounded-full transition-colors" style={{ background: lead.called ? "hsl(142,72%,42%)" : "hsla(0,0%,100%,.2)" }}>
                          <span className="absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all" style={{ left: lead.called ? 14 : 2 }} />
                        </span>
                        {lead.called ? (stickyDialed.has(lead.id) ? `Called (${callsFor(lead)}) · Undo` : `Called (${callsFor(lead)})`) : "Called"}
                      </button>
                      {lead.called && (() => { const a = answeredBy.get(lead.id); return (
                        <p className={`mt-1 text-center text-[10px] ${a?.answered ? "text-emerald-300/80" : "text-white/40"}`} title="Answered = someone picked up (front desk included), from the outcomes logged">
                          Answered {a?.answered || 0}{a?.voicemails ? ` · VM ${a.voicemails}` : ""}{a?.inbound ? ` · Called back ${a.inbound}` : ""}
                        </p>); })()}
                      {justCalled?.leadId === lead.id && (
                        <button type="button" onClick={(e) => { e.stopPropagation(); undoCall(); }} className="mt-1 block w-full text-center text-[10px] text-white/50 hover:text-white underline">Undo</button>
                      )}
                    </td>
                    {!isRecruiterAcct && outcomeCell}
                    <td className="px-3 py-3 border-b border-white/5">
                      <NotesCell
                        key={lead.id + ":" + (lead.notes || "")}
                        initial={lead.notes || ""}
                        onSave={(v) => saveNotes(lead, v)}
                      />
                    </td>
                  </tr>
                );
              })}
              {visibleLeads.length > renderCount && (
                <tr ref={sentinelRef}><td colSpan={13} className="py-4 text-center text-[11px] text-white/30">Loading more…</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <DialerLeadDetail
        open={!!detailLead}
        onOpenChange={(o) => { if (!o) setDetailLead(null); }}
        leadId={detailLead?.id || null}
        businessName={detailLead?.business_name || ""}
        details={detailLead ? detailsByLead[detailLead.id] : undefined}
        onRefresh={() => { if (detailLead) refreshLeadDetails(detailLead.id); }}
        onDial={recordDial}
        callBlock={detailLead ? callBlockedBy(pendingCall, detailLead.id) : null}
        onCallStarted={(id) => { const l = leads.find((x) => x.id === id); setPendingCall({ leadId: id, name: l?.business_name || "this lead", at: Date.now() }); }}
        onOutcomeSaved={(id) => setPendingCall(afterOutcome(pendingCall, id))}
        called={detailLead ? !!(leads.find(l => l.id === detailLead.id)?.called) : false}
        onToggleDialed={() => {
          const cur = detailLead ? leads.find(l => l.id === detailLead.id) : undefined;
          if (cur) toggleCalled(cur);
        }}
      />

      {/* Dec 18 2026: a different outcome soon after the last one — a correction, or a second outcome on the same call? */}
      <Dialog open={!!outcomeChoice} onOpenChange={(o) => !o && setOutcomeChoice(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Change it, or add to this call?</DialogTitle></DialogHeader>
          {outcomeChoice && (
            <div className="space-y-3 text-sm text-white/75">
              <p>You logged <b className="text-white">{outcomeChoice.prev.outcome}</b> for {outcomeChoice.lead.business_name || "this lead"} a few minutes ago.</p>
              <div className="grid gap-2">
                <Button onClick={() => { const c = outcomeChoice; setOutcomeFor(c.lead, c.label, c.callbackAt, "replace").finally(() => setOutcomeChoice(null)); }}>
                  Change it to {outcomeChoice.label}
                </Button>
                <Button variant="outline" onClick={() => { const c = outcomeChoice; setOutcomeChoice(null); setOutcomeFor(c.lead, c.label, c.callbackAt, "add"); }}>
                  Add {outcomeChoice.label} to the same call
                </Button>
                <p className="text-[11px] text-white/45">"Change" fixes a mis-pick. "Add" keeps both, e.g. Gatekeeper, then the owner said Need to Think. Either way it's one call.</p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!callbackLead} onOpenChange={(o) => !o && setCallbackLead(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><CalendarClock className="h-4 w-4" /> Schedule Callback</DialogTitle>
          </DialogHeader>
          {callbackLead && (
            <div className="space-y-3">
              <div className="text-sm text-white/70">
                <p className="font-semibold text-white">{callbackLead.business_name}</p>
                {callbackLead.owner_name && <p className="text-xs">{callbackLead.owner_name}</p>}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] uppercase tracking-wider text-white/50">Date</label>
                  <input type="date" value={callbackDate} onChange={(e) => setCallbackDate(e.target.value)}
                    className="w-full mt-1 bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[hsl(211,96%,56%)]" />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider text-white/50">Time</label>
                  <input type="time" value={callbackTime} onChange={(e) => setCallbackTime(e.target.value)}
                    className="w-full mt-1 bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[hsl(211,96%,56%)]" />
                </div>
              </div>
              {callbackDate && callbackTime && (() => {
                const when = new Date(`${callbackDate}T${callbackTime}`);
                const st = callbackLead.state;
                const local = leadLocalTime(st, when);
                const warn = callingHoursBlock(st, when);
                return (
                  <p className="text-[11px] text-white/50">
                    {local ? `That's ${local} for them.` : "No state on this lead — can't show their local time."}
                    {warn && <span className="block text-[hsl(45,95%,60%)] mt-0.5">{warn} Pick a time inside calling hours.</span>}
                  </p>
                );
              })()}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCallbackLead(null)}>Cancel</Button>
            <Button onClick={confirmCallback} disabled={!callbackDate || !callbackTime}>Save Callback</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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


// ─── Won history ─────────────────────────────────────────────────────────────
// Every lead this BDR marked Won (bdr_call_outcomes) or owns at stage "won",
// de-duplicated by lead id, newest first. Read-only; does not affect the queue.
const WON_PAGE = 200;

type WonEntry = { leadId: string; wonAt: string | null };
type WonRow = WonEntry & {
  business_name: string | null;
  owner_name: string | null;
  phone: string | null;
  appointmentAt: string | null;
};

function fmtDateTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function WonHistoryButton({ userId, onOpenLead }: { userId: string | null; onOpenLead: () => void }) {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<WonEntry[] | null>(null);
  const [rows, setRows] = useState<WonRow[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadEntries = useCallback(async () => {
    if (!userId) return;
    const [{ data: outs }, { data: wonLeads }] = await Promise.all([
      (supabase as any).from("bdr_call_outcomes").select("lead_id, logged_at")
        .eq("bdr_user_id", userId).eq("outcome", "Won")
        .order("logged_at", { ascending: false }).limit(5000),
      (supabase as any).from("nl_bdr_leads").select("id, updated_at")
        .eq("user_id", userId).eq("pipeline_stage", "won").limit(5000),
    ]);
    const map = new Map<string, string | null>();
    (outs || []).forEach((o: any) => {
      if (!o.lead_id) return;
      const prev = map.get(o.lead_id);
      if (!prev || (o.logged_at && o.logged_at > prev)) map.set(o.lead_id, o.logged_at || null);
    });
    (wonLeads || []).forEach((l: any) => {
      if (!map.has(l.id)) map.set(l.id, l.updated_at || null);
    });
    // Drop leads that have since been deleted so the count matches what's listed.
    const allIds = [...map.keys()];
    const alive = new Set<string>();
    for (let i = 0; i < allIds.length; i += 100) {
      const { data: ex } = await (supabase as any).from("nl_bdr_leads").select("id").in("id", allIds.slice(i, i + 100));
      (ex || []).forEach((r: any) => alive.add(r.id));
    }
    const list = [...map.entries()].filter(([id]) => alive.has(id)).map(([leadId, wonAt]) => ({ leadId, wonAt }))
      .sort((a, b) => (b.wonAt || "").localeCompare(a.wonAt || ""));
    setEntries(list);
    return list;
  }, [userId]);

  const loadDetails = useCallback(async (slice: WonEntry[]) => {
    if (!slice.length) return [] as WonRow[];
    const ids = slice.map((e) => e.leadId);
    const leadMap: Record<string, any> = {};
    const apptMap: Record<string, string> = {};
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const [{ data: leads }, { data: evts }] = await Promise.all([
        (supabase as any).from("nl_bdr_leads")
          .select("id, business_name, owner_name, phone, owner_direct_phone, front_desk_phone").in("id", chunk),
        (supabase as any).from("bdr_calendar_events")
          .select("lead_id, starts_at, source").in("lead_id", chunk).neq("source", "dialer")
          .order("starts_at", { ascending: false }),
      ]);
      (leads || []).forEach((l: any) => { leadMap[l.id] = l; });
      (evts || []).forEach((e: any) => { if (e.lead_id && !apptMap[e.lead_id]) apptMap[e.lead_id] = e.starts_at; });
    }
    // Leads deleted since being won are skipped.
    return slice.filter((e) => leadMap[e.leadId]).map((e) => {
      const l = leadMap[e.leadId];
      return {
        ...e,
        business_name: l.business_name,
        owner_name: l.owner_name,
        phone: l.owner_direct_phone || l.phone || l.front_desk_phone || null,
        appointmentAt: apptMap[e.leadId] || null,
      };
    });
  }, []);

  useEffect(() => { loadEntries(); }, [loadEntries]);

  const openSheet = async () => {
    setOpen(true);
    setRows([]);
    setLoadingMore(true);
    const list = (await loadEntries()) || [];
    setRows(await loadDetails(list.slice(0, WON_PAGE)));
    setLoadingMore(false);
  };

  const [offset, setOffset] = useState(WON_PAGE);
  useEffect(() => { if (open) setOffset(WON_PAGE); }, [open]);

  const loadMore = async () => {
    if (!entries) return;
    setLoadingMore(true);
    const more = await loadDetails(entries.slice(offset, offset + WON_PAGE));
    setRows((prev) => [...prev, ...more]);
    setOffset((o) => o + WON_PAGE);
    setLoadingMore(false);
  };

  const total = entries?.length ?? 0;

  return (
    <>
      <button
        type="button"
        onClick={openSheet}
        disabled={!userId}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium min-h-[36px] transition-colors"
        style={{ background: "hsla(142,72%,42%,.12)", color: "hsl(142,72%,62%)", border: "1px solid hsla(142,72%,42%,.35)" }}
      >
        <Trophy className="h-3.5 w-3.5" />
        Won history{entries ? ` (${total})` : ""}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-[hsl(215,35%,10%)] border-white/10 text-white p-0 gap-0 flex flex-col overflow-hidden max-h-[100dvh] h-[100dvh] sm:h-auto sm:max-h-[85dvh] w-full max-w-lg">
          <DialogHeader className="px-4 pt-4 pb-3 border-b border-white/10 shrink-0">
            <DialogTitle>Won history{entries ? ` (${total})` : ""}</DialogTitle>
          </DialogHeader>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2" style={{ overscrollBehaviorY: "contain", WebkitOverflowScrolling: "touch" }}>
            {loadingMore && rows.length === 0 ? (
              <div className="py-12 grid place-items-center"><Loader2 className="h-5 w-5 animate-spin text-white/40" /></div>
            ) : rows.length === 0 ? (
              <div className="py-12 text-center text-sm text-white/50">
                No won leads yet. When you log a "Won" outcome, the lead shows up here.
              </div>
            ) : (
              <>
                {rows.map((r) => (
                  <button
                    key={r.leadId}
                    type="button"
                    onClick={() => { setOpen(false); onOpenLead(); }}
                    className="w-full text-left rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.06] p-3 space-y-1"
                  >
                    <div className="text-sm font-semibold break-words">{r.business_name || "Unnamed firm"}</div>
                    <div className="text-xs text-white/60 break-words">
                      {r.owner_name || "—"}{r.phone ? ` · ${r.phone}` : ""}
                    </div>
                    <div className="text-[11px] text-white/45">
                      Won {fmtDateTime(r.wonAt)}
                      {r.appointmentAt && <span className="text-[hsl(142,72%,62%)]"> · Appointment {fmtDateTime(r.appointmentAt)}</span>}
                    </div>
                  </button>
                ))}
                {entries && offset < entries.length && (
                  <Button variant="ghost" className="w-full text-white/70" disabled={loadingMore} onClick={loadMore}>
                    {loadingMore ? <Loader2 className="h-4 w-4 animate-spin" /> : "Load more"}
                  </Button>
                )}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function FilterSelect({ label, value, allValue, allLabel, options, onChange }: {
  label: string; value: string; allValue: string; allLabel: string; options: [string, number][]; onChange: (v: string) => void;
}) {
  const on = value !== allValue;
  const total = options.reduce((x, [, c]) => x + c, 0);
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className="appearance-none rounded-lg pl-2.5 pr-7 py-1 text-[11px] font-medium outline-none max-w-[170px] truncate"
        style={{
          background: on ? "hsla(197,100%,55%,.28)" : "hsla(215,35%,16%,.5)",
          color: on ? "hsl(0,0%,100%)" : "hsl(0,0%,94%)",
          border: `1px solid ${on ? "hsla(197,100%,70%,.85)" : "hsla(211,96%,75%,.4)"}`,
          colorScheme: "dark",
        }}>
        <option value={allValue}>{allLabel} ({total})</option>
        {options.map(([name, count]) => <option key={name} value={name}>{name} ({count})</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 opacity-85" />
    </label>
  );
}
