-- 1) Calendar types + templates
ALTER TABLE public.bdr_calendars
  ADD COLUMN IF NOT EXISTS calendar_type text NOT NULL DEFAULT 'sales',
  ADD COLUMN IF NOT EXISTS is_template boolean NOT NULL DEFAULT false;
ALTER TABLE public.bdr_calendars ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.bdr_calendars DROP CONSTRAINT IF EXISTS bdr_calendars_owner_or_template;
ALTER TABLE public.bdr_calendars ADD CONSTRAINT bdr_calendars_owner_or_template CHECK (is_template OR user_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS bdr_calendars_user_type_idx ON public.bdr_calendars (user_id, calendar_type);

-- 2) Calendar lookups
CREATE OR REPLACE FUNCTION public.enforce_bdr_event_min_notice()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE min_min integer;
BEGIN
  IF NEW.source NOT IN ('booking_form','round_robin','closing_booking','payment_booking','public_booking') THEN
    RETURN NEW;
  END IF;
  SELECT min_notice_minutes INTO min_min FROM public.bdr_calendars WHERE id = NEW.calendar_id AND is_template = false;
  IF min_min IS NOT NULL AND NEW.starts_at < now() + make_interval(mins => min_min) THEN
    RAISE EXCEPTION 'Booking must be at least % minutes from now', min_min USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $function$
;

