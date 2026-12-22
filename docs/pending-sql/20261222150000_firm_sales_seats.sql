-- Firm sales seats (Dec 22 2026, Niko). No data is removed or changed.
-- 1. firm_team_members.title: the person's own job title (shown everywhere); position stays the access level.
-- 2. firm_team_members.sells: owners, lead advisors and others can also work their own leads (dialer, leads,
--    calendar, sales board) without losing what they see. Salesperson positions keep seeing only their own rows.
-- 3. Firm owners (client_owner role) can always manage their firm's team.
-- 4. firm_mark_me_active: a team member's status turns Active when they first open the firm account.
-- 5. Firm versions of the dialer / My Leads functions, on the firm's own tables: do-not-call check and mark,
--    lead details, find by phone, already-claimed, no-shows to rebook, profile photo.

alter table public.firm_team_members add column if not exists title text;
alter table public.firm_team_members add column if not exists sells boolean not null default false;

create or replace function public.firm_team_member_sync()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare _uid uuid := new.user_id; _login boolean; _title text; _board boolean;
begin
  if _uid is null then
    select u.id into _uid from auth.users u where lower(u.email) = lower(new.email) limit 1;
    if _uid is not null then new.user_id := _uid; end if;
  end if;
  if _uid is null then return new; end if;
  _login := exists (select 1 from auth.users u where u.id = _uid);

  if new.status = 'removed' then
    delete from public.user_roles r where r.user_id = _uid and r.client_id = new.client_id and r.role in ('client_owner', 'client_team', 'read_only');
    update public.employee_profiles set status = 'inactive', show_on_sales_board = false, updated_at = now() where user_id = _uid and client_id = new.client_id;
    update public.firm_employee_profiles set status = 'inactive', show_on_sales_board = false, updated_at = now() where user_id = _uid and client_id = new.client_id;
    return new;
  end if;

  _title := coalesce(nullif(btrim(new.title), ''), new.position);
  _board := new.position ~* '(sales rep|writing agent|producer|booker|assistant)' or coalesce(new.sells, false);

  insert into public.firm_employee_profiles (user_id, full_name, email, job_title, employee_role, status, client_id, show_on_sales_board, commission_eligible)
  values (_uid, coalesce(nullif(new.full_name, ''), new.email), new.email, _title,
          (case when new.position ~* 'owner' then 'client_owner' else 'client_team' end)::app_role, 'active', new.client_id, _board, false)
  on conflict (client_id, user_id) do update set
    full_name = excluded.full_name, email = excluded.email, job_title = excluded.job_title, status = 'active',
    show_on_sales_board = excluded.show_on_sales_board, updated_at = now();

  if _login then
    insert into public.employee_profiles (user_id, full_name, email, job_title, employee_role, status, client_id, show_on_sales_board, commission_eligible)
    values (_uid, coalesce(nullif(new.full_name, ''), new.email), new.email, _title,
            (case when new.position ~* 'owner' then 'client_owner' else 'client_team' end)::app_role, 'active', new.client_id, _board, false)
    on conflict (user_id) do update set
      full_name = excluded.full_name, email = excluded.email, job_title = excluded.job_title, status = 'active',
      show_on_sales_board = excluded.show_on_sales_board, updated_at = now()
    where public.employee_profiles.client_id = excluded.client_id;
  end if;
  return new;
end $function$;

drop trigger if exists firm_team_member_sync on public.firm_team_members;
create trigger firm_team_member_sync before insert or update of user_id, status, position, full_name, email, title, sells
  on public.firm_team_members for each row execute function public.firm_team_member_sync();

-- Owners always manage their own firm's team (also when added before they had a team row).
create or replace function private.firm_can_manage_team(_user_id uuid, _client_id uuid)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select private.is_admin_or_operator(_user_id)
    or exists (select 1 from public.user_roles r where r.user_id = _user_id and r.client_id = _client_id and r.role = 'client_owner')
    or exists (
      select 1 from public.firm_team_members m
      where m.client_id = _client_id and m.user_id = _user_id and m.status <> 'removed'
        and m.position ~* '(owner|operations|lead / senior)'
    )
$function$;

-- Status turns Active the first time the person opens the firm account.
create or replace function public.firm_mark_me_active(p_client_id uuid)
 returns void language sql security definer set search_path to 'public'
as $function$
  update public.firm_team_members m set status = 'active', user_id = auth.uid(), updated_at = now()
  where m.client_id = p_client_id and m.status = 'invited' and auth.uid() is not null
    and (m.user_id = auth.uid() or lower(m.email) = lower((select u.email from auth.users u where u.id = auth.uid())))
