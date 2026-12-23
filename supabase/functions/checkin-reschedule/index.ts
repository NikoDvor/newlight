// Client check-in self-reschedule (Dec 18 2026). The link in a check-in email / calendar invite is
// https://newlight-app.com/checkin/<token>; the token is metadata.reschedule_token on that meeting (random, not
// personal data). The page asks this function for the meeting's time and the host's open hours, then moves it.
// Moving only changes starts_at / ends_at: the nl_meeting_sync_enqueue trigger then moves the Zoom meeting and emails
// the client the new time with an updated calendar invite (meetingSync.ts checkinUpdate). The host gets an in-app note.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const TOKEN = /^[a-f0-9]{32}$/i;

/** Weekday and minutes-since-midnight of an instant in a time zone. */
function local(d: Date, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  return { dow: KEYS.indexOf(String(p.weekday).toLowerCase()), mins: Number(p.hour) * 60 + Number(p.minute) };
}
const hm = (s: string | undefined, dflt: string) => { const [h, m] = String(s || dflt).split(":").map(Number); return h * 60 + (m || 0); };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    const token = String(b?.token || "");
    if (!TOKEN.test(token)) return json({ error: "This link isn't valid." }, 404);
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: evt } = await sb.from("bdr_calendar_events")
      .select("id, calendar_id, user_id, client_id, title, starts_at, ends_at, attendance, meeting_kind, metadata")
      .eq("meeting_kind", "service").filter("metadata->>reschedule_token", "eq", token).maybeSingle();
    if (!evt || !evt.client_id) return json({ error: "This link isn't valid." }, 404);
    if (evt.attendance === "cancelled") return json({ error: "This check-in was cancelled." }, 410);
    if (new Date(evt.starts_at).getTime() < Date.now()) return json({ error: "This check-in has already happened." }, 410);
    const { data: cal } = await sb.from("bdr_calendars").select("id, availability, timezone, min_notice_minutes").eq("id", evt.calendar_id).maybeSingle();
    const tz = cal?.timezone || "America/Los_Angeles";
    const len = Math.max(15, Math.round(((evt.ends_at ? new Date(evt.ends_at).getTime() : new Date(evt.starts_at).getTime() + 30 * 60000) - new Date(evt.starts_at).getTime()) / 60000));
    const horizon = new Date(Date.now() + 30 * 86400_000).toISOString();
    const busy = async () => {
      const { data } = await sb.from("bdr_calendar_events").select("starts_at, ends_at")
        .eq("calendar_id", evt.calendar_id).neq("id", evt.id).not("attendance", "in", "(cancelled,rescheduled)")
        .gte("ends_at", new Date().toISOString()).lte("starts_at", horizon).limit(1000);
      return (data || []).map((r: any) => ({ start: r.starts_at, end: r.ends_at || r.starts_at }));
    };

    if (b.action === "load") {
      const { data: cl } = await sb.from("clients").select("business_name").eq("id", evt.client_id).maybeSingle();
      return json({ ok: true, firm: cl?.business_name || null, starts_at: evt.starts_at, minutes: len, timezone: tz,
        availability: cal?.availability || {}, min_notice_minutes: Math.max(120, Number(cal?.min_notice_minutes) || 0), busy: await busy() });
    }

    if (b.action === "move") {
      const start = new Date(String(b.starts_at || ""));
      if (isNaN(start.getTime())) return json({ error: "Pick a time." }, 400);
      const end = new Date(start.getTime() + len * 60000);
      if (start.getTime() < Date.now() + 2 * 3600_000) return json({ error: "Please pick a time at least 2 hours from now." }, 400);
      if (start.getTime() > Date.now() + 30 * 86400_000) return json({ error: "Please pick a time in the next 30 days." }, 400);
      const av = (cal?.availability || {}) as Record<string, { enabled?: boolean; start?: string; end?: string }>;
      const a = local(start, tz), z = local(new Date(end.getTime() - 60000), tz);
      const day = av[KEYS[a.dow]];
      // Dec 23 2026: the host's days off (availability._days_off) can't be booked.
      const off: string[] = Array.isArray((av as any)._days_off) ? (av as any)._days_off : [];
      if (off.includes(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(start)))
        return json({ error: "That day is off. Please pick another." }, 409);
      if (Object.keys(av).some((k) => !k.startsWith("_")) && (!day || day.enabled === false || a.dow !== z.dow || a.mins < hm(day.start, "09:00") || z.mins + 1 > hm(day.end, "17:00")))
        return json({ error: "That time is outside our hours. Please pick another." }, 409);
      if ((await busy()).some((x) => new Date(x.start) < end && new Date(x.end) > start)) return json({ error: "That time was just taken. Please pick another." }, 409);
      const meta = { ...(evt.metadata || {}), reschedule_by_client_at: new Date().toISOString(), moved_from: evt.starts_at };
      const { error } = await sb.from("bdr_calendar_events").update({ starts_at: start.toISOString(), ends_at: end.toISOString(), metadata: meta }).eq("id", evt.id).eq("starts_at", evt.starts_at);
      if (error) return json({ error: "Couldn't move it. Please try again." }, 500);
      // The host hears about it in the app (the client gets the new time by email from the sync).
      const { data: cl } = await sb.from("clients").select("business_name").eq("id", evt.client_id).maybeSingle();
      const when = start.toLocaleString("en-US", { timeZone: "America/Los_Angeles", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      if (evt.user_id) await sb.from("notifications").insert({ client_id: null, recipient_user_id: evt.user_id, type: "checkin_moved", title: `Check-in moved · ${cl?.business_name || "Client"}`, message: `The client moved their check-in to ${when} PT. Zoom and their calendar invite were updated.` });
      return json({ ok: true, starts_at: start.toISOString() });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("[checkin-reschedule]", (e as Error).message);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