CREATE OR REPLACE FUNCTION public.get_public_bdr_booked_slots(_calendar_id uuid, _from timestamp with time zone, _to timestamp with time zone)
 RETURNS TABLE(_starts_at timestamp with time zone, _ends_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select e.starts_at as _starts_at, e.ends_at as _ends_at
  from public.bdr_calendar_events e
  join public.bdr_calendars c on c.id = e.calendar_id
  where e.calendar_id = _calendar_id
    and c.booking_active = true
    and c.is_template = false
    and e.starts_at >= _from
    and e.starts_at <= _to
    and coalesce(e.attendance, '') not in ('rescheduled','cancelled');
$function$
;

CREATE OR REPLACE FUNCTION public.get_public_bdr_calendar(_slug_or_id text)
 RETURNS TABLE(id uuid, client_id uuid, name text, booking_slug text, availability jsonb, timezone text, booking_title text, booking_description text, booking_active boolean, booking_form_id uuid, min_notice_minutes integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT c.id, c.client_id, c.name, c.booking_slug, c.availability, c.timezone,
    c.booking_title, c.booking_description, c.booking_active, c.booking_form_id,
    c.min_notice_minutes
  FROM public.bdr_calendars c
  WHERE c.booking_active = true
    AND c.is_template = false
    AND (c.booking_slug = _slug_or_id
      OR c.id = CASE WHEN _slug_or_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                     THEN _slug_or_id::uuid END)
  LIMIT 1;
$function$
;

CREATE OR REPLACE FUNCTION public.nl_log_external_first_meeting(_lead_id uuid, _business_name text, _customer_name text, _email text, _phone text, _starts_at timestamp with time zone, _duration_minutes integer DEFAULT 60, _modules text[] DEFAULT NULL::text[], _has_sales_team boolean DEFAULT NULL::boolean, _sales_team_size text DEFAULT NULL::text, _notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  _uid uuid := auth.uid();
  _lead public.nl_bdr_leads;
  _cal record;
  _name text := btrim(coalesce(_customer_name,''));
  _em text := lower(btrim(coalesce(_email,'')));
  _ph text := btrim(coalesce(_phone,''));
  _biz text;
  _evt uuid;
  _dur int := greatest(15, least(coalesce(_duration_minutes, 60), 480));
  _size text := case when _sales_team_size in ('1-2','3-5','6-10','10+') then _sales_team_size else null end;
  _mods text[] := (select array_agg(m) from (select m from unnest(coalesce(_modules,'{}'::text[])) m where m <> '' limit 20) x);
begin
  if _uid is null then raise exception 'Not signed in'; end if;
  if char_length(_name) < 2 or char_length(_name) > 120 then raise exception 'Client name is required'; end if;
  if _em !~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'A valid client email is required'; end if;
  if length(regexp_replace(_ph, '\D', '', 'g')) < 10 then raise exception 'A valid client phone is required'; end if;
  if _starts_at is null then raise exception 'Meeting date and time are required'; end if;

  select id, client_id into _cal from public.bdr_calendars where user_id = _uid and calendar_type = 'sales' and is_template = false order by created_at asc limit 1;
  if _cal.id is null then raise exception 'Open your Calendar once to set it up, then try again'; end if;

  -- New client typed in: reuse this salesman's own lead with the same email/phone.
  if _lead_id is null then
    select l.id into _lead_id from public.nl_bdr_leads l
     where l.user_id = _uid
       and (lower(l.email) = _em or l.phone_normalized = right(regexp_replace(_ph, '\D', '', 'g'), 10))
     order by l.created_at asc limit 1;
  end if;

  if _lead_id is not null then
    select * into _lead from public.nl_bdr_leads where id = _lead_id;
    if not found then raise exception 'Lead not found'; end if;
    if _lead.user_id <> _uid and not private.is_admin_or_operator(_uid) then raise exception 'Not your lead'; end if;
    if exists (select 1 from public.bdr_calendar_events e where e.lead_id = _lead.id
                and e.meeting_kind = 'discovery' and coalesce(e.attendance,'pending') in ('pending','attended')) then
      raise exception 'This lead already has a first meeting — use + Meeting or Reschedule instead';
    end if;
    begin
      update public.nl_bdr_leads set
        owner_name = _name, email = _em, phone = _ph,
        modules_of_interest = coalesce(_mods, modules_of_interest),
        has_sales_team = coalesce(_has_sales_team, has_sales_team),
        sales_team_size = coalesce(_size, sales_team_size),
        estimated_annual_value = coalesce(estimated_annual_value, 34997),
        pipeline_stage = case when pipeline_stage is null or pipeline_stage in ('cold','expired_no_close_prep') then 'warm' else pipeline_stage end,
        status = case when pipeline_stage is null or pipeline_stage in ('cold','expired_no_close_prep') then 'follow_up' else status end,
        outcome_history = coalesce(outcome_history,'[]'::jsonb) || jsonb_build_array(jsonb_build_object(
          'label','First meeting booked outside the app (logged by salesman)','timestamp', now())),
        updated_at = now()
      where id = _lead.id;
    exception when unique_violation then
      update public.nl_bdr_leads set
        owner_name = _name, email = _em,
        modules_of_interest = coalesce(_mods, modules_of_interest),
        has_sales_team = coalesce(_has_sales_team, has_sales_team),
        sales_team_size = coalesce(_size, sales_team_size),
        estimated_annual_value = coalesce(estimated_annual_value, 34997),
        pipeline_stage = case when pipeline_stage is null or pipeline_stage in ('cold','expired_no_close_prep') then 'warm' else pipeline_stage end,
        status = case when pipeline_stage is null or pipeline_stage in ('cold','expired_no_close_prep') then 'follow_up' else status end,
        notes = concat_ws(E'\n', notes, 'Phone given for first meeting: ' || _ph),
        outcome_history = coalesce(outcome_history,'[]'::jsonb) || jsonb_build_array(jsonb_build_object(
          'label','First meeting booked outside the app (logged by salesman)','timestamp', now())),
        updated_at = now()
      where id = _lead.id;
    end;
    select * into _lead from public.nl_bdr_leads where id = _lead.id;
  else
    _biz := btrim(coalesce(_business_name,''));
    if _biz = '' then _biz := _name; end if;
    begin
      insert into public.nl_bdr_leads (user_id, client_id, business_name, owner_name, email, phone, lead_source, list_name,
        status, pipeline_stage, modules_of_interest, has_sales_team, sales_team_size, estimated_annual_value, notes, outcome_history)
      values (_uid, _cal.client_id, left(_biz,200), _name, _em, _ph, 'external_booking', 'Booked elsewhere',
        'follow_up', 'warm', _mods, _has_sales_team, _size, 34997, nullif(btrim(coalesce(_notes,'')),''),
        jsonb_build_array(jsonb_build_object('label','First meeting booked outside the app (logged by salesman)','timestamp', now())))
      returning * into _lead;
    exception when unique_violation then
      insert into public.nl_bdr_leads (user_id, client_id, business_name, owner_name, email, phone, lead_source, list_name,
        status, pipeline_stage, modules_of_interest, has_sales_team, sales_team_size, estimated_annual_value, notes, outcome_history)
      values (_uid, _cal.client_id, left(_biz,200), _name, _em, null, 'external_booking', 'Booked elsewhere',
        'follow_up', 'warm', _mods, _has_sales_team, _size, 34997,
        concat_ws(E'\n', nullif(btrim(coalesce(_notes,'')),''), 'Phone given for first meeting: ' || _ph),
        jsonb_build_array(jsonb_build_object('label','First meeting booked outside the app (logged by salesman)','timestamp', now())))
      returning * into _lead;
    end;
  end if;

  insert into public.bdr_calendar_events (user_id, client_id, calendar_id, lead_id, title, description, notes,
    starts_at, ends_at, stage, source, meeting_kind, is_external, attendance, metadata)
  values (_lead.user_id, coalesce(_lead.client_id, _cal.client_id),
    coalesce((select id from public.bdr_calendars where user_id = _lead.user_id and calendar_type = 'sales' and is_template = false order by created_at asc limit 1), _cal.id),
    _lead.id,
    'Booking: ' || _name || case when _lead.business_name is not null and _lead.business_name <> _name then ' — ' || _lead.business_name else '' end,
    nullif(btrim(coalesce(_notes,'')),''), nullif(btrim(coalesce(_notes,'')),''),
    _starts_at, _starts_at + make_interval(mins => _dur), 'warm', 'external_booking', 'discovery', true, 'pending',
    jsonb_build_object('customer_name', _name, 'business_name', _lead.business_name, 'phone', _ph, 'email', _em,
      'meeting_kind', 'discovery', 'logged_external', true, 'logged_by', _uid))
  returning id into _evt;

  return jsonb_build_object('ok', true, 'lead_id', _lead.id, 'event_id', _evt);
end $function$
;

CREATE OR REPLACE FUNCTION public.nl_rep_onboarding(p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare h nl_contractor_hires; em text; st nl_rep_onboarding_status; items jsonb := '[]'::jsonb;
  defs text[][] := array[
   ['logged_in','Logged in at least once'],
   ['contractor','Contractor record added'],
   ['docs','Paperwork signed'],
   ['w9','W-9 received'],
   ['territory','Territory assigned'],
   ['calendar','Booking calendar set up'],
   ['training','Started training'],
   ['leads','Leads pulled'],
   ['first_dial','First call made'],
   ['walkthrough','Walkthrough done (Dialer, My Leads, Calculator)'],
   ['roleplay','Role-played the call script with you'],
   ['tools','Added to team chat and shared tools']];
  i int; k text; auto boolean; man boolean;
begin
  if not private.is_admin_or_operator(auth.uid()) then raise exception 'Admins only'; end if;
  select lower(email) into em from auth.users where id = p_user;
  select * into h from nl_contractor_hires where user_id = p_user or (user_id is null and lower(email) = em) order by created_at desc limit 1;
  for i in 1 .. array_length(defs, 1) loop
    k := defs[i][1];
    auto := case k
      when 'logged_in' then exists (select 1 from auth.users u where u.id = p_user and u.last_sign_in_at is not null)
      when 'contractor' then h.id is not null
      when 'docs' then coalesce(h.status in ('signed','active'), false)
      when 'w9' then h.w9_received_at is not null
      when 'territory' then exists (select 1 from nl_lead_territories t where t.rep_user_id = p_user and t.active)
      when 'calendar' then exists (select 1 from bdr_calendars c where c.user_id = p_user and c.calendar_type = 'sales' and c.is_template = false)
      when 'training' then exists (select 1 from nl_training_progress p where p.user_id = p_user)
      when 'leads' then exists (select 1 from nl_bdr_leads l where l.user_id = p_user)
      when 'first_dial' then exists (select 1 from nl_bdr_dial_log d where d.bdr_user_id = p_user)
      else false end;
    select exists (select 1 from nl_rep_onboarding_items o where o.user_id = p_user and o.item_key = k and o.done) into man;
    items := items || jsonb_build_object('key', k, 'label', defs[i][2], 'auto', auto, 'manual', man, 'done', auto or man,
                                         'can_tick', k in ('walkthrough','roleplay','tools') or not auto);
  end loop;
  select * into st from nl_rep_onboarding_status where user_id = p_user;
  return jsonb_build_object('items', items, 'completed_at', st.completed_at, 'completed_by', st.completed_by);
end $function$
;

-- 3) Templates (unassigned, not bookable)
INSERT INTO public.bdr_calendars (client_id, user_id, name, calendar_type, is_template, booking_active, round_robin_pool,
  booking_slug, closing_booking_active, payment_booking_active, availability, timezone, min_notice_minutes, booking_title, booking_description)
SELECT NULL, NULL, 'Sales Calendar', 'sales', true, false, false, NULL, false, false,
  s.availability, s.timezone, s.min_notice_minutes, s.booking_title, s.booking_description
FROM (
  SELECT c.availability, c.timezone, c.min_notice_minutes, c.booking_title, c.booking_description
  FROM public.bdr_calendars c
  JOIN public.employee_profiles e ON e.user_id = c.user_id
  WHERE lower(e.email) = 'nikodvortcsak@gmail.com' AND c.is_template = false
  ORDER BY c.created_at ASC LIMIT 1
) s
WHERE NOT EXISTS (SELECT 1 FROM public.bdr_calendars t WHERE t.is_template AND t.calendar_type = 'sales');

INSERT INTO public.bdr_calendars (client_id, user_id, name, calendar_type, is_template, booking_active, round_robin_pool,
  booking_slug, closing_booking_active, payment_booking_active, availability, timezone, min_notice_minutes)
SELECT NULL, NULL, 'Service Calendar', 'service', true, false, false, NULL, false, false,
  '{"mon": {"end": "17:00", "start": "09:00", "enabled": true}, "tue": {"end": "17:00", "start": "09:00", "enabled": true}, "wed": {"end": "17:00", "start": "09:00", "enabled": true}, "thu": {"end": "17:00", "start": "09:00", "enabled": true}, "fri": {"end": "17:00", "start": "09:00", "enabled": true}, "sat": {"end": "17:00", "start": "09:00", "enabled": false}, "sun": {"end": "17:00", "start": "09:00", "enabled": false}}'::jsonb,
  'America/Los_Angeles', 1440
WHERE NOT EXISTS (SELECT 1 FROM public.bdr_calendars t WHERE t.is_template AND t.calendar_type = 'service');

-- 4) Assign a template to a person (admin only)
CREATE OR REPLACE FUNCTION public.nl_assign_calendar_template(_template_id uuid, _user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
declare
  _t public.bdr_calendars;
  _full text;
  _first text;
  _slug text;
  _new uuid;
begin
  if not private.is_admin_or_operator(auth.uid()) then raise exception 'Admins only'; end if;
  if _user_id is null then raise exception 'A person is required'; end if;

  select * into _t from public.bdr_calendars where id = _template_id and is_template = true;
  if not found then raise exception 'Calendar template not found'; end if;

  if exists (select 1 from public.bdr_calendars c
              where c.user_id = _user_id and c.is_template = false and c.calendar_type = _t.calendar_type) then
    raise exception 'already has a % calendar', _t.calendar_type;
  end if;

  select nullif(btrim(e.full_name), '') into _full
    from public.employee_profiles e where e.user_id = _user_id order by e.created_at asc limit 1;

  if _t.calendar_type = 'sales' then
    _first := nullif(regexp_replace(lower(split_part(coalesce(_full, ''), ' ', 1)), '[^a-z0-9]', '', 'g'), '');
    _slug := coalesce(_first, 'rep') || '-' || left(_user_id::text, 6);
    while exists (select 1 from public.bdr_calendars c where c.booking_slug = _slug) loop
      _slug := coalesce(_first, 'rep') || '-' || left(_user_id::text, 6) || '-' || substr(md5(gen_random_uuid()::text), 1, 4);
    end loop;
  end if;

  insert into public.bdr_calendars (user_id, client_id, name, calendar_type, is_template, availability, timezone,
    min_notice_minutes, booking_title, booking_description, booking_active, round_robin_pool, booking_slug)
  values (_user_id, null, coalesce(_full || ' — ', '') || _t.name, _t.calendar_type, false, _t.availability, _t.timezone,
    _t.min_notice_minutes, _t.booking_title, _t.booking_description, true, false, _slug)
  returning id into _new;

  return _new;
end $$;

REVOKE EXECUTE ON FUNCTION public.nl_assign_calendar_template(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nl_assign_calendar_template(uuid, uuid) TO authenticated;