$function$;

-- Can this user work in this firm at all (NewLight admin/operator, a firm login, or an old rep seat)?
create or replace function private.firm_member_ok(_uid uuid, _client uuid)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select _uid is not null and (private.is_admin_or_operator(_uid) or private.user_has_client_access(_uid, _client) or private.is_firm_rep(_uid, _client))
$function$;

-- Do-not-call: which of these numbers are on the firm's list.
create or replace function public.firm_dnc_flags(p_client_id uuid, _phones text[])
 returns setof text language sql stable security definer set search_path to 'public'
as $function$
  select d.phone_normalized from public.firm_dnc d
  where private.firm_member_ok(auth.uid(), p_client_id) and d.client_id = p_client_id
    and d.phone_normalized in (select right(regexp_replace(p, '\D', '', 'g'), 10) from unnest(_phones) p where length(regexp_replace(coalesce(p, ''), '\D', '', 'g')) >= 10)
$function$;

-- Do-not-call: add a number to the firm's list (any member of the firm, salespeople included).
create or replace function public.firm_mark_dnc(p_client_id uuid, _phone text, _contact_id uuid default null, _reason text default null)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare _n text := case when length(regexp_replace(coalesce(_phone, ''), '\D', '', 'g')) >= 10 then right(regexp_replace(_phone, '\D', '', 'g'), 10) end;
begin
  if not private.firm_member_ok(auth.uid(), p_client_id) then raise exception 'Not allowed'; end if;
  if _n is null then raise exception 'Not a full phone number'; end if;
  if not exists (select 1 from public.firm_dnc d where d.client_id = p_client_id and d.phone_normalized = _n) then
    insert into public.firm_dnc (client_id, phone_normalized, reason, added_by) values (p_client_id, _n, nullif(btrim(coalesce(_reason, '')), ''), auth.uid());
  end if;
  update public.firm_lead_pool set status = 'dnc', updated_at = now() where client_id = p_client_id and right(regexp_replace(coalesce(phone_normalized, phone, ''), '\D', '', 'g'), 10) = _n and status in ('new', 'working');
end $function$;

-- Dialer lead details: firm leads carry one contact on the lead itself, so this returns the do-not-call flag
-- for the lead's numbers (no separate contacts list, no pool call log).
create or replace function public.firm_dialer_lead_details(p_client_id uuid, _lead_ids uuid[])
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare _uid uuid := auth.uid(); _out jsonb;
begin
  if not private.firm_member_ok(_uid, p_client_id) then raise exception 'Not allowed'; end if;
  select coalesce(jsonb_object_agg(l.id::text, jsonb_build_object(
    'firm', null, 'contacts', '[]'::jsonb, 'calls', '[]'::jsonb,
    'front_desk_dnc', exists (select 1 from public.firm_dnc d where d.client_id = p_client_id and d.phone_normalized in (
      right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10), right(regexp_replace(coalesce(l.front_desk_phone, ''), '\D', '', 'g'), 10)))
  )), '{}'::jsonb) into _out
  from public.firm_nl_bdr_leads l
  where l.client_id = p_client_id and l.id = any(_lead_ids)
    and (l.user_id = _uid or not private.firm_is_salesperson(_uid, p_client_id));
  return _out;
end $function$;

-- Find one of my leads by part of its phone number.
create or replace function public.firm_dialer_find_by_phone(p_client_id uuid, _digits text)
 returns table(lead_id uuid, matched_name text, matched_phone text) language sql stable security definer set search_path to 'public'
as $function$
  with q as (select regexp_replace(coalesce(_digits, ''), '\D', '', 'g') d)
  select l.id, coalesce(l.owner_name, l.business_name), coalesce(l.phone, l.front_desk_phone)
  from public.firm_nl_bdr_leads l cross join q
  where private.firm_member_ok(auth.uid(), p_client_id) and l.client_id = p_client_id and l.user_id = auth.uid()
    and l.released_at is null and length(q.d) >= 4
    and (regexp_replace(coalesce(l.phone, ''), '\D', '', 'g') like '%' || q.d || '%'
      or regexp_replace(coalesce(l.front_desk_phone, ''), '\D', '', 'g') like '%' || q.d || '%')
  limit 20
$function$;

-- Is this phone / website already someone's lead in this firm?
create or replace function public.firm_check_lead_claimed(p_client_id uuid, _phone text, _website text)
 returns table(claimed boolean, claimed_by_self boolean, claimed_by_name text) language plpgsql stable security definer set search_path to 'public'
