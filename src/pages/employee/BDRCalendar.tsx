import { getAccountScope } from "@/lib/accountScope";
import { ClientVault } from "@/components/clients/ClientVault";
import { useEffect, useMemo, useState, useCallback } from "react";
import FormsMenu, { FormsBoard, ShareLinks } from "@/components/employee/FormsMenu";
import { Loader2, ChevronLeft, ChevronRight, Plus, Link2, Copy, Check, X, Trash2, Settings, ExternalLink, ChevronDown, Share2, ClipboardList, FileSignature } from "lucide-react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { ensureBdrCalendar, BdrCalendar } from "@/lib/bdrCalendar";
import { DAYS_OFF_KEY, daysOffOf } from "@/lib/availabilitySlots";
import { DaysOffPanel } from "@/components/calendar/DaysOffPanel";
import { CalendarLinksPanel } from "@/components/calendar/CalendarLinksPanel";
import CustomerProfilePanel from "@/components/CustomerProfilePanel";
import MeetingOutcomeSheet, { OUTCOME_KINDS, type OutcomeLead } from "@/components/employee/MeetingOutcomeSheet";
import ClientInviteCheckbox from "@/components/employee/ClientInviteCheckbox";
import MeetingSetupPanel from "@/components/employee/MeetingSetupPanel";
import DiscoveryNumbersDialog from "@/components/pipeline/DiscoveryNumbersDialog";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  MonthGrid,
  WeekGrid,
  DayAgendaSheet,
  CalendarGridSkeleton,
  CalendarAgendaSkeleton,
  CalendarEmptyState,
  BookingLinkCard,
  ViewSwitcher,
  resolveEventKind,
  eventColor,
  EVENT_LABEL,
  type CalendarEventLike,
} from "@/components/calendar";

interface Event {
  id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  source: string;
  outcome: string | null;
  stage: string | null;
  lead_id: string | null;
  notes: string | null;
  meeting_kind?: string | null;
  attempt_number?: number | null;
  is_external?: boolean | null;
  attendance?: string | null;
  client_id?: string | null;
}

/** Service-side meetings (onboarding, check-ins, weekly/service meetings, anything on a client's account) open the meeting
 *  itself — with its vault — instead of the sales lead profile (Dec 10 2026). */
const isServiceMeeting = (e: Event) => !!e.client_id || ["onboarding", "check_in", "service"].includes(e.meeting_kind || "")
  || ["service_meeting", "admin_weekly_recurring"].includes(e.source);

const SOURCE_TONE: Record<string, string> = {
  dialer: "hsl(211,96%,62%)",       // blue – call logs
  manual: "hsl(268,82%,68%)",       // purple – manual blocks
  booking_form: "hsl(146,68%,48%)", // green – booked appts
  sdr_mirror: "hsl(38,92%,58%)",    // amber – mirrored
};
const SOURCE_LABEL: Record<string, string> = {
  dialer: "Dialer",
  manual: "Manual",
  booking_form: "Booking",
  sdr_mirror: "Shared",
  external_booking: "Booked elsewhere",
  extra_meeting: "Extra meeting",
  closing_meeting: "Closing",
  onboarding_meeting: "Onboarding",
};

