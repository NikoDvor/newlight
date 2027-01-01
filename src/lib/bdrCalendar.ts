import { resolveEmployeeClientId as sharedResolveEmployeeClientId } from "@/hooks/useEmployeeClientId";
import { ownerClientId } from "@/lib/newlightInternal";
import { supabase } from "@/integrations/supabase/client";

/** Daily dial expectation for BDRs/Salesmen — matches Role training module. */
export const DAILY_DIAL_GOAL = 250;

/** Start of the current calendar week (Sunday 00:00 local), matching CallTracking.tsx. */
export function startOfCurrentWeek(): Date {
  const now = new Date();
  const s = new Date(now);
  s.setDate(now.getDate() - now.getDay());
  s.setHours(0, 0, 0, 0);
  return s;
}

/** Start of the current calendar month (day 1, 00:00 local). */
export function startOfCurrentMonth(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

/** Start of today (00:00 local). */
export function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export interface BdrCalendar {
  id: string;
  user_id: string;
  name: string;
  availability: Record<string, { enabled: boolean; start: string; end: string }>;
  booking_slug: string | null;
  timezone: string;
  booking_title: string | null;
  booking_description: string | null;
  booking_active: boolean;
  // Note: closing_booking_* and payment_booking_* columns still exist on
  // bdr_calendars for historical data but are no longer read or written by
  // any current UI path. Discovery is the only supported public booking mode.
}

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32) || "bdr";
}

const NEWLIGHT_INTERNAL_CLIENT_ID = "00000000-0000-0000-0000-0000000000ff";

// Shared, cached resolver (primed from the profile loaded at sign-in).
const resolveEmployeeClientId = (userId: string) => sharedResolveEmployeeClientId(userId);

/** Ensure the current user has a personal BDR calendar. Returns it. */
export async function ensureBdrCalendar(opts?: { firstName?: string | null; fullName?: string | null }): Promise<BdrCalendar | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: existing } = await (supabase as any)
    .from("bdr_calendars")
    .select("*")
    .eq("user_id", user.id)
    .eq("calendar_type", "sales")
    .eq("is_template", false)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (existing) return existing as BdrCalendar;
  // Jan 1 2027: someone who only has a service calendar (Jordan, Head of Operations) opens that one on
  // "My calendar" instead of getting a new, empty pipeline calendar.
  const { data: other } = await (supabase as any)
    .from("bdr_calendars").select("*").eq("user_id", user.id).eq("is_template", false)
    .order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (other) return other as BdrCalendar;

  const display = opts?.firstName
    || opts?.fullName?.split(" ")[0]
    || (user.user_metadata as any)?.first_name
    || (user.user_metadata as any)?.full_name?.split(" ")[0]
    || user.email?.split("@")[0]
    || "My";
  const baseSlug = slugify(`${display}-${user.id.slice(0, 6)}`);
  const clientId = await resolveEmployeeClientId(user.id);

  const { data: created, error } = await (supabase as any)
    .from("bdr_calendars")
    .insert({
      user_id: user.id,
      client_id: ownerClientId(clientId),
      name: `${display}'s Pipeline Calendar`,
      booking_slug: baseSlug,
    })
    .select("*")
    .single();
  if (error) {
    const { data: again } = await (supabase as any)
      .from("bdr_calendars").select("*").eq("user_id", user.id).eq("calendar_type", "sales").eq("is_template", false)
      .order("created_at", { ascending: true }).limit(1).maybeSingle();
    return (again as BdrCalendar) || null;
  }
  return created as BdrCalendar;
}

/** Log a calendar event when a lead interaction happens in the dialer. */
export async function logDialerEvent(params: {
  leadId: string;
  businessName: string;
  ownerName: string | null;
  outcome?: string | null;
  stage?: string | null;
  notes?: string | null;
}) {
  const cal = await ensureBdrCalendar();
  if (!cal) return;
  const now = new Date();
  const end = new Date(now.getTime() + 15 * 60_000);
  const ownerPart = params.ownerName ? ` (${params.ownerName})` : "";
  const outcomePart = params.outcome ? ` — ${params.outcome}` : " — Called";
  await (supabase as any).from("bdr_calendar_events").insert({
    user_id: cal.user_id,
    client_id: (cal as any).client_id,
    calendar_id: cal.id,
    title: `${params.businessName}${ownerPart}${outcomePart}`,
    description: params.notes || null,
    starts_at: now.toISOString(),
    ends_at: end.toISOString(),
    lead_id: params.leadId,
    outcome: params.outcome || null,
    stage: params.stage || null,
    source: "dialer",
    notes: params.notes || null,
  });
}
