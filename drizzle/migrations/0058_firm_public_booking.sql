-- Firm accounts (Dec 16 2026):
-- 1. Public booking links for a firm salesperson's calendar (/meet/<slug>): read the calendar and its busy times,
--    and book a first meeting, which files a lead for that salesperson and the meeting on their calendar.
--    Everything stays on the firm's own tables. NewLight's /sales/book links are untouched.
-- 2. A firm salesperson may create the deal for their own lead (the deal row comes before the lead links to it).

-- ── 1. Public booking ──
create or replace function public.get_public_firm_calendar(_slug_or_id text)
returns table(id uuid, name text, timezone text, availability jsonb, min_notice_minutes int, booking_title text, booking_description text, firm_name text, client_id uuid)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, coalesce(c.timezone, 'America/Los_Angeles'), c.availability, c.min_notice_minutes, c.booking_title, c.booking_description, k.business_name, c.client_id
  from firm_bdr_calendars c join clients k on k.id = c.client_id
  where coalesce(c.booking_active, true) and coalesce(c.is_template, false) = false
    and (lower(c.booking_slug) = lower(trim(_slug_or_id)) or c.id::text = trim(_slug_or_id))
  limit 1
$$;

create or replace function public.get_public_firm_booked_slots(_calendar_id uuid, _from timestamptz, _to timestamptz)
returns table(_starts_at timestamptz, _ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.starts_at, e.ends_at from firm_bdr_calendar_events e join firm_bdr_calendars c on c.id = e.calendar_id
  where e.calendar_id = _calendar_id and coalesce(c.booking_active, true)
    and e.starts_at >= _from and e.starts_at <= _to and coalesce(e.attendance, '') not in ('rescheduled', 'cancelled')
$$;

create or replace function public.firm_public_book(_slug_or_id text, _starts_at timestamptz, _name text, _email text, _phone text, _company text, _notes text)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare c record; ph text := right(regexp_replace(coalesce(_phone, ''), '\D', '', 'g'), 10); lead_id uuid; ev uuid; who text := trim(coalesce(_name, ''));
begin
  select * into c from public.get_public_firm_calendar(_slug_or_id);
  if c.id is null then raise exception 'This booking link is not active'; end if;
  if length(who) < 2 or length(who) > 120 then raise exception 'Enter your name'; end if;
  if coalesce(_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email'; end if;
  if length(ph) <> 10 then raise exception 'Enter a 10-digit phone number'; end if;
  if _starts_at < now() + make_interval(mins => coalesce(c.min_notice_minutes, 60)) or _starts_at > now() + interval '60 days' then raise exception 'That time is no longer available'; end if;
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
      email = coalesce(email, lower(trim(_email))), updated_at = now() where id = lead_id;
  end if;
  update firm_nl_bdr_leads set meeting_booked = coalesce(meeting_booked, (_starts_at at time zone c.timezone)::date::text) where id = lead_id;

  insert into firm_bdr_calendar_events (user_id, calendar_id, title, starts_at, ends_at, lead_id, source, meeting_kind, attendance, client_id, notes, meeting_sequence, attempt_number, reschedule_count, is_extra)
  select m.user_id, c.id, 'Discovery · ' || coalesce(nullif(trim(_company), ''), who), _starts_at, _starts_at + interval '60 minutes', lead_id, 'booking_form', 'discovery', 'pending', c.client_id, nullif(trim(_notes), ''), 1, 1, 0, false
  from firm_bdr_calendars m where m.id = c.id
  returning id into ev;
  insert into firm_bdr_meeting_attendees (event_id, lead_id, name, email, phone, client_id) values (ev, lead_id, who, lower(trim(_email)), ph, c.client_id);
  return ev;
end $$;

revoke all on function public.get_public_firm_calendar(text) from public;
revoke all on function public.get_public_firm_booked_slots(uuid, timestamptz, timestamptz) from public;
revoke all on function public.firm_public_book(text, timestamptz, text, text, text, text, text) from public;
grant execute on function public.get_public_firm_calendar(text) to anon, authenticated;
grant execute on function public.get_public_firm_booked_slots(uuid, timestamptz, timestamptz) to anon, authenticated;
grant execute on function public.firm_public_book(text, timestamptz, text, text, text, text, text) to anon, authenticated;

-- ── 2. A salesperson's own deal ──
drop policy if exists "salesperson own rows" on public.firm_crm_deals;
create policy "salesperson own rows" on public.firm_crm_deals as restrictive for all to authenticated
  using ((not (client_id = any ((select private.firm_salesperson_ids())::uuid[])))
         or assigned_user = (select auth.uid()) or closer_user_id = (select auth.uid())
         or exists (select 1 from firm_nl_bdr_leads l where l.crm_deal_id = firm_crm_deals.id and l.user_id = (select auth.uid())))
  with check ((not (client_id = any ((select private.firm_salesperson_ids())::uuid[])))
         or assigned_user = (select auth.uid()) or closer_user_id = (select auth.uid())
         or exists (select 1 from firm_nl_bdr_leads l where l.crm_deal_id = firm_crm_deals.id and l.user_id = (select auth.uid())));
