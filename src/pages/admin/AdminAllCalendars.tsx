import { hoursSummary } from "@/components/admin/CalendarTemplates";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { NEWLIGHT_DEMO_CLIENT_IDS } from "@/lib/newlightInternal";
import { CalendarTemplates } from "@/components/admin/CalendarTemplates";
import {
  Loader2, Link2, Copy, Check, Search,
  Calendar as CalendarIcon, ChevronDown,
} from "lucide-react";

const OPS_CLIENT_ID = "00000000-0000-0000-0000-0000000000ff";

interface BookingLink {
  label: string;
  path: string;
}

interface UnifiedCalendar {
  key: string;
  id: string;
  source: "bdr" | "generic";
  ownerName: string;
  ownerEmail?: string;
  ownerDeleted?: boolean;
  /** Not someone on the team today (off the sales team, deactivated, test / demo / deleted workspace). */
  inactive?: boolean;
  inactiveWhy?: string;
  category: "salesmen" | "client_booking" | "other";
  searchSlugs: string;
  calendarName: string;
  typeLabel: string;
  typeClass: string;
  contextLabel?: string;
  total: number;
  upcoming: number;
  active: boolean;
  links: BookingLink[];
  note?: string;
  /** Booking hours, e.g. "Mon–Fri 09:00–17:00" (Dec 10 2026). */
  hours?: string;
}

interface BookingRow {
  id: string;
  start: string;
  name: string;
}


const TYPE_STYLES: Record<string, string> = {
  bdr: "bg-[hsl(211,96%,56%)]/15 border-[hsl(211,96%,60%)]/30 text-[hsl(211,96%,80%)]",
  staff: "bg-emerald-500/15 border-emerald-400/30 text-emerald-300",
  service_poc: "bg-violet-500/15 border-violet-400/30 text-violet-300",
  booking: "bg-amber-500/15 border-amber-400/30 text-amber-300",
  team: "bg-sky-500/15 border-sky-400/30 text-sky-300",
};