function startOfMonth(d: Date) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function endOfMonth(d: Date) { return new Date(d.getFullYear(), d.getMonth() + 1, 0); }
function startOfWeek(d: Date) { const x = new Date(d); x.setDate(d.getDate() - d.getDay()); x.setHours(0,0,0,0); return x; }
function addDays(d: Date, n: number) { const x = new Date(d); x.setDate(d.getDate() + n); return x; }
function sameDay(a: Date, b: Date) { return a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate(); }
function fmtTime(d: Date) { return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// A meeting that was moved (marked "rescheduled") is replaced by its new event, so it isn't shown —
// the row stays in the data for stats.
function dropMovedEvents<T extends { attendance?: string | null }>(rows: T[] | null | undefined): T[] {
  return (rows || []).filter((e) => e.attendance !== "rescheduled");
}

export default function BDRCalendar({ calendarId }: { calendarId?: string } = {}) {
  const isMobile = useIsMobile();
  const [calendar, setCalendar] = useState<BdrCalendar | null>(null);
  const [extraCalendars, setExtraCalendars] = useState<BdrCalendar[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"month" | "week">("month");
  const [cursor, setCursor] = useState(new Date());
  const [showAdd, setShowAdd] = useState(false);
  const [addPrefill, setAddPrefill] = useState<Date | null>(null);
  const [showShare, setShowShare] = useState(false);
  const [showBlock, setShowBlock] = useState(false);
  // "?settings=1" (the Calendars page's "Edit hours") opens Calendar settings straight away.
  const [showSettings, setShowSettings] = useState(() => new URLSearchParams(window.location.search).get("settings") === "1");
  const [copied, setCopied] = useState(false);
  const [selected, setSelected] = useState<Event | null>(null);
  const [profileLeadId, setProfileLeadId] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<Date>(new Date());
  const [showDaySheet, setShowDaySheet] = useState(false);
  const [creatingExtra, setCreatingExtra] = useState(false);

  // Dec 31 2026 (Niko): the person's own Google / Outlook / iCal calendar shows here as busy blocks (times only).
  const [busyEvents, setBusyEvents] = useState<Event[]>([]);
  const [busyTick, setBusyTick] = useState(0);
  useEffect(() => {
    if (calendarId || getAccountScope()?.asUserId) { setBusyEvents([]); return; }
    const from = new Date(Date.now() - 31 * 86400000).toISOString(), to = new Date(Date.now() + 62 * 86400000).toISOString();
    (supabase as any).rpc("my_busy_blocks", { p_from: from, p_to: to }).then(({ data }: any) => {
      setBusyEvents(((data || []) as { starts_at: string; ends_at: string }[]).map((b, i) => ({
        id: `busy-${i}-${b.starts_at}`, title: "Busy · your calendar", description: null, starts_at: b.starts_at, ends_at: b.ends_at,
        source: "outside_busy", outcome: null, stage: null, lead_id: null, notes: null, is_external: true,
      } as unknown as Event)));
    }, () => setBusyEvents([]));
  }, [calendarId, busyTick]);
  const shownEvents = useMemo(() => [...events, ...busyEvents], [events, busyEvents]);

  const handleEventClick = (e: Event) => {
    if ((e as any).source === "outside_busy") { toast({ title: "From your own calendar", description: "This time is busy on your Google, Outlook or Apple calendar. Change it there." }); return; }
    if (e.lead_id && !isServiceMeeting(e)) setProfileLeadId(e.lead_id);
    else setSelected(e);
  };

  useEffect(() => { (async () => {
    let cal: BdrCalendar | null;
    if (calendarId) {
      // Admin mode: load this exact calendar; never create one.
      const { data } = await (supabase as any)
        .from("bdr_calendars").select("*").eq("id", calendarId).maybeSingle();
      cal = (data as BdrCalendar) || null;
    } else {
      // Speed (Dec 6): your own calendar — start reading your events while the calendar record loads.
      const { data: { user: me } } = await supabase.auth.getUser();
      const ensureP = ensureBdrCalendar();
      if (me) {
        const evP = (supabase as any)
          .from("bdr_calendar_events")
          .select("id, title, description, starts_at, ends_at, source, outcome, stage, lead_id, notes, meeting_kind, attempt_number, is_external, attendance, client_id")
          .eq("user_id", me.id)
          .or("source.is.null,source.neq.dialer")
          .order("starts_at", { ascending: true })
          .then((r: any) => r);
        cal = await ensureP;
        if (cal && cal.user_id === me.id) {
          setCalendar(cal);
          const [{ data: eventRows }, { data: allCals }] = await Promise.all([
            evP,
            (supabase as any).from("bdr_calendars").select("*").eq("user_id", cal.user_id).eq("calendar_type", (cal as any).calendar_type || "sales").order("created_at", { ascending: true }),
          ]);
          setEvents(dropMovedEvents(eventRows));
          setExtraCalendars(((allCals || []) as BdrCalendar[]).filter((c) => c.id !== cal!.id));
          setLoading(false);
          return;
        }
      } else {
        cal = await ensureP;
      }
    }
    setCalendar(cal);
    if (cal) {
      const [{ data: eventRows }, { data: allCals }] = await Promise.all([
        (supabase as any)
          .from("bdr_calendar_events")
          .select("id, title, description, starts_at, ends_at, source, outcome, stage, lead_id, notes, meeting_kind, attempt_number, is_external, attendance, client_id")
          .eq("user_id", cal.user_id)
          .or("source.is.null,source.neq.dialer") // Dialer call outcomes stay in the data (stats) but never show on a calendar (Niko, Dec 5)
          .order("starts_at", { ascending: true }),
        (supabase as any)
          .from("bdr_calendars")
          .select("*")
          .eq("user_id", cal.user_id)
          .eq("calendar_type", (cal as any).calendar_type || "sales")
          .order("created_at", { ascending: true }),
      ]);
      setEvents(dropMovedEvents(eventRows));
      setExtraCalendars(((allCals || []) as BdrCalendar[]).filter((c) => c.id !== cal.id));
    }
    setLoading(false);
  })(); }, [calendarId]);

  const reloadCalendars = useCallback(async () => {
    if (!calendar) return;
    const { data: allCals } = await (supabase as any)
      .from("bdr_calendars")
      .select("*")
      .eq("user_id", calendar.user_id)
      .eq("calendar_type", (calendar as any).calendar_type || "sales")
      .order("created_at", { ascending: true });
    setExtraCalendars(((allCals || []) as BdrCalendar[]).filter((c) => c.id !== calendar.id));
  }, [calendar]);

  const refresh = useCallback(async () => {
    if (!calendar) return;
    const { data } = await (supabase as any)
      .from("bdr_calendar_events")
      .select("id, title, description, starts_at, ends_at, source, outcome, stage, lead_id, notes, meeting_kind, attempt_number, is_external, attendance, client_id")
      .eq("user_id", calendar.user_id)
      .or("source.is.null,source.neq.dialer") // Dialer call outcomes stay in the data (stats) but never show on a calendar (Niko, Dec 5)
      .order("starts_at", { ascending: true });
    setEvents(dropMovedEvents(data));
  }, [calendar]);

  const visibleEvents = useMemo(() => {
    const start = view === "month" ? startOfMonth(cursor) : startOfWeek(cursor);
    const end = view === "month" ? endOfMonth(cursor) : addDays(startOfWeek(cursor), 6);
    end.setHours(23,59,59,999);
    return shownEvents.filter(e => {
      const d = new Date(e.starts_at);
      return d >= start && d <= end;
    });
  }, [shownEvents, view, cursor]);

  const eventsByDay = useMemo(() => {
    const m = new Map<string, Event[]>();
    visibleEvents.forEach(e => {
      const d = new Date(e.starts_at);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push(e);
    });
    return m;
  }, [visibleEvents]);

  const origin = typeof window !== "undefined" ? window.location.origin : "https://newlight-app.com";
  const bookingUrl = calendar?.booking_slug ? `${origin}/sales/book/${calendar.booking_slug}` : "";

  const onCellClick = (date: Date) => {
    const d = new Date(date);
    setSelectedDay(d);
    if (d.getHours() === 0) d.setHours(9, 0, 0, 0);
    setAddPrefill(d);
    setShowAdd(true);
  };

  const openPrimaryBookingLink = () => {
    if (!bookingUrl) {
      toast({ title: "No booking link yet", description: "Configure it under Settings." });
      return;
    }
    window.open(bookingUrl, "_blank", "noopener,noreferrer");
  };

  const addAnotherBookingLink = async () => {
    if (!calendar || creatingExtra) return;
    setCreatingExtra(true);
    try {
      const rand = Math.random().toString(36).slice(2, 6);
      const base = (calendar.booking_slug || "bdr").replace(/-alt.*$/, "");
      const slug = `${base}-alt-${rand}`;
      const { data, error } = await (supabase as any)
        .from("bdr_calendars")
        .insert({
          user_id: calendar.user_id,
          client_id: (calendar as any).client_id,
          calendar_type: (calendar as any).calendar_type || "sales",
          name: `Extra Booking Link (${extraCalendars.length + 2})`,
          booking_slug: slug,
        })
        .select("*")
        .single();
      if (error) throw error;
      setExtraCalendars((prev) => [...prev, data as BdrCalendar]);
      setShowShare(true);
      toast({ title: "New booking link created" });
    } catch (e: any) {
      toast({ title: "Couldn't create link", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setCreatingExtra(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <CalendarGridSkeleton />
        <CalendarAgendaSkeleton />
      </div>
    );
  }
  if (!calendar) {
    return <div className="p-8 text-white/60 text-sm">{calendarId ? "Calendar not found." : "Could not load your calendar."}</div>;
  }

  return (
    <div className="space-y-5 pb-24 relative">
      {!calendarId && !getAccountScope()?.asUserId && <OwnCalendarPrompt onSaved={() => setBusyTick((t) => t + 1)} />}
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">{calendar.name}</h1>
          <p className="text-xs text-white/50 mt-1">Your personal pipeline calendar</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Forms: one small button with a dropdown of all four forms (Onboarding Prep (2)/3 ask which lead here). */}
          {!getAccountScope() && <FormsMenu onManage={() => setShowShare(true)} className="h-8 px-3 text-[12px]" />}
          <Button variant="outline" size="sm" onClick={() => setShowBlock(true)} className="h-8 rounded-full border-white/15 bg-transparent text-[12px] text-white/80">Block time</Button>
          <Button variant="outline" size="sm" onClick={() => setShowSettings(true)} className="h-8 rounded-full border-white/15 bg-transparent text-[12px] text-white/80">Hours &amp; days off</Button>
          <Button variant="ghost" size="icon" onClick={() => setShowSettings(true)}
            aria-label="Calendar settings"
            className="h-9 w-9 text-white/65 hover:text-white hover:bg-white/5 rounded-full">
            <Settings className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <ShareLinks ownerName={calendar.name} />
      </div>
      <FormsBoard />

      {/* Nav toolbar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0">
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-white/70 hover:text-white hover:bg-white/5" onClick={() => {
            const d = new Date(cursor);
            if (view === "month") d.setMonth(d.getMonth() - 1); else d.setDate(d.getDate() - 7);
            setCursor(d);
          }}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="text-white text-base font-semibold px-1 truncate min-w-0">
            {view === "month"
              ? cursor.toLocaleDateString([], { month: typeof window !== "undefined" && window.innerWidth < 640 ? "short" : "long", year: "numeric" })
              : `${startOfWeek(cursor).toLocaleDateString([], { month: "short", day: "numeric" })} – ${addDays(startOfWeek(cursor),6).toLocaleDateString([], { month: "short", day: "numeric" })}`}
          </span>
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-white/70 hover:text-white hover:bg-white/5" onClick={() => {
            const d = new Date(cursor);
            if (view === "month") d.setMonth(d.getMonth() + 1); else d.setDate(d.getDate() + 7);
            setCursor(d);
          }}><ChevronRight className="h-4 w-4" /></Button>
          <Button variant="ghost" size="sm" className="h-8 px-3 ml-1 text-white/70 text-xs rounded-full hover:text-white hover:bg-white/5" onClick={() => { const t = new Date(); setCursor(t); setSelectedDay(t); }}>Today</Button>
        </div>
        {/* Dec 30 2026 (Niko): forms and booking links sit right next to the grid. */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {getAccountScope() && <FormsMenu onManage={() => setShowShare(true)} className="h-8 px-3 text-[12px] border-sky-400/40 bg-sky-400/10 text-white" />}
          <ViewSwitcher<"month" | "week"> value={view} onChange={setView} views={[
            { key: "month", label: "Month" },
            { key: "week", label: "Week" },
          ]} />
        </div>
      </div>

      {view === "month" ? (
        <>
          <MonthGrid
            monthCursor={cursor}
            selectedDay={selectedDay}
            events={visibleEvents.map<CalendarEventLike>((e) => ({
              id: e.id,
              startsAt: e.starts_at,
              endsAt: e.ends_at,
              title: e.title,
              description: e.description,
              kind: resolveEventKind(e.source),
              raw: e,
            }))}
            onSelectDay={(d) => {
              setSelectedDay(d);
              if (isMobile) setShowDaySheet(true);
            }}
          />
          <DayAgendaSheet
            day={selectedDay}
            open={showDaySheet}
            onOpenChange={setShowDaySheet}
            eventCount={
              (eventsByDay.get(`${selectedDay.getFullYear()}-${selectedDay.getMonth()}-${selectedDay.getDate()}`) || []).length
            }
          >
            <DayAgenda
              day={selectedDay}
              events={eventsByDay.get(`${selectedDay.getFullYear()}-${selectedDay.getMonth()}-${selectedDay.getDate()}`) || []}
              onEventClick={handleEventClick}
            />
          </DayAgendaSheet>
        </>
      ) : (
        <WeekGrid
          weekCursor={cursor}
          selectedDay={selectedDay}
          events={shownEvents.map<CalendarEventLike>((e) => ({
            id: e.id,
            startsAt: e.starts_at,
            endsAt: e.ends_at,
            title: e.title,
            description: e.description,
            kind: resolveEventKind(e.source),
            raw: e,
          }))}
          onSelectDay={setSelectedDay}
          onEventClick={(ev) => handleEventClick((ev.raw as Event) ?? (ev as unknown as Event))}
        />
      )}



      {/* Floating Add button */}
      <button
        onClick={() => { setAddPrefill((() => { const d = new Date(selectedDay); d.setHours(9,0,0,0); return d; })()); setShowAdd(true); }}
        aria-label="Add event"
        className="fixed bottom-20 right-5 sm:bottom-6 sm:right-6 z-30 h-14 w-14 rounded-full flex items-center justify-center text-white transition-transform active:scale-95"
        style={{ background: "hsl(211,96%,56%)", boxShadow: "0 10px 30px -8px hsla(211,96%,55%,.6), 0 0 0 1px hsla(211,96%,70%,.3) inset" }}>
        <Plus className="h-6 w-6" />
      </button>

      <BlockTimeDialog open={showBlock} onOpenChange={setShowBlock} calendar={calendar} onCreated={() => { setShowBlock(false); refresh(); }} />
      <QuickAddDialog
        open={showAdd}
        onOpenChange={setShowAdd}
        prefill={addPrefill}
        calendar={calendar}
        onCreated={() => { setShowAdd(false); refresh(); }}
      />

      <ShareDialog
        open={showShare}
        onOpenChange={setShowShare}
        origin={origin}
        primary={calendar}
        extras={extraCalendars}
        onExtrasChanged={reloadCalendars}
      />

      <EventDetailDialog event={selected} bookingUrl={bookingUrl} onClose={() => setSelected(null)} onDeleted={() => { setSelected(null); refresh(); }}
        onOpenLead={(id) => { setSelected(null); setProfileLeadId(id); }} />

      <CustomerProfilePanel
        open={!!profileLeadId}
        onOpenChange={(v) => { if (!v) setProfileLeadId(null); }}
        leadId={profileLeadId}
        onUpdated={refresh}
      />

      <SettingsDialog
        open={showSettings}
        onOpenChange={setShowSettings}
        calendar={calendar}
        bookingUrl={bookingUrl}
        onSaved={(updated) => setCalendar(updated)}
        adminMode={!!calendarId}
      />
    </div>
  );
}

function DayAgenda({ day: _day, events, onEventClick }: {
  day: Date; events: Event[]; onEventClick: (e: Event) => void;
}) {
  const sorted = [...events].sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
  if (sorted.length === 0) {
    return (
      <CalendarEmptyState
        title="No events scheduled"
        description="Tap + to add one."
        compact
      />
    );
  }
  return (
    <div className="space-y-2">
      {sorted.map(e => {
        const kind = resolveEventKind(e.source);
        const tone = eventColor(kind);
        return (
          <button
            key={e.id}
            onClick={() => onEventClick(e)}
            className="w-full flex items-center gap-3 text-left px-3 py-3 rounded-xl bg-card/80 border border-border transition-all hover:translate-x-0.5 focus-visible:ring-2 focus-visible:ring-ring focus:outline-none min-h-11"
            style={{ borderLeft: `3px solid ${tone}` }}
          >
            <div className="flex flex-col items-center justify-center w-14 shrink-0">
              <span className="text-[11px] text-foreground/70 font-medium leading-none">{fmtTime(new Date(e.starts_at))}</span>
              <span className="text-[10px] text-muted-foreground mt-0.5 leading-none">{fmtTime(new Date(e.ends_at))}</span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm text-foreground truncate font-medium">{e.title}</div>
              {e.description && <div className="text-[11px] text-muted-foreground truncate mt-0.5">{e.description}</div>}
            </div>
            <span
              className="text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0"
              style={{ background: `color-mix(in oklab, ${tone} 18%, transparent)`, color: tone }}
            >
              {EVENT_LABEL[kind] || e.source}
            </span>
          </button>
        );
      })}
    </div>
  );
}




function QuickAddDialog({ open, onOpenChange, prefill, calendar, onCreated }: {
  open: boolean; onOpenChange: (v: boolean) => void; prefill: Date | null; calendar: BdrCalendar; onCreated: () => void;
}) {
  const [title, setTitle] = useState("");
  const [business, setBusiness] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("09:30");
  const [recurring, setRecurring] = useState(false);
  const [frequency, setFrequency] = useState<"weekly" | "biweekly">("weekly");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [inviteClient, setInviteClient] = useState(true);

  useEffect(() => {
    if (open) {
      setInviteClient(true);
      const base = prefill || (() => { const d = new Date(); d.setMinutes(0,0,0); d.setHours(d.getHours()+1); return d; })();
      const pad = (n: number) => String(n).padStart(2, "0");
      setDate(`${base.getFullYear()}-${pad(base.getMonth()+1)}-${pad(base.getDate())}`);
      setStartTime(`${pad(base.getHours())}:${pad(base.getMinutes())}`);
      const endBase = new Date(base.getTime() + 30 * 60_000);
      setEndTime(`${pad(endBase.getHours())}:${pad(endBase.getMinutes())}`);
      setTitle(""); setNotes("");
      setBusiness(""); setName(""); setPhone(""); setEmail("");
      setRecurring(false); setFrequency("weekly");
    }
  }, [open, prefill]);

  const save = async () => {
    if (!date || !startTime || !endTime) return;
    const finalTitle = title.trim() || name.trim() || business.trim() || "Meeting";
    setSaving(true);
    const startDate = new Date(`${date}T${startTime}`);
    let endDate = new Date(`${date}T${endTime}`);
    if (endDate <= startDate) endDate = new Date(startDate.getTime() + 30 * 60_000);

    const metadata: Record<string, string | boolean> = {};
    // Only NewLight's own sales calendar sends Zoom invites for hand-added meetings.
    if (email.trim() && !recurring && !(calendar as any).client_id) metadata.notify_client = inviteClient;
    if (name.trim()) metadata.customer_name = name.trim();
    if (phone.trim()) metadata.phone = phone.trim();
    if (business.trim()) metadata.business_name = business.trim();
    if (email.trim()) metadata.email = email.trim();

    const baseRow = {
      user_id: calendar.user_id,
      client_id: (calendar as any).client_id,
      calendar_id: calendar.id,
      title: finalTitle,
      notes: notes || null,
      description: notes || null,
      metadata,
      source: "manual",
    };

    let error: any = null;
    if (!recurring) {
      ({ error } = await (supabase as any).from("bdr_calendar_events").insert({
        ...baseRow,
        starts_at: startDate.toISOString(),
        ends_at: endDate.toISOString(),
      }));
    } else {
      const seriesId = crypto.randomUUID();
      const stepDays = frequency === "biweekly" ? 14 : 7;
      const durationMs = endDate.getTime() - startDate.getTime();
      const occurrences = Array.from({ length: 12 }, (_, i) => {
        const s = new Date(startDate);
        s.setDate(s.getDate() + stepDays * i);
        return { starts_at: s.toISOString(), ends_at: new Date(s.getTime() + durationMs).toISOString() };
      });
      const recurrenceEnd = occurrences[occurrences.length - 1].starts_at;
      ({ error } = await (supabase as any).from("bdr_calendar_events").insert(
        occurrences.map(o => ({
          ...baseRow,
          starts_at: o.starts_at,
          ends_at: o.ends_at,
          recurrence_frequency: frequency,
          recurrence_series_id: seriesId,
          recurrence_end_date: recurrenceEnd,
        })),
      ));
    }

    setSaving(false);
    if (error) { toast({ title: "Couldn't save event", description: error.message, variant: "destructive" }); return; }
    toast({ title: recurring ? "12 recurring events added" : "Event added" });
    onCreated();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[hsl(215,35%,10%)] border-white/10 text-white rounded-2xl max-h-[88vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="text-lg">Add Event</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-white/60">Title</Label>
            <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Follow-up call, block, reminder…" className="bg-white/5 border-white/10 text-white h-11" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-white/60">Business</Label>
            <Input value={business} onChange={e => setBusiness(e.target.value)} placeholder="Business name" className="bg-white/5 border-white/10 text-white h-11" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-white/60">Name</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Attendee name" className="bg-white/5 border-white/10 text-white h-11" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-white/60">Phone</Label>
            <Input value={phone} onChange={e => setPhone(e.target.value)} placeholder="(805) 555-0123" className="bg-white/5 border-white/10 text-white h-11" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-white/60">Email</Label>
            <Input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@company.com" className="bg-white/5 border-white/10 text-white h-11" />
          </div>
          {!(calendar as any).client_id && (
            <ClientInviteCheckbox
              checked={inviteClient}
              onChange={setInviteClient}
              disabled={!email.trim() || recurring}
              hint={recurring ? "Recurring events don't get a Zoom link or invites." : !email.trim() ? "Add the attendee's email above to create a Zoom link and invite them." : undefined}
            />
          )}
          <div className="space-y-1.5">
            <Label className="text-xs text-white/60">Date</Label>
            <Input type="date" value={date} onChange={e => setDate(e.target.value)} className="bg-white/5 border-white/10 text-white h-11" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label className="text-xs text-white/60">Start time</Label>
              <Input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} className="bg-white/5 border-white/10 text-white h-11" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-white/60">End time</Label>
              <Input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} className="bg-white/5 border-white/10 text-white h-11" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-white/60">Recurring</Label>
            <div className="grid grid-cols-2 gap-2">
              {([["One-time", false], ["Recurring", true]] as const).map(([label, val]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setRecurring(val)}
                  className={`h-11 rounded-lg border text-sm font-medium transition-colors ${
                    recurring === val
                      ? "bg-[hsl(211,96%,56%)] border-[hsl(211,96%,56%)] text-white"
                      : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {recurring && (
              <div className="grid grid-cols-2 gap-2 pt-2">
                {([["Weekly", "weekly"], ["Bi-weekly", "biweekly"]] as const).map(([label, val]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setFrequency(val)}
                    className={`h-11 rounded-lg border text-sm font-medium transition-colors ${
                      frequency === val
                        ? "bg-[hsl(211,96%,56%)] border-[hsl(211,96%,56%)] text-white"
                        : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {recurring && (
              <p className="text-[11px] text-white/45 pt-1">Creates 12 occurrences starting from the selected date.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-white/60">Notes</Label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3}
              placeholder="Optional details…"
              className="w-full bg-white/5 border border-white/10 rounded-md px-3 py-2 text-sm text-white" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="text-white/70">Cancel</Button>
          <Button onClick={save} disabled={saving || !date} className="bg-[hsl(211,96%,56%)] hover:bg-[hsl(211,96%,48%)] rounded-full px-5">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Event"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ShareDialog({ open, onOpenChange, origin, primary, extras, onExtrasChanged }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  origin: string;
  primary: BdrCalendar | null;
  extras: BdrCalendar[];
  onExtrasChanged: () => void | Promise<void>;
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const copy = (key: string, url: string) => {
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };
  const openLink = (url: string) => {
    if (!url) return;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const discoveryUrlFor = (c: BdrCalendar) =>
    c.booking_slug ? `${origin}/sales/book/${c.booking_slug}` : "";

  const saveRename = async (cal: BdrCalendar) => {
    const nextName = editingName.trim();
    if (!nextName || nextName === cal.name) { setEditingId(null); return; }
    setBusyId(cal.id);
    const { error } = await (supabase as any)
      .from("bdr_calendars").update({ name: nextName }).eq("id", cal.id);
    setBusyId(null);
    if (error) { toast({ title: "Couldn't rename", description: error.message, variant: "destructive" }); return; }
    setEditingId(null);
    await onExtrasChanged();
    toast({ title: "Renamed" });
  };

  const deleteExtra = async (cal: BdrCalendar) => {
    const { count: upcoming } = await (supabase as any).from("bdr_calendar_events")
      .select("id", { count: "exact", head: true }).eq("calendar_id", cal.id).gte("starts_at", new Date().toISOString());
    const warn = upcoming ? ` It still has ${upcoming} upcoming appointment${upcoming === 1 ? "" : "s"}, which will be lost from the calendar.` : "";
    if (!confirm(`Delete "${cal.name}"? Its booking link will stop working.${warn}`)) return;
    setBusyId(cal.id);
    const { error } = await (supabase as any).from("bdr_calendars").delete().eq("id", cal.id);
    setBusyId(null);
    if (error) { toast({ title: "Couldn't delete", description: error.message, variant: "destructive" }); return; }
    await onExtrasChanged();
    toast({ title: "Booking link deleted" });
  };

  const CalendarBlock = ({ cal, isPrimary }: { cal: BdrCalendar; isPrimary: boolean }) => {
    const isEditing = editingId === cal.id;
    const rename = () => { setEditingId(cal.id); setEditingName(cal.name); };
    return (
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-3">
        <div className="flex items-center gap-2">
          {isEditing ? (
            <>
              <Input
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                className="bg-white/5 border-white/10 text-white h-8 text-sm"
                autoFocus
              />
              <Button size="sm" className="h-8 bg-[hsl(211,96%,56%)] hover:bg-[hsl(211,96%,48%)]"
                disabled={busyId === cal.id}
                onClick={() => saveRename(cal)}>
                {busyId === cal.id ? <Loader2 className="h-3 w-3 animate-spin" /> : "Save"}
              </Button>
              <Button size="sm" variant="ghost" className="h-8 text-white/60"
                onClick={() => setEditingId(null)}>Cancel</Button>
            </>
          ) : (
            <div className="text-sm font-semibold text-white flex-1 truncate">
              {cal.name}
              {isPrimary && <span className="ml-2 text-[10px] uppercase tracking-wider text-[hsl(211,96%,70%)]">Primary</span>}
            </div>
          )}
        </div>
        <BookingLinkCard
          name="Discovery Call"
          badge="Meeting 1"
          url={discoveryUrlFor(cal)}
          onEdit={rename}
          onDelete={isPrimary ? undefined : () => deleteExtra(cal)}
        />
        <p className="text-[11px] text-white/45 px-1">
          Meeting 2 (Close) and Meeting 3 (Pay &amp; Sign) are not public booking links — the closing meeting is scheduled from Onboarding Prep on each lead, and Pay &amp; Sign is auto-generated after Onboarding Prep submits.
        </p>
      </div>
    );
  };


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[hsl(215,35%,10%)] border-white/10 text-white max-h-[85dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>Your booking links</DialogTitle></DialogHeader>
        <p className="text-xs text-white/60">Share these with prospects. Bookings show up on your calendar and are added to My Leads.</p>
        <div className="space-y-3 mt-2">
          {primary && <CalendarBlock cal={primary} isPrimary />}
          {extras.map((c) => <CalendarBlock key={c.id} cal={c} isPrimary={false} />)}
        </div>
      </DialogContent>
    </Dialog>
  );
}


function EventDetailDialog({ event, onClose, onDeleted, bookingUrl = "", onOpenLead }: { event: Event | null; onClose: () => void; onDeleted: () => void; bookingUrl?: string; onOpenLead?: (leadId: string) => void }) {
  const [deleting, setDeleting] = useState(false);
  // The client account this meeting belongs to (its own client_id, or the lead's provisioned workspace) — for the vault.
  const [vaultClient, setVaultClient] = useState<string | null>(null);
  useEffect(() => {
    setVaultClient(null);
    if (!event) return;
    // Dec 31 2026: the service vault is NewLight's record of its own client meetings — never inside a firm's
    // account (every firm meeting has a client_id) and never on a blocked-time entry.
    if (getAccountScope() || (event as any).metadata?.block) return;
    if (event.client_id) { setVaultClient(event.client_id); return; }
    if (!event.lead_id || !isServiceMeeting(event)) return;
    (supabase as any).from("nl_bdr_leads").select("provisioned_client_id").eq("id", event.lead_id).maybeSingle()
      .then(({ data }: any) => setVaultClient(data?.provisioned_client_id || null));
  }, [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [cancelLead, setCancelLead] = useState<OutcomeLead | null>(null);
  const [numbersOpen, setNumbersOpen] = useState(false);
  if (!event) return null;
  const tracked = !!event.lead_id && OUTCOME_KINDS.includes((event.meeting_kind || "") as any);
  const start = new Date(event.starts_at);
  const end = new Date(event.ends_at);
  const remove = async () => {
    setDeleting(true);
    if (tracked) {
      // Tracked meetings are never deleted — cancelling requires an outcome.
      const { data: lead, error: leadErr } = await (supabase as any).from("nl_bdr_leads")
        .select("id, client_id, business_name, crm_deal_id").eq("id", event.lead_id).maybeSingle();
      setDeleting(false);
      if (leadErr || !lead) { toast({ title: "Couldn't load lead", description: leadErr?.message || "Lead not found", variant: "destructive" }); return; }
      setCancelLead(lead);
      return;
    }
    const { error } = await (supabase as any).from("bdr_calendar_events").delete().eq("id", event.id);
    setDeleting(false);
    if (error) { toast({ title: "Couldn't delete", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Event deleted" });
    onDeleted();
  };
  if (cancelLead) {
    return (
      <MeetingOutcomeSheet
        mode="cancel"
        event={{ id: event.id, lead_id: event.lead_id, meeting_kind: event.meeting_kind ?? null, attempt_number: event.attempt_number ?? null, starts_at: event.starts_at, source: event.source }}
        lead={cancelLead}
        onCancel={() => setCancelLead(null)}
        onDone={() => { setCancelLead(null); onDeleted(); }}
      />
    );
  }
  return (
    <Dialog open={!!event} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="bg-[hsl(215,35%,10%)] border-white/10 text-white max-h-[88dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{event.title}</DialogTitle></DialogHeader>
        <div className="space-y-2 text-sm">
          <div className="text-white/70">{start.toLocaleString()} – {fmtTime(end)}</div>
          <div className="flex items-center gap-2 text-xs">
            <span className="px-2 py-0.5 rounded" style={{ background: `${SOURCE_TONE[event.source] || "#888"}22`, color: SOURCE_TONE[event.source] || "#fff" }}>{SOURCE_LABEL[event.source] || event.source}</span>
            {event.is_external && <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">Away from our Zoom</span>}
            {event.outcome && <span className="text-white/60">Outcome: {event.outcome}</span>}
            {event.stage && <span className="text-white/60">Stage: {event.stage}</span>}
            {event.lead_id && <span className="ml-auto"><FormsMenu lead={{ id: event.lead_id }} /></span>}
          </div>
          {event.description && <p className="text-white/70 whitespace-pre-wrap">{event.description}</p>}
          {event.notes && event.notes !== event.description && <p className="text-white/60 text-xs whitespace-pre-wrap">{event.notes}</p>}
          {event.lead_id && onOpenLead && isServiceMeeting(event) && (
            <Button type="button" size="sm" variant="outline" className="w-full border-white/15 bg-white/5 text-white hover:bg-white/10" onClick={() => onOpenLead(event.lead_id!)}>
              Open their profile
            </Button>
          )}
          {vaultClient && <ClientVault clientId={vaultClient} meetings={[]} eventId={event.id} />}
          {tracked && (event.meeting_kind === "discovery" || event.meeting_kind === "closing") && (
            <Button type="button" size="sm" variant="outline" className="w-full border-white/15 bg-white/5 text-white hover:bg-white/10"
              onClick={() => setNumbersOpen(true)}>
              Discovery numbers
            </Button>
          )}
          {tracked && !["rescheduled", "cancelled"].includes(event.attendance || "") && (
            <MeetingSetupPanel
              eventId={event.id}
              leadId={event.lead_id!}
              startsAt={event.starts_at}
              initialAway={!!event.is_external}
            />
          )}
        </div>
        <DiscoveryNumbersDialog
          lead={numbersOpen && event.lead_id ? { id: event.lead_id } : null}
          eventId={event.id}
          onClose={() => setNumbersOpen(false)}
        />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} className="text-white/70"><X className="h-4 w-4 mr-1" />Close</Button>
          <Button variant="destructive" onClick={remove} disabled={deleting}>
            {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Trash2 className="h-4 w-4 mr-1" />{tracked ? "Cancel meeting" : "Delete"}</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const DAYS: { key: string; label: string }[] = [
  { key: "mon", label: "Monday" },
  { key: "tue", label: "Tuesday" },
  { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" },
  { key: "sat", label: "Saturday" },
  { key: "sun", label: "Sunday" },
];

const TIMEZONES = [
  "America/Los_Angeles","America/Denver","America/Chicago","America/New_York",
  "America/Phoenix","America/Anchorage","Pacific/Honolulu",
  "America/Toronto","America/Vancouver","America/Mexico_City",
  "Europe/London","Europe/Dublin","Europe/Paris","Europe/Berlin","Europe/Madrid","Europe/Rome",
  "Africa/Johannesburg","Asia/Dubai","Asia/Kolkata","Asia/Singapore","Asia/Hong_Kong",
  "Asia/Tokyo","Australia/Sydney","Pacific/Auckland",
];

function SettingsDialog({ open, onOpenChange, calendar, bookingUrl, onSaved, adminMode = false }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  calendar: BdrCalendar;
  bookingUrl: string;
  onSaved: (cal: BdrCalendar) => void;
  adminMode?: boolean;
}) {
  const [name, setName] = useState(calendar.name);
  const [tz, setTz] = useState(calendar.timezone);
  const [bookingTitle, setBookingTitle] = useState(calendar.booking_title || "");
  const [bookingDesc, setBookingDesc] = useState(calendar.booking_description || "");
  const [bookingActive, setBookingActive] = useState(calendar.booking_active);
  const [roundRobin, setRoundRobin] = useState<boolean>((calendar as any).round_robin_pool ?? false);
  const [bookingFormId, setBookingFormId] = useState<string>((calendar as any).booking_form_id ?? "");
  const [availableForms, setAvailableForms] = useState<Array<{ id: string; form_name: string }>>([]);
  const [availability, setAvailability] = useState(calendar.availability);
  const [daysOff, setDaysOff] = useState<string[]>(daysOffOf(calendar.availability));
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);


  useEffect(() => {
    if (open) {
      setName(calendar.name);
      setTz(calendar.timezone);
      setBookingTitle(calendar.booking_title || "");
      setBookingDesc(calendar.booking_description || "");
      setBookingActive(calendar.booking_active);
      setRoundRobin((calendar as any).round_robin_pool ?? false);
      setBookingFormId((calendar as any).booking_form_id ?? "");
      setAvailability(calendar.availability);
      setDaysOff(daysOffOf(calendar.availability));
      (async () => {
        let q = (supabase as any)
          .from("client_forms")
          .select("id, form_name");
        if (adminMode && (calendar as any).client_id) q = q.eq("client_id", (calendar as any).client_id);
        const { data } = await q.order("form_name", { ascending: true });
        setAvailableForms((data || []).map((f: any) => ({ id: f.id, form_name: f.form_name })));
      })();
    }
  }, [open, calendar]);


  const updateDay = (key: string, patch: Partial<{ enabled: boolean; start: string; end: string }>) => {
    setAvailability(prev => ({
      ...prev,
      [key]: { enabled: true, start: "09:00", end: "17:00", ...prev[key], ...patch },
    }));
  };

  const copyLink = () => {
    if (!bookingUrl) return;
    navigator.clipboard.writeText(bookingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    // Merge edited weekday keys into the stored availability so unknown keys
    // (e.g. _busy_per_day) survive an hours edit.
    const mergedAvailability: Record<string, any> = { ...((calendar.availability as any) || {}) };
    DAYS.forEach((d) => {
      if ((availability as any)[d.key] !== undefined) mergedAvailability[d.key] = (availability as any)[d.key];
    });
    mergedAvailability[DAYS_OFF_KEY] = daysOff.filter((d) => d >= new Date().toISOString().slice(0, 10));
    const patch = {
      name: name.trim(),
      timezone: tz,
      availability: mergedAvailability,
      booking_title: bookingTitle.trim() || null,
      booking_description: bookingDesc.trim() || null,
      booking_active: bookingActive,
      round_robin_pool: roundRobin,
      booking_form_id: bookingFormId || null,
    };
    const { data, error } = await (supabase as any)
      .from("bdr_calendars")
      .update(patch)
      .eq("id", calendar.id)
      .select("*")
      .single();
    setSaving(false);
    if (error) {
      toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Settings saved" });
    onSaved(data as BdrCalendar);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[hsl(215,35%,10%)] border-white/10 text-white max-w-lg max-h-[85dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>Calendar Settings</DialogTitle></DialogHeader>

        <div className="space-y-5">
          {/* Name + Timezone */}
          <section className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-white/60">Calendar name</Label>
              <Input value={name} onChange={e => setName(e.target.value)} className="bg-white/5 border-white/10 text-white" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-white/60">Timezone</Label>
              <select value={tz} onChange={e => setTz(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-md px-3 py-2 text-sm text-white">
                {TIMEZONES.map(z => <option key={z} value={z} className="bg-[hsl(215,35%,12%)]">{z}</option>)}
              </select>
            </div>
          </section>

          {/* Availability */}
          <section className="space-y-2">
            <div className="text-xs uppercase tracking-wider text-white/50 font-semibold">Availability hours</div>
            <div className="space-y-1.5">
              {DAYS.map(d => {
                const cfg = availability[d.key] || { enabled: false, start: "09:00", end: "17:00" };
                return (
                  <div key={d.key} className="flex items-center gap-2 text-sm">
                    <label className="flex items-center gap-2 w-28 shrink-0 cursor-pointer">
                      <input type="checkbox" checked={!!cfg.enabled}
                        onChange={e => updateDay(d.key, { enabled: e.target.checked })}
                        className="h-4 w-4 accent-[hsl(211,96%,56%)] cursor-pointer" />
                      <span className="text-white/80">{d.label}</span>
                    </label>
                    <Input type="time" value={cfg.start} disabled={!cfg.enabled}
                      onChange={e => updateDay(d.key, { start: e.target.value })}
                      className="bg-white/5 border-white/10 text-white h-9 flex-1 disabled:opacity-40" />
                    <span className="text-white/40 text-xs">to</span>
                    <Input type="time" value={cfg.end} disabled={!cfg.enabled}
                      onChange={e => updateDay(d.key, { end: e.target.value })}
                      className="bg-white/5 border-white/10 text-white h-9 flex-1 disabled:opacity-40" />
                  </div>
                );
              })}
            </div>
          </section>

          <DaysOffPanel value={daysOff} onChange={setDaysOff} />
          <CalendarLinksPanel />

          {/* Booking form settings */}
          <section className="space-y-3">
            <div className="text-xs uppercase tracking-wider text-white/50 font-semibold">Booking page</div>
            <div className="space-y-1.5">
              <Label className="text-xs text-white/60">Page title</Label>
              <Input value={bookingTitle} onChange={e => setBookingTitle(e.target.value)}
                placeholder={calendar.name}
                className="bg-white/5 border-white/10 text-white" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-white/60">Description / bio</Label>
              <textarea value={bookingDesc} onChange={e => setBookingDesc(e.target.value)} rows={3}
                placeholder="Tell prospects what to expect from this call…"
                className="w-full bg-white/5 border border-white/10 rounded-md px-3 py-2 text-sm text-white" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-white/60">Booking Form (optional)</Label>
              <select
                value={bookingFormId}
                onChange={e => setBookingFormId(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-md px-3 py-2 text-sm text-white"
              >
                <option value="" className="bg-[hsl(215,35%,12%)]">No form</option>
                {availableForms.map(f => (
                  <option key={f.id} value={f.id} className="bg-[hsl(215,35%,12%)]">{f.form_name}</option>
                ))}
              </select>
              <p className="text-[11px] text-white/45">Prospects will fill this form before selecting a time slot.</p>
            </div>
            <label className="flex items-center justify-between gap-2 p-3 rounded-md bg-white/[0.03] border border-white/10 cursor-pointer">
              <div>
                <div className="text-sm text-white">Booking link active</div>
                <div className="text-xs text-white/50">Pause to stop accepting new bookings.</div>
              </div>
              <input type="checkbox" checked={bookingActive}
                onChange={e => setBookingActive(e.target.checked)}
                className="h-5 w-9 accent-[hsl(211,96%,56%)] cursor-pointer" />
            </label>
            <div className="space-y-1.5">
              <Label className="text-xs text-white/60">Your booking link</Label>
              <div className="flex items-center gap-2">
                <Input readOnly value={bookingUrl} className="bg-white/5 border-white/10 text-white font-mono text-xs" />
                <Button type="button" onClick={copyLink} className="bg-[hsl(211,96%,56%)] hover:bg-[hsl(211,96%,48%)] shrink-0">
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </section>

          {/* Meeting 2 & 3 note */}
          <section className="space-y-2">
            <div className="text-xs uppercase tracking-wider text-white/50 font-semibold">Meeting 2 &amp; 3</div>
            <div className="rounded-md border border-white/10 bg-white/[0.03] p-3 text-xs text-white/60">
              The Final Closing Meeting (Meeting 2) is scheduled internally from <span className="text-white/80 font-medium">Onboarding Prep</span> on each hot lead. The Pay &amp; Sign step (Meeting 3) is auto-generated after Onboarding Prep submits and sent directly to the client. Neither is a public self-serve booking link.
            </div>
          </section>





          {/* Round-Robin Pool */}
          <section className="space-y-2">
            <div className="text-xs uppercase tracking-wider text-white/50 font-semibold">Team rotation</div>
            <label className="flex items-center justify-between gap-2 p-3 rounded-md bg-white/[0.03] border border-white/10 cursor-pointer">
              <div>
                <div className="text-sm text-white">Round-Robin Pool</div>
                <div className="text-xs text-white/50">Share inbound bookings evenly with other pool members. The salesman assigned longest ago gets the next booking.</div>
              </div>
              <input type="checkbox" checked={roundRobin}
                onChange={e => setRoundRobin(e.target.checked)}
                className="h-5 w-9 accent-[hsl(211,96%,56%)] cursor-pointer" />
            </label>
          </section>

        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="text-white/70">Cancel</Button>
          <Button onClick={save} disabled={saving || !name.trim()}
            className="bg-[hsl(211,96%,56%)] hover:bg-[hsl(211,96%,48%)]">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


/**
 * Dec 30 2026 (Niko): block off time — a "Blocked" event on the calendar (no lead, no messages). Booking pages and the
 * booking functions already skip any time taken by an event on the calendar, so nobody can book over it. Delete the
 * block from the calendar to open the time again.
 */
function BlockTimeDialog({ open, onOpenChange, calendar, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; calendar: BdrCalendar | null; onCreated: () => void }) {
  const today = new Date().toLocaleDateString("en-CA");
  const [day, setDay] = useState(today);
  const [from, setFrom] = useState("12:00");
  const [to, setTo] = useState("13:00");
  const [allDay, setAllDay] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!calendar) return;
    const start = new Date(`${day}T${allDay ? "00:00" : from}:00`);
    const end = new Date(`${day}T${allDay ? "23:59" : to}:00`);
    if (!(end > start)) { toast({ title: "The end time must be after the start", variant: "destructive" }); return; }
    setBusy(true);
    const { error } = await (supabase as any).from("bdr_calendar_events").insert({
      user_id: calendar.user_id, client_id: (calendar as any).client_id, calendar_id: calendar.id,
      title: `Blocked${note.trim() ? ` · ${note.trim()}` : ""}`, notes: note.trim() || null, description: note.trim() || null,
      metadata: { block: true }, source: "manual", starts_at: start.toISOString(), ends_at: end.toISOString(),
    });
    setBusy(false);
    if (error) { toast({ title: "Couldn't block that time", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Time blocked", description: "Nobody can book it. Delete the block on the calendar to open it again." });
    setNote(""); onCreated();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Block time</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <label className="block text-xs text-white/60">Day<Input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="mt-1" /></label>
          <label className="flex items-center gap-2 text-xs text-white/70"><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> The whole day</label>
          {!allDay && <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs text-white/60">From<Input type="time" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1" /></label>
            <label className="block text-xs text-white/60">To<Input type="time" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1" /></label>
          </div>}
          <label className="block text-xs text-white/60">Note (only you see it)<Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Lunch, travel" className="mt-1" /></label>
          <Button onClick={save} disabled={busy || !calendar} className="w-full">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Block this time"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Dec 31 2026 (Niko): "show my own calendar on the calendar module" — until a calendar is linked, the way to link it
 *  sits at the top of My Calendar instead of inside settings. */
function OwnCalendarPrompt({ onSaved }: { onSaved: () => void }) {
  const [state, setState] = useState<"loading" | "none" | "linked">("loading");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    Promise.all([(supabase as any).rpc("my_calendar_link"), (supabase as any).rpc("my_calendar_connections")]).then(([a, b]: any[]) => {
      const row = Array.isArray(a?.data) ? a.data[0] : a?.data;
      setState(row?.busy_url || (b?.data || []).some((c: any) => c.status === "active") ? "linked" : "none");
    }, () => setState("none"));
  }, []);
  if (state !== "none") return null;
  return (
    <div className="rounded-2xl border border-[hsla(197,100%,60%,.35)] bg-[hsla(197,100%,50%,.08)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-white">Show your own calendar here</p>
          <p className="text-xs text-white/60">Link your Google, Outlook or Apple calendar. Your events show on this calendar as busy, and those times can't be booked.</p>
        </div>
        <button type="button" onClick={() => setOpen(!open)} className="rounded-md bg-[hsl(197,100%,55%)] px-3 py-1.5 text-xs font-semibold text-[hsl(222,44%,8%)]">{open ? "Close" : "Link my calendar"}</button>
      </div>
      {open && <div className="mt-3" onBlur={() => setTimeout(onSaved, 1500)}><CalendarLinksPanel /></div>}
    </div>
  );
}
