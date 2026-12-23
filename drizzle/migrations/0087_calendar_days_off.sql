-- Dec 23 2026 (Niko): a booking revives a dead lead (status Booked); firm public booking refuses the calendar owner's days off (availability._days_off). Idempotent.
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