as $function$
declare
  p text := case when length(regexp_replace(coalesce(_phone, ''), '\D', '', 'g')) >= 10 then right(regexp_replace(_phone, '\D', '', 'g'), 10) end;
  w text := nullif(lower(regexp_replace(regexp_replace(coalesce(_website, ''), '^https?://(www\.)?', ''), '/.*$', '')), '');
  owner uuid; caller uuid := auth.uid(); owner_name text;
begin
  if not private.firm_member_ok(caller, p_client_id) then raise exception 'Not allowed'; end if;
  if p is null and w is null then return query select false, false, null::text; return; end if;
  select l.user_id into owner from public.firm_nl_bdr_leads l
  where l.client_id = p_client_id and l.released_at is null
    and ((p is not null and (l.phone_normalized = p or right(regexp_replace(coalesce(l.front_desk_phone, ''), '\D', '', 'g'), 10) = p))
      or (p is null and w is not null and lower(regexp_replace(regexp_replace(coalesce(l.website, ''), '^https?://(www\.)?', ''), '/.*$', '')) = w))
  order by l.created_at asc limit 1;
  if owner is null then return query select false, false, null::text; return; end if;
  if owner = caller then return query select true, true, 'You'::text; return; end if;
  select coalesce((select fp.full_name from public.firm_employee_profiles fp where fp.client_id = p_client_id and fp.user_id = owner limit 1), 'someone on your team') into owner_name;
  return query select true, false, owner_name;
end $function$;

-- My no-shows from the last 14 days with no later meeting.
create or replace function public.firm_noshows_to_rebook(p_client_id uuid, p_user uuid default null)
 returns table(event_id uuid, lead_id uuid, title text, starts_at timestamptz, link_sent boolean) language plpgsql stable security definer set search_path to 'public'
as $function$
declare _u uuid := coalesce(p_user, auth.uid());
begin
  if not private.firm_member_ok(auth.uid(), p_client_id) then raise exception 'Not allowed'; end if;
  if _u is distinct from auth.uid() and private.firm_is_salesperson(auth.uid(), p_client_id) then raise exception 'Not allowed'; end if;
  return query
  select e.id, e.lead_id, e.title, e.starts_at, (e.metadata ? 'rebook_link_sent_at')
  from public.firm_bdr_calendar_events e
  where e.client_id = p_client_id and e.user_id = _u and e.attendance = 'no_show' and e.starts_at >= now() - interval '14 days'
    and not exists (select 1 from public.firm_bdr_calendar_events n where n.client_id = p_client_id and n.lead_id is not distinct from e.lead_id and e.lead_id is not null and n.id <> e.id and n.starts_at > e.starts_at)
  order by e.starts_at desc;
end $function$;

-- Profile photo for a firm team member.
create or replace function public.firm_set_my_avatar(p_client_id uuid, _url text)
 returns void language sql security definer set search_path to 'public'
as $function$
  update public.firm_employee_profiles set avatar_url = nullif(btrim(_url), ''), updated_at = now() where client_id = p_client_id and user_id = auth.uid();
  update public.employee_profiles set avatar_url = nullif(btrim(_url), ''), updated_at = now() where user_id = auth.uid() and client_id = p_client_id;
$function$;

revoke all on function public.firm_mark_me_active(uuid) from public, anon;
revoke all on function public.firm_dnc_flags(uuid, text[]) from public, anon;
revoke all on function public.firm_mark_dnc(uuid, text, uuid, text) from public, anon;
revoke all on function public.firm_dialer_lead_details(uuid, uuid[]) from public, anon;
revoke all on function public.firm_dialer_find_by_phone(uuid, text) from public, anon;
revoke all on function public.firm_check_lead_claimed(uuid, text, text) from public, anon;
revoke all on function public.firm_noshows_to_rebook(uuid, uuid) from public, anon;
revoke all on function public.firm_set_my_avatar(uuid, text) from public, anon;
grant execute on function public.firm_mark_me_active(uuid), public.firm_dnc_flags(uuid, text[]), public.firm_mark_dnc(uuid, text, uuid, text),
  public.firm_dialer_lead_details(uuid, uuid[]), public.firm_dialer_find_by_phone(uuid, text), public.firm_check_lead_claimed(uuid, text, text),
  public.firm_noshows_to_rebook(uuid, uuid), public.firm_set_my_avatar(uuid, text) to authenticated;
revoke all on function private.firm_member_ok(uuid, uuid) from public, anon, authenticated;
