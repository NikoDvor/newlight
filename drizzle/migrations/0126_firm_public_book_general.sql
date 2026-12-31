-- Dec 30 2026 (Niko): a plain meeting link for people who aren't leads (/meet/<slug>?kind=meeting).
-- Reserves the calendar owner's time with first name, last name, phone, email and notes; creates NO lead.
-- Same checks as firm_public_book: active link, notice, 60 days, days off, overlaps, owner's busy times, 3 a day per phone.
create or replace function public.firm_public_book_general(_slug_or_id text, _starts_at timestamptz, _first text, _last text, _email text, _phone text, _notes text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare c record; ph text := right(regexp_replace(coalesce(_phone, ''), '\D', '', 'g'), 10);
  who text := trim(trim(coalesce(_first, '')) || ' ' || trim(coalesce(_last, ''))); ev uuid;
begin
  select * into c from public.get_public_firm_calendar(_slug_or_id);
  if c.id is null then raise exception 'This booking link is not active'; end if;
  if length(trim(coalesce(_first, ''))) < 1 or length(trim(coalesce(_last, ''))) < 1 or length(who) > 120 then raise exception 'Enter your first and last name'; end if;
  if coalesce(_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email'; end if;
  if length(ph) <> 10 then raise exception 'Enter a 10-digit phone number'; end if;
  if length(coalesce(_notes, '')) > 4000 then raise exception 'Notes are too long'; end if;
  if _starts_at < now() + make_interval(mins => coalesce(c.min_notice_minutes, 60)) or _starts_at > now() + interval '60 days' then raise exception 'That time is no longer available'; end if;
  if coalesce(c.availability -> '_days_off', '[]'::jsonb) ? to_char(_starts_at at time zone c.timezone, 'YYYY-MM-DD') then raise exception 'That day is no longer available. Pick another day'; end if;
  if exists (select 1 from firm_bdr_calendar_events e where e.calendar_id = c.id and coalesce(e.attendance, '') not in ('rescheduled', 'cancelled')
             and e.starts_at < _starts_at + interval '60 minutes' and e.ends_at > _starts_at) then raise exception 'That time was just taken. Pick another'; end if;
  if private.calendar_owner_busy((select m.user_id from firm_bdr_calendars m where m.id = c.id), _starts_at, _starts_at + interval '60 minutes') then raise exception 'That time was just taken. Pick another'; end if;
  if (select count(*) from firm_bdr_meeting_attendees a join firm_bdr_calendar_events e on e.id = a.event_id
      where e.client_id = c.client_id and a.phone = ph and e.created_at > now() - interval '1 day') >= 3 then raise exception 'Too many bookings. Call us instead'; end if;
  insert into firm_bdr_calendar_events (user_id, calendar_id, title, starts_at, ends_at, lead_id, source, meeting_kind, attendance, client_id, notes, meeting_sequence, attempt_number, reschedule_count, is_extra, metadata)
  select m.user_id, c.id, 'Meeting · ' || who, _starts_at, _starts_at + interval '60 minutes', null, 'booking_form', 'check_in', 'pending', c.client_id,
    nullif(trim(concat_ws(E'\n', 'Phone: ' || _phone, 'Email: ' || lower(trim(_email)), nullif(trim(coalesce(_notes, '')), ''))), ''), 1, 1, 0, false,
    jsonb_build_object('via', 'general_link', 'first_name', trim(_first), 'last_name', trim(_last))
  from firm_bdr_calendars m where m.id = c.id
  returning id into ev;
  insert into firm_bdr_meeting_attendees (event_id, lead_id, name, email, phone, client_id) values (ev, null, who, lower(trim(_email)), ph, c.client_id);
  return ev;
end $$;
revoke all on function public.firm_public_book_general(text, timestamptz, text, text, text, text, text) from public;
grant execute on function public.firm_public_book_general(text, timestamptz, text, text, text, text, text) to anon, authenticated;
