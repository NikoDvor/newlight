-- Calendar links (Dec 28 2026, Niko · Day 3): no Google/Microsoft app. Each person gets
--  1. a private calendar feed (subscribe in Google/Outlook/Apple) of their NewLight or firm meetings, and
--  2. a place to paste their own calendar's private iCal link, so its busy times block their booking pages.
-- calendar-busy-sync (hourly) reads the pasted links into calendar_busy. Idempotent.

CREATE TABLE IF NOT EXISTS public.calendar_links (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  feed_token_hash text UNIQUE,
  busy_url text,
  busy_synced_at timestamptz,
  busy_error text,
  busy_count int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.calendar_links ENABLE ROW LEVEL SECURITY; -- no policies: read only through the functions below

CREATE TABLE IF NOT EXISTS public.calendar_busy (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS calendar_busy_user_time ON public.calendar_busy (user_id, starts_at);
ALTER TABLE public.calendar_busy ENABLE ROW LEVEL SECURITY; -- no policies

CREATE OR REPLACE FUNCTION public.my_calendar_link() RETURNS TABLE(has_feed boolean, busy_url text, busy_synced_at timestamptz, busy_error text, busy_count int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT l.feed_token_hash IS NOT NULL, l.busy_url, l.busy_synced_at, l.busy_error, coalesce(l.busy_count, 0)
    FROM calendar_links l WHERE l.user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_calendar_link() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_calendar_link() TO authenticated;

-- New feed link (the old one stops working). Only the token's sha256 is kept.
CREATE OR REPLACE FUNCTION public.calendar_new_feed() RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE tok text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  tok := 'nlcal_' || encode(extensions.gen_random_bytes(24), 'hex');
  INSERT INTO calendar_links (user_id, feed_token_hash) VALUES (auth.uid(), encode(sha256(convert_to(tok, 'UTF8')), 'hex'))
  ON CONFLICT (user_id) DO UPDATE SET feed_token_hash = excluded.feed_token_hash, updated_at = now();
  RETURN tok;
END $$;
REVOKE ALL ON FUNCTION public.calendar_new_feed() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.calendar_new_feed() TO authenticated;

CREATE OR REPLACE FUNCTION public.calendar_set_busy_url(p_url text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE u text := nullif(trim(coalesce(p_url, '')), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF u IS NOT NULL THEN
    u := regexp_replace(u, '^webcal://', 'https://');
    IF u !~ '^https://[^/\s]+\.[a-z]{2,}/' OR length(u) > 2000 THEN RAISE EXCEPTION 'Paste the https link of your calendar (ends in .ics)'; END IF;
  END IF;
  INSERT INTO calendar_links (user_id, busy_url) VALUES (auth.uid(), u)
  ON CONFLICT (user_id) DO UPDATE SET busy_url = excluded.busy_url, busy_error = NULL, busy_synced_at = NULL, updated_at = now();
  IF u IS NULL THEN
    DELETE FROM calendar_busy WHERE user_id = auth.uid();
    UPDATE calendar_links SET busy_count = 0 WHERE user_id = auth.uid();
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.calendar_set_busy_url(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.calendar_set_busy_url(text) TO authenticated;

-- Service side (calendar-feed, calendar-busy-sync).
CREATE OR REPLACE FUNCTION public.calendar_feed_events(p_token_hash text)
RETURNS TABLE(id uuid, title text, starts_at timestamptz, ends_at timestamptz, join_url text, kind text, updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH me AS (SELECT user_id FROM calendar_links WHERE feed_token_hash = p_token_hash)
  SELECT e.id, e.title, e.starts_at, e.ends_at, e.zoom_join_url, coalesce(e.meeting_kind, 'meeting'), e.updated_at
    FROM bdr_calendar_events e, me WHERE e.user_id = me.user_id
     AND e.starts_at > now() - interval '14 days' AND e.starts_at < now() + interval '120 days'
     AND coalesce(e.attendance, '') NOT IN ('rescheduled', 'cancelled')
  UNION ALL
  SELECT e.id, e.title, e.starts_at, e.ends_at, e.zoom_join_url, coalesce(e.meeting_kind, 'meeting'), e.updated_at
    FROM firm_bdr_calendar_events e, me WHERE e.user_id = me.user_id
     AND e.starts_at > now() - interval '14 days' AND e.starts_at < now() + interval '120 days'
     AND coalesce(e.attendance, '') NOT IN ('rescheduled', 'cancelled')
$$;
REVOKE ALL ON FUNCTION public.calendar_feed_events(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_feed_events(text) TO service_role;

CREATE OR REPLACE FUNCTION public.calendar_busy_targets() RETURNS TABLE(user_id uuid, busy_url text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT user_id, busy_url FROM calendar_links WHERE busy_url IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.calendar_busy_targets() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_busy_targets() TO service_role;

-- Replace one person's busy blocks ([{s, e}] ISO times). p_error set = keep the old blocks, show the error.
CREATE OR REPLACE FUNCTION public.calendar_busy_replace(p_user uuid, p_blocks jsonb, p_error text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF p_error IS NOT NULL THEN
    UPDATE calendar_links SET busy_error = left(p_error, 300), busy_synced_at = now() WHERE user_id = p_user; RETURN;
  END IF;
  DELETE FROM calendar_busy WHERE user_id = p_user;
  INSERT INTO calendar_busy (user_id, starts_at, ends_at)
  SELECT p_user, (b->>'s')::timestamptz, (b->>'e')::timestamptz FROM jsonb_array_elements(coalesce(p_blocks, '[]')) b
   WHERE (b->>'e')::timestamptz > (b->>'s')::timestamptz LIMIT 3000;
  UPDATE calendar_links SET busy_error = NULL, busy_synced_at = now(), busy_count = (SELECT count(*) FROM calendar_busy WHERE user_id = p_user) WHERE user_id = p_user;
END $$;
REVOKE ALL ON FUNCTION public.calendar_busy_replace(uuid, jsonb, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_busy_replace(uuid, jsonb, text) TO service_role;

-- Booking pages: the owner's busy times count as taken (times only, never titles).
CREATE OR REPLACE FUNCTION public.get_public_firm_booked_slots(_calendar_id uuid, _from timestamp with time zone, _to timestamp with time zone)
 RETURNS TABLE(_starts_at timestamp with time zone, _ends_at timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select e.starts_at, e.ends_at from firm_bdr_calendar_events e join firm_bdr_calendars c on c.id = e.calendar_id
  where e.calendar_id = _calendar_id and coalesce(c.booking_active, true)
    and e.starts_at >= _from and e.starts_at <= _to and coalesce(e.attendance, '') not in ('rescheduled', 'cancelled')
  union all
  select b.starts_at, b.ends_at from calendar_busy b join firm_bdr_calendars c on c.user_id = b.user_id
  where c.id = _calendar_id and coalesce(c.booking_active, true) and b.ends_at >= _from and b.starts_at <= _to
$function$;

CREATE OR REPLACE FUNCTION public.get_public_bdr_booked_slots(_calendar_id uuid, _from timestamp with time zone, _to timestamp with time zone)
 RETURNS TABLE(_starts_at timestamp with time zone, _ends_at timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select e.starts_at as _starts_at, e.ends_at as _ends_at
  from public.bdr_calendar_events e
  join public.bdr_calendars c on c.id = e.calendar_id
  where e.calendar_id = _calendar_id and c.booking_active = true and c.is_template = false
    and e.starts_at >= _from and e.starts_at <= _to
    and coalesce(e.attendance, '') not in ('rescheduled','cancelled')
  union all
  select b.starts_at, b.ends_at from public.calendar_busy b join public.bdr_calendars c on c.user_id = b.user_id
  where c.id = _calendar_id and c.booking_active = true and c.is_template = false and b.ends_at >= _from and b.starts_at <= _to
$function$;

-- The server check in firm_public_book also refuses busy times.
CREATE OR REPLACE FUNCTION private.calendar_owner_busy(p_user uuid, p_start timestamptz, p_end timestamptz) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM calendar_busy b WHERE b.user_id = p_user AND b.starts_at < p_end AND b.ends_at > p_start)
$$;

CREATE OR REPLACE FUNCTION public.firm_public_book(_slug_or_id text, _starts_at timestamp with time zone, _name text, _email text, _phone text, _company text, _notes text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c record; ph text := right(regexp_replace(coalesce(_phone, ''), '\D', '', 'g'), 10); lead_id uuid; ev uuid; who text := trim(coalesce(_name, ''));
begin
  select * into c from public.get_public_firm_calendar(_slug_or_id);
  if c.id is null then raise exception 'This booking link is not active'; end if;
  if length(who) < 2 or length(who) > 120 then raise exception 'Enter your name'; end if;
  if coalesce(_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email'; end if;
  if length(ph) <> 10 then raise exception 'Enter a 10-digit phone number'; end if;
  if _starts_at < now() + make_interval(mins => coalesce(c.min_notice_minutes, 60)) or _starts_at > now() + interval '60 days' then raise exception 'That time is no longer available'; end if;
  -- Dec 23 2026 (Niko): days the calendar owner turned off (availability._days_off, calendar time zone).
  if coalesce(c.availability -> '_days_off', '[]'::jsonb) ? to_char(_starts_at at time zone c.timezone, 'YYYY-MM-DD') then raise exception 'That day is no longer available. Pick another day'; end if;
  if exists (select 1 from firm_bdr_calendar_events e where e.calendar_id = c.id and coalesce(e.attendance, '') not in ('rescheduled', 'cancelled')
             and e.starts_at < _starts_at + interval '60 minutes' and e.ends_at > _starts_at) then raise exception 'That time was just taken. Pick another'; end if;
  -- Dec 28 2026: the owner's own calendar (pasted iCal link) is busy then.
  if private.calendar_owner_busy((select m.user_id from firm_bdr_calendars m where m.id = c.id), _starts_at, _starts_at + interval '60 minutes') then raise exception 'That time was just taken. Pick another'; end if;
  -- Light abuse guard: one phone books at most 3 meetings a day with a firm.
  if (select count(*) from firm_bdr_calendar_events e join firm_nl_bdr_leads l on l.id = e.lead_id
      where e.client_id = c.client_id and l.phone_normalized = ph and e.created_at > now() - interval '1 day') >= 3 then raise exception 'Too many bookings. Call us instead'; end if;

  select l.id into lead_id from firm_nl_bdr_leads l where l.client_id = c.client_id and l.phone_normalized = ph and l.released_at is null limit 1;
  if lead_id is null then
    insert into firm_nl_bdr_leads (user_id, client_id, business_name, owner_name, phone, phone_normalized, email, lead_source, source_type, status, pipeline_stage, called, outreach_channel, notes)
    select m.user_id, c.client_id, coalesce(nullif(trim(_company), ''), who), who, _phone, ph, lower(trim(_email)), 'Booking link', 'booking', 'Booked', 'warm', false, 'booking', nullif(trim(_notes), '')
    from firm_bdr_calendars m where m.id = c.id
    returning id into lead_id;
  else
    update firm_nl_bdr_leads set pipeline_stage = case when pipeline_stage in ('cold', 'lost') then 'warm' else pipeline_stage end,
      email = coalesce(email, lower(trim(_email))), status = 'Booked', closed_out_at = null, closed_out_reason = null, updated_at = now() where id = lead_id; -- a booking revives a dead lead (clears its dead stamp)
  end if;
  update firm_nl_bdr_leads set meeting_booked = coalesce(meeting_booked, (_starts_at at time zone c.timezone)::date::text) where id = lead_id;

  insert into firm_bdr_calendar_events (user_id, calendar_id, title, starts_at, ends_at, lead_id, source, meeting_kind, attendance, client_id, notes, meeting_sequence, attempt_number, reschedule_count, is_extra)
  select m.user_id, c.id, 'Discovery · ' || coalesce(nullif(trim(_company), ''), who), _starts_at, _starts_at + interval '60 minutes', lead_id, 'booking_form', 'discovery', 'pending', c.client_id, nullif(trim(_notes), ''), 1, 1, 0, false
  from firm_bdr_calendars m where m.id = c.id
  returning id into ev;
  insert into firm_bdr_meeting_attendees (event_id, lead_id, name, email, phone, client_id) values (ev, lead_id, who, lower(trim(_email)), ph, c.client_id);
  return ev;
end $function$;

DO $$ BEGIN PERFORM cron.unschedule('calendar-busy-sync'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('calendar-busy-sync', '23 * * * *', $cron$
  SELECT net.http_post(
    url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/calendar-busy-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'CRON_SECRET' LIMIT 1)),
    body := '{"action":"run"}'::jsonb);
$cron$);
