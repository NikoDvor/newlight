-- Firm accounts (Dec 16 2026):
-- 1. Each firm team member with a login gets a staff profile tagged with the firm, so the admin pages reused in firm
--    accounts (salesman board, names, performance) show the firm's people. NewLight staff profiles are never touched.
-- 2. Removing someone from Positions & Access revokes their access to that firm (their firm roles are deleted).
-- 3. Firm versions of the stats/assignment functions NewLight's admin pages call, on the firm's own tables.

create or replace function public.firm_team_member_sync()
returns trigger language plpgsql security definer set search_path = public as $$
declare _uid uuid := new.user_id;
begin
  if _uid is null then
    select u.id into _uid from auth.users u where lower(u.email) = lower(new.email) limit 1;
    if _uid is not null then new.user_id := _uid; end if;
  end if;
  if _uid is null then return new; end if;

  if new.status = 'removed' then
    delete from public.user_roles r where r.user_id = _uid and r.client_id = new.client_id and r.role in ('client_owner', 'client_team', 'read_only');
    update public.employee_profiles set status = 'inactive', show_on_sales_board = false, updated_at = now() where user_id = _uid and client_id = new.client_id;
    return new;
  end if;

  insert into public.employee_profiles (user_id, full_name, email, job_title, employee_role, status, client_id, show_on_sales_board, commission_eligible)
  values (_uid, coalesce(nullif(new.full_name, ''), new.email), new.email, new.position,
          (case when new.position ~* 'owner' then 'client_owner' else 'client_team' end)::app_role, 'active', new.client_id,
          new.position ~* '(sales rep|writing agent|producer|booker|assistant)', false)
  on conflict (user_id) do update set
    full_name = excluded.full_name, email = excluded.email, job_title = excluded.job_title, status = 'active',
    show_on_sales_board = excluded.show_on_sales_board, updated_at = now()
  where public.employee_profiles.client_id = excluded.client_id;   -- never take over a NewLight staff profile
  return new;
end $$;
revoke all on function public.firm_team_member_sync() from public, anon, authenticated;
drop trigger if exists firm_team_member_sync on public.firm_team_members;
create trigger firm_team_member_sync before insert or update of user_id, status, position, full_name, email on public.firm_team_members
  for each row execute function public.firm_team_member_sync();
-- Existing rows: link and sync now.
update public.firm_team_members set updated_at = now(), status = status;