function typeLabelFor(t: string) {
  if (t === "service_poc") return "Service POC";
  return t
    .split(/[_\s]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function groupByDay(rows: BookingRow[]): [string, BookingRow[]][] {
  const map = new Map<string, BookingRow[]>();
  rows.forEach((r) => {
    const day = new Date(r.start).toLocaleDateString(undefined, {
      weekday: "short", month: "short", day: "numeric",
    });
    map.set(day, [...(map.get(day) || []), r]);
  });
  return [...map.entries()];
}



type ChipKey = "all" | "salesmen" | "client_booking" | "other";
const CHIPS: { key: ChipKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "salesmen", label: "Salesmen" },
  { key: "client_booking", label: "Client booking" },
  { key: "other", label: "Team/Other" },
];

interface Props {
  title?: string;
  subtitle?: string;
  /** Inside the Calendars page: no page header (the page has its own). */
  embedded?: boolean;
}

export default function AdminAllCalendars({
  title = "All Calendars",
  subtitle = "Every calendar in the system — salesman pipeline, staff, service POC, team and booking calendars — with all public booking forms.",
  embedded = false,
}: Props = {}) {
  const [chip, setChip] = useState<ChipKey>("all");
  const navigate = useNavigate();
  const location = useLocation();
  const calBase = location.pathname.startsWith("/admin") ? "/admin/staff-calendars" : "/staff-calendars";
  const [items, setItems] = useState<UnifiedCalendar[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [bookings, setBookings] = useState<Record<string, BookingRow[]>>({});
  const [bookingsLoading, setBookingsLoading] = useState<Record<string, boolean>>({});

  const loadBookings = async (c: UnifiedCalendar) => {
    if (bookings[c.key] || bookingsLoading[c.key]) return;
    setBookingsLoading((p) => ({ ...p, [c.key]: true }));
    const nowIso = new Date().toISOString();
    const endIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    let rows: BookingRow[] = [];
    try {
      if (c.source === "bdr") {
        const { data } = await (supabase as any)
          .from("bdr_calendar_events")
          .select("id, starts_at, title, lead_id")
          .eq("calendar_id", c.id)
          .or("source.is.null,source.neq.dialer")
          .gte("starts_at", nowIso)
          .lte("starts_at", endIso)
          .order("starts_at");
        const evts = (data || []) as any[];
        const leadIds = [...new Set(evts.map((e) => e.lead_id).filter(Boolean))];
        const leadMap: Record<string, string> = {};
        if (leadIds.length) {
          const { data: leads } = await (supabase as any)
            .from("nl_bdr_leads")
            .select("id, business_name")
            .in("id", leadIds);
          (leads || []).forEach((l: any) => { if (l.business_name) leadMap[l.id] = l.business_name; });
        }
        rows = evts.map((e) => ({
          id: e.id,
          start: e.starts_at,
          name: (e.lead_id && leadMap[e.lead_id]) || e.title || "Untitled booking",
        }));
      } else {
        const { data } = await (supabase as any)
          .from("calendar_events")
          .select("id, start_time, title, contact_name")
          .eq("calendar_id", c.id)
          .gte("start_time", nowIso)
          .lte("start_time", endIso)
          .order("start_time");
        rows = ((data || []) as any[]).map((e) => ({
          id: e.id,
          start: e.start_time,
          name: e.contact_name || e.title || "Untitled booking",
        }));
      }
    } catch {
      rows = [];
    }
    setBookings((p) => ({ ...p, [c.key]: rows }));
    setBookingsLoading((p) => ({ ...p, [c.key]: false }));
  };


  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [bdrRes, genRes, bdrEvtRes, evtRes, linkRes] = await Promise.all([
        (supabase as any)
          .from("bdr_calendars")
          .select("id, user_id, name, booking_slug, booking_active, calendar_type, is_template, availability, timezone")
          .eq("is_template", false)
          .order("name"),
        (supabase as any)
          .from("calendars")
          .select("id, calendar_name, calendar_type, owner_user_id, client_id, is_active")
          .order("calendar_name"),
        (supabase as any).from("bdr_calendar_events").select("calendar_id, starts_at"),
        (supabase as any).from("calendar_events").select("calendar_id, start_time"),
        (supabase as any).from("calendar_booking_links").select("calendar_id, slug, is_active"),
      ]);

      const bdrCals = (bdrRes.data || []) as any[];
      const genCals = (genRes.data || []) as any[];
      const now = Date.now();

      const countFrom = (rows: any[], field: string) => {
        const map: Record<string, { total: number; upcoming: number }> = {};
        (rows || []).forEach((e: any) => {
          const slot = map[e.calendar_id] || { total: 0, upcoming: 0 };
          slot.total += 1;
          if (e[field] && new Date(e[field]).getTime() > now) slot.upcoming += 1;
          map[e.calendar_id] = slot;
        });
        return map;
      };
      const bdrCounts = countFrom(bdrEvtRes.data || [], "starts_at");
      const genCounts = countFrom(evtRes.data || [], "start_time");

      // Owner names
      const bdrUserIds = [...new Set(bdrCals.map((c) => c.user_id).filter(Boolean))];
      const genUserIds = [...new Set(genCals.map((c) => c.owner_user_id).filter(Boolean))];
      const allUserIds = [...new Set([...bdrUserIds, ...genUserIds])];
      // Owner label priority: employee_profiles.full_name → workspace_users.full_name → workspace_users.email
      const nameMap: Record<string, string> = {};
      const emailMap: Record<string, string> = {};
      const knownUser = new Set<string>();
      const profileOf: Record<string, any> = {};
      if (allUserIds.length) {
        const [wuRes, epRes] = await Promise.all([
          supabase.from("workspace_users").select("user_id, full_name, email").in("user_id", allUserIds),
          (supabase as any).from("employee_profiles").select("user_id, full_name, email, status, show_on_sales_board").in("user_id", allUserIds),
        ]);
        (wuRes.data || []).forEach((u: any) => {
          if (!u.user_id) return;
          knownUser.add(u.user_id);
          if (!nameMap[u.user_id] && (u.full_name || u.email)) nameMap[u.user_id] = u.full_name || u.email;
          if (!emailMap[u.user_id] && u.email) emailMap[u.user_id] = u.email;
        });
        (epRes.data || []).forEach((u: any) => {
          if (!u.user_id) return;
          knownUser.add(u.user_id);
          profileOf[u.user_id] = u;
          if (u.full_name) nameMap[u.user_id] = u.full_name;
          if (u.email) emailMap[u.user_id] = u.email;
        });
      }

      // Client business names (all clients — used for context and as owner fallback)
      const clientIds = [...new Set(genCals.map((c) => c.client_id).filter(Boolean))];
      const clientMap: Record<string, string> = {};
      const clientStatus: Record<string, string | null> = {};
      if (clientIds.length) {
        const { data } = await (supabase as any).from("clients").select("id, business_name, status").in("id", clientIds as string[]);
        (data || []).forEach((c: any) => { clientMap[c.id] = c.business_name; clientStatus[c.id] = c.status; });
      }
      // Who is on the team today: an active staff profile; salesmen must be on the sales team (Team → Salesmen).
      const bdrInactive = (c: any): string | null => {
        if (!c.user_id || !knownUser.has(c.user_id)) return "No account";
        const p = profileOf[c.user_id];
        if (p && p.status && p.status !== "active") return "Not active";
        if ((c.calendar_type || "sales") === "sales" && p?.show_on_sales_board === false) return "Not on the sales team";
        return null;
      };
      const genInactive = (c: any): string | null => {
        if (c.client_id && NEWLIGHT_DEMO_CLIENT_IDS.includes(c.client_id)) return "Training demo";
        if (c.client_id && !(c.client_id in clientMap)) return "Workspace deleted";
        if (c.client_id && clientStatus[c.client_id] === "archived") return "Archived workspace";
        if (c.is_active === false) return "Turned off";
        return null;
      };

      const linksByCal: Record<string, string[]> = {};
      (linkRes.data || []).forEach((l: any) => {
        if (!l.slug) return;
        linksByCal[l.calendar_id] = [...(linksByCal[l.calendar_id] || []), l.slug];
      });

      const unified: UnifiedCalendar[] = [
        ...bdrCals.map((c) => {
          const ct = bdrCounts[c.id] || { total: 0, upcoming: 0 };
          const deleted = !!c.user_id && !knownUser.has(c.user_id);
          const why = bdrInactive(c);
          return {
            inactive: !!why, inactiveWhy: why || undefined,
            key: `bdr-${c.id}`,
            id: c.id,
            source: "bdr" as const,
            ownerName: deleted ? "No account" : nameMap[c.user_id] || "Unassigned",
            ownerEmail: emailMap[c.user_id],
            ownerDeleted: deleted,
            category: (c.calendar_type || "sales") === "sales" ? "salesmen" : "other",
            searchSlugs: c.booking_slug ? `${c.booking_slug} /sales/book/${c.booking_slug} /sales/meet/${c.booking_slug} /bdr/book/${c.booking_slug} /bdr/meet/${c.booking_slug}` : "",
            calendarName: c.name,
            typeLabel: c.calendar_type === "service" ? "Service Calendar" : c.calendar_type && c.calendar_type !== "sales" ? `${c.calendar_type[0].toUpperCase()}${c.calendar_type.slice(1)} Calendar` : "Sales Calendar",

            typeClass: TYPE_STYLES.bdr,
            total: ct.total,
            upcoming: ct.upcoming,
            active: !!c.booking_active,
            hours: `${hoursSummary(c.availability)}${c.timezone ? ` · ${String(c.timezone).split("/").pop()?.replace("_", " ")}` : ""}`,
            // Dec 30 2026 (Niko): inside a firm account the booking page is the firm's own /meet page (its branding and
            // booking questions); NewLight's /sales/book pages don't serve firm calendars ("link no longer active").
            links: c.booking_slug
              ? (getAccountScope()
                ? [{ label: "Booking page (picks a time, asks your booking questions)", path: `/meet/${c.booking_slug}` }]
                : [
                  { label: "Discovery Meeting (1) booking page", path: `/sales/book/${c.booking_slug}` },
                  { label: "Meeting Link (no form)", path: `/sales/meet/${c.booking_slug}` },
                ])
              : [],
            note: getAccountScope() ? undefined : c.calendar_type === "service" ? "Hosts Pay & Sign onboarding meetings" : "Also receives: Onboarding Prep closing meetings",
          } as UnifiedCalendar;
        }),
        ...genCals.map((c) => {
          const ct = genCounts[c.id] || { total: 0, upcoming: 0 };
          const type = c.calendar_type || "other";
          const why = genInactive(c);
          return {
            inactive: !!why, inactiveWhy: why || undefined,
            key: `cal-${c.id}`,
            id: c.id,
            source: "generic" as const,
            ownerName:
              (c.owner_user_id && nameMap[c.owner_user_id]) ||
              (c.client_id && clientMap[c.client_id]) ||
              "Unassigned",
            ownerEmail: c.owner_user_id ? emailMap[c.owner_user_id] : undefined,
            category: type === "booking" ? "client_booking" : "other",
            searchSlugs: (linksByCal[c.id] || []).map((s) => `${s} /book/${s}`).join(" "),

            calendarName: c.calendar_name,
            typeLabel: typeLabelFor(type),
            typeClass: TYPE_STYLES[type] || "bg-white/10 border-white/20 text-white/70",
            contextLabel: c.client_id && c.client_id !== OPS_CLIENT_ID ? clientMap[c.client_id] : undefined,
            total: ct.total,
            upcoming: ct.upcoming,
            active: c.is_active !== false,
            links: (linksByCal[c.id] || []).map((slug) => ({ label: "Booking Link", path: `/book/${slug}` })),
          } as UnifiedCalendar;
        }),
      ];

      unified.sort((a, b) => {
        if (!!a.ownerDeleted !== !!b.ownerDeleted) return a.ownerDeleted ? 1 : -1;
        return a.ownerName.localeCompare(b.ownerName);
      });
      setItems(unified);
      setLoading(false);
    };
    load();
  }, [reloadKey]);

  const copyLink = (path: string) => {
    navigator.clipboard.writeText(`${window.location.origin}${path}`);
    setCopied(path);
    setTimeout(() => setCopied(null), 1500);
  };

  const inactiveN = items.filter((i) => i.inactive).length;
  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = showInactive ? items : items.filter((i) => !i.inactive);
    if (!q) return pool;
    return pool.filter(
      (i) =>
        i.ownerName.toLowerCase().includes(q) ||
        (i.ownerEmail || "").toLowerCase().includes(q) ||
        (i.calendarName || "").toLowerCase().includes(q) ||
        (i.contextLabel || "").toLowerCase().includes(q) ||
        i.searchSlugs.toLowerCase().includes(q),
    );
  }, [items, query, showInactive]);

  const chipCounts = useMemo(() => {
    const c: Record<ChipKey, number> = { all: searched.length, salesmen: 0, client_booking: 0, other: 0 };
    searched.forEach((i) => { c[i.category] += 1; });
    return c;
  }, [searched]);

  const filtered = useMemo(
    () => (chip === "all" ? searched : searched.filter((i) => i.category === chip)),
    [searched, chip],
  );

  if (loading)
    return (
      <div className="min-h-[60vh] grid place-items-center text-white/60">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );

  return (
    <div className={`${embedded ? "" : "p-4 sm:p-6 "}space-y-6 text-white max-w-full overflow-x-hidden`}>
      {!embedded && (
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="text-sm text-white/60">{subtitle}</p>
        </header>
      )}

      <CalendarTemplates onAssigned={() => setReloadKey((k) => k + 1)} />

      <div className="relative w-full sm:max-w-md">
        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, email or calendar…"
          className="w-full pl-9 pr-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[hsl(211,96%,60%)]/50"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {CHIPS.map((ch) => (
          <button
            key={ch.key}
            onClick={() => setChip(ch.key)}
            className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
              chip === ch.key
                ? "bg-[hsl(211,96%,56%)]/20 border-[hsl(211,96%,60%)]/50 text-[hsl(211,96%,80%)]"
                : "bg-white/[0.04] border-white/10 text-white/60 hover:text-white"
            }`}
          >
            {ch.label} <span className="opacity-60">({chipCounts[ch.key]})</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs text-white/40">
        <span>{filtered.length} calendar{filtered.length === 1 ? "" : "s"}{showInactive ? "" : " · people on the team now"}</span>
        {inactiveN > 0 && (
          <button onClick={() => setShowInactive((v) => !v)} className="text-[hsl(211,96%,70%)] hover:underline">
            {showInactive ? "Hide inactive calendars" : `Show ${inactiveN} inactive (past staff, test and demo)`}
          </button>
        )}
      </div>

      <div className="space-y-3">
        {filtered.length === 0 && (
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-10 text-center text-white/40 text-sm">
            No calendars match your filter.
          </div>
        )}

        {filtered.map((c) => {
          const open = !!expanded[c.key];
          return (
            <div key={c.key} className="rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden">
              <div className="p-4 flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1 basis-full sm:basis-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-lg font-semibold break-words min-w-0">{c.ownerName}</span>
                    {c.inactive && !c.ownerDeleted && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full border bg-white/5 border-white/15 text-white/50">{c.inactiveWhy}</span>
                    )}
                    {c.ownerDeleted && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full border bg-amber-500/15 border-amber-400/30 text-amber-300">
                        Owner account deleted
                      </span>
                    )}
                    <span className={`text-[11px] px-2 py-0.5 rounded-full border ${c.typeClass}`}>{c.typeLabel}</span>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full ${c.active ? "bg-emerald-500/15 text-emerald-300" : "bg-white/5 text-white/40"}`}>
                      {c.active ? "Live" : "Paused"}
                    </span>
                  </div>
                  {c.ownerEmail && (
                    <div className="text-xs text-white/45 break-all">{c.ownerEmail}</div>
                  )}
                  <div className="text-xs text-white/50 mt-1 break-words">
                    {c.calendarName}
                    {c.contextLabel && <span className="text-white/35"> · {c.contextLabel}</span>}
                  </div>
                </div>

                {c.hours && (
                  <div className="flex items-center gap-2 text-xs flex-wrap">
                    <span className="text-white/60">Hours: {c.hours}</span>
                    {c.source === "bdr" && !c.ownerDeleted && (
                      <button onClick={() => navigate(`${calBase}/${c.id}?settings=1`)} className="text-[hsl(211,96%,70%)] hover:underline">Edit hours</button>
                    )}
                  </div>
                )}
                <div className="flex items-center gap-3 text-xs flex-wrap">
                  <span className="text-white/70">
                    <CalendarIcon className="h-3 w-3 inline mr-1" />
                    {c.total} total
                  </span>
                  <span className="text-[hsl(211,96%,70%)]">{c.upcoming} upcoming</span>
                </div>

                {c.source === "bdr" && !c.ownerDeleted && (
                  <button
                    onClick={() => navigate(`${calBase}/${c.id}`)}
                    className="inline-flex items-center justify-center gap-1.5 text-xs font-medium px-3 min-h-[40px] w-full sm:w-auto rounded-lg bg-[hsl(211,96%,56%)] text-white hover:bg-[hsl(211,96%,48%)] transition-colors shrink-0"
                  >
                    <CalendarIcon className="h-3.5 w-3.5" />
                    Open calendar
                  </button>
                )}
                <button
                  onClick={() => {
                    const next = !expanded[c.key];
                    setExpanded((p) => ({ ...p, [c.key]: next }));
                    if (next) loadBookings(c);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-white/[0.06] text-white/70 hover:bg-white/[0.1] hover:text-white transition-colors shrink-0"
                >
                  Forms & Links
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
                </button>
              </div>

              {open && (
                <div className="border-t border-white/[0.06] px-4 py-3 space-y-2 bg-white/[0.015]">
                  {c.links.length === 0 ? (
                    <p className="text-xs text-white/40">No public booking link configured yet.</p>
                  ) : (
                    c.links.map((l) => (
                      <div key={l.path} className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs text-white/50 sm:w-52 shrink-0">{l.label}</span>
                        <button
                          onClick={() => copyLink(l.path)}
                          className="inline-flex items-center gap-1.5 text-xs font-mono text-white/70 hover:text-white break-all text-left min-w-0"
                        >
                          <Link2 className="h-3 w-3" />
                          {l.path}
                          {copied === l.path ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3 opacity-60" />
                          )}
                        </button>
                      </div>
                    ))
                  )}
                  {c.note && <p className="text-[11px] text-white/40 pt-1">{c.note}</p>}

                  <div className="pt-3 mt-2 border-t border-white/[0.06]">
                    <div className="text-xs font-medium text-white/70 mb-2">
                      Upcoming Bookings
                      <span className="text-white/35 font-normal"> · next 30 days</span>
                    </div>
                    {bookingsLoading[c.key] ? (
                      <Loader2 className="h-4 w-4 animate-spin text-white/40" />
                    ) : !bookings[c.key] || bookings[c.key].length === 0 ? (
                      <p className="text-xs text-white/40">No upcoming bookings in the next 30 days.</p>
                    ) : (
                      <div className="space-y-2">
                        {groupByDay(bookings[c.key]).map(([day, rows]) => (
                          <div key={day}>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] uppercase tracking-wide text-white/45">{day}</span>
                              {rows.length > 1 && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300">
                                  {rows.length} on this day
                                </span>
                              )}
                            </div>
                            <ul className="mt-1 space-y-0.5">
                              {rows.map((r) => (
                                <li key={r.id} className="text-xs text-white/70 flex gap-2">
                                  <span className="text-white/45 w-20 shrink-0">
                                    {new Date(r.start).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                                  </span>
                                  <span className="truncate">{r.name}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

            </div>
          );
        })}
      </div>
    </div>
  );
}