-- ── Who may see firm-wide numbers: NewLight admins or the firm's managers ──
create or replace function private.firm_manager(_user_id uuid, _client_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select private.is_admin_or_operator(_user_id) or private.firm_can_manage_team(_user_id, _client_id)
    or coalesce(private.firm_position(_user_id, _client_id) ~* '(compliance|cco|supervising)', false)
$$;
revoke all on function private.firm_manager(uuid, uuid) from public, anon;
grant execute on function private.firm_manager(uuid, uuid) to authenticated;

create or replace function public.firm_rep_scorecard(p_user uuid, p_days int, p_client_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since timestamptz;
begin
  if p_user is distinct from auth.uid() and not private.firm_manager(auth.uid(), p_client_id) then raise exception 'Not allowed'; end if;
  since := case when p_days <= 1 then date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles' else now() - make_interval(days => p_days) end;
  return jsonb_build_object(
    'dials', (select count(*) from firm_nl_bdr_dial_log d where d.client_id = p_client_id and d.bdr_user_id = p_user and d.dialed_at >= since),
    'booked', (select count(*) from firm_bdr_calendar_events e where e.client_id = p_client_id and e.user_id = p_user and coalesce(e.is_extra, false) = false and e.lead_id is not null and public.nl_is_form1(e.source, e.reschedule_count, e.attendance) and e.created_at >= since),
    'held', (select count(*) from firm_bdr_calendar_events e where e.client_id = p_client_id and e.user_id = p_user and e.attendance = 'attended' and e.starts_at >= since),
    'no_shows', (select count(*) from firm_bdr_calendar_events e where e.client_id = p_client_id and e.user_id = p_user and e.attendance = 'no_show' and e.starts_at >= since),
    'closed', (select count(*) from firm_crm_deals c where c.client_id = p_client_id and c.assigned_user = p_user and c.pipeline_stage = 'closed_won' and coalesce(c.close_date::timestamptz, c.paid_signed_at, c.updated_at) >= since));
end $$;

create or replace function public.firm_rep_scorecard_all(p_days int, p_client_id uuid)
returns table(user_id uuid, dials bigint, booked bigint, held bigint, no_shows bigint, closed bigint, last_note timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not private.firm_manager(auth.uid(), p_client_id) then raise exception 'Managers only'; end if;
  return query
  select m.user_id,
    (public.firm_rep_scorecard(m.user_id, p_days, p_client_id)->>'dials')::bigint,
    (public.firm_rep_scorecard(m.user_id, p_days, p_client_id)->>'booked')::bigint,
    (public.firm_rep_scorecard(m.user_id, p_days, p_client_id)->>'held')::bigint,
    (public.firm_rep_scorecard(m.user_id, p_days, p_client_id)->>'no_shows')::bigint,
    (public.firm_rep_scorecard(m.user_id, p_days, p_client_id)->>'closed')::bigint,
    null::timestamptz
  from firm_team_members m
  where m.client_id = p_client_id and m.user_id is not null and m.status <> 'removed'
    and m.position ~* '(sales rep|writing agent|producer|booker|assistant)';
end $$;

create or replace function public.firm_pool_stats(p_client_id uuid)
returns table(state text, available int, claimed int, resting int, converted int, removed int, total int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not private.firm_manager(auth.uid(), p_client_id) then raise exception 'Managers only'; end if;
  return query
  select coalesce(upper(p.state), '—'),
    count(*) filter (where p.assigned_to is null and p.status = 'new')::int,
    count(*) filter (where p.assigned_to is not null and p.status in ('new', 'working', 'callback'))::int,
    count(*) filter (where p.status = 'callback')::int,
    count(*) filter (where p.status = 'booked')::int,
    count(*) filter (where p.status in ('dnc', 'dead', 'not_interested'))::int,
    count(*)::int
  from firm_lead_pool p where p.client_id = p_client_id group by 1 order by 1;
end $$;

create or replace function public.firm_reassign_leads(_lead_ids uuid[], _new_user uuid, p_client_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not (private.is_admin_or_operator(auth.uid()) or private.firm_can_manage_team(auth.uid(), p_client_id)) then raise exception 'not authorized' using errcode = '42501'; end if;
  if _new_user is null then raise exception 'Pick a salesman'; end if;
  if not exists (select 1 from firm_team_members m where m.client_id = p_client_id and m.user_id = _new_user and m.status <> 'removed') then raise exception 'That person is not on this firm''s team'; end if;
  update firm_nl_bdr_leads set user_id = _new_user, updated_at = now()
  where client_id = p_client_id and id = any(_lead_ids) and user_id is distinct from _new_user and released_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.firm_meeting_effort(_since timestamptz, _rep uuid, p_client_id uuid)
returns table(rep_user_id uuid, rep_name text, meetings_held int, extra_meetings int, extra_by_type jsonb, won_clients int, meetings_per_won numeric, lost_leads int, meetings_per_lost numeric, avg_days_to_won numeric)
language plpgsql stable security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _mgr boolean;
begin
  if _uid is null then raise exception 'Not signed in'; end if;
  _mgr := private.firm_manager(_uid, p_client_id);
  return query
  with held as (select e.user_id, e.lead_id, e.starts_at from firm_bdr_calendar_events e where e.client_id = p_client_id and e.lead_id is not null and e.meeting_kind in ('discovery','closing','onboarding','check_in') and e.attendance = 'attended'),
  firstm as (select e.lead_id, min(e.starts_at) first_at from firm_bdr_calendar_events e where e.client_id = p_client_id and e.lead_id is not null and e.meeting_kind in ('discovery','closing','onboarding','check_in') and coalesce(e.attendance,'pending') not in ('rescheduled','cancelled') group by e.lead_id),
  per_lead as (select h.lead_id, count(*) n from held h group by h.lead_id),
  won as (select l.user_id, l.id lead_id, coalesce(d.paid_signed_at, d.close_date::timestamptz, d.updated_at) won_at from firm_nl_bdr_leads l join firm_crm_deals d on d.id = l.crm_deal_id where l.client_id = p_client_id and l.pipeline_stage = 'won' and (_since is null or coalesce(d.paid_signed_at, d.close_date::timestamptz, d.updated_at) >= _since)),
  lost as (select distinct o.rep_user_id user_id, o.lead_id from firm_bdr_meeting_outcomes o join firm_nl_bdr_leads l on l.id = o.lead_id where o.client_id = p_client_id and o.result = 'lost' and l.status = 'closed_lost' and (_since is null or o.logged_at >= _since)),
  extra as (select e.user_id, coalesce(e.extra_type,'other') t, count(*) n from firm_bdr_calendar_events e where e.client_id = p_client_id and e.is_extra and coalesce(e.attendance,'pending') not in ('rescheduled','cancelled') and (_since is null or e.starts_at >= _since) group by 1,2),
  reps as (select distinct x.user_id from (select h.user_id from held h union select w.user_id from won w union select lo.user_id from lost lo union select ex.user_id from extra ex) x),
  rows as (
    select r.user_id,
      coalesce((select m.full_name from firm_team_members m where m.client_id = p_client_id and m.user_id = r.user_id limit 1), 'Salesman') nm,
      (select count(*) from held h where h.user_id = r.user_id and (_since is null or h.starts_at >= _since))::int mh,
      coalesce((select sum(ex.n) from extra ex where ex.user_id = r.user_id), 0)::int em,
      coalesce((select jsonb_object_agg(ex.t, ex.n) from extra ex where ex.user_id = r.user_id), '{}'::jsonb) ebt,
      (select count(*) from won w where w.user_id = r.user_id)::int wc,
      (select round(avg(coalesce(pl.n,0)),1) from won w left join per_lead pl on pl.lead_id = w.lead_id where w.user_id = r.user_id) mpw,
      (select count(*) from lost lo where lo.user_id = r.user_id)::int lc,
      (select round(avg(coalesce(pl.n,0)),1) from lost lo left join per_lead pl on pl.lead_id = lo.lead_id where lo.user_id = r.user_id) mpl,
      (select round(avg(extract(epoch from (w.won_at - f.first_at))/86400)::numeric,1) from won w join firstm f on f.lead_id = w.lead_id where w.user_id = r.user_id) dtw
    from reps r)
  select x.user_id, x.nm, x.mh, x.em, x.ebt, x.wc, x.mpw, x.lc, x.mpl, x.dtw from rows x
  where (_mgr and (_rep is null or x.user_id = _rep)) or (not _mgr and x.user_id = _uid)
  union all
  select null::uuid, 'Team average', (select round(avg(mh))::int from rows), (select round(avg(em))::int from rows), '{}'::jsonb,
    (select round(avg(wc))::int from rows), null::numeric, (select round(avg(lc))::int from rows), null::numeric, null::numeric
  where exists (select 1 from rows);
end $$;

do $$
declare f text;
begin
  foreach f in array array['firm_rep_scorecard(uuid, int, uuid)', 'firm_rep_scorecard_all(int, uuid)', 'firm_pool_stats(uuid)', 'firm_reassign_leads(uuid[], uuid, uuid)', 'firm_meeting_effort(timestamptz, uuid, uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
