-- Firm accounts (Dec 16 2026): faster row security on the firm_ tables. The policies called per-row functions
-- (user_has_client_access, firm_is_salesperson) for every row, so counts over a firm with 50k+ calls timed out.
-- Same rules, but the "which firms can I see / where am I a salesperson" answers are worked out once per query.

create or replace function private.firm_all_access()
returns boolean language sql stable security definer set search_path = public as $$
  select not private.is_salesman(auth.uid()) and private.is_admin_or_operator(auth.uid())
$$;

create or replace function private.firm_access_ids()
returns uuid[] language sql stable security definer set search_path = public as $$
  select case when private.is_salesman(auth.uid()) then '{}'::uuid[] else coalesce(array(
    select r.client_id from public.user_roles r where r.user_id = auth.uid() and r.client_id is not null
    union
    select public.get_employee_client_id(auth.uid()) where public.get_employee_client_id(auth.uid()) is not null
  ), '{}'::uuid[]) end
$$;

create or replace function private.firm_salesperson_ids()
returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array(
    select c.id from public.clients c where c.firm_type is not null and private.firm_is_salesperson(auth.uid(), c.id)
  ), '{}'::uuid[])
$$;

revoke all on function private.firm_all_access() from public, anon;
revoke all on function private.firm_access_ids() from public, anon;
revoke all on function private.firm_salesperson_ids() from public, anon;
grant execute on function private.firm_all_access() to authenticated;
grant execute on function private.firm_access_ids() to authenticated;
grant execute on function private.firm_salesperson_ids() to authenticated;

do $$
declare p record; q text; w text; roles text;
  old_access constant text := '((NOT private.is_salesman(auth.uid())) AND (private.is_admin_or_operator(auth.uid()) OR private.user_has_client_access(auth.uid(), client_id)))';
  new_access constant text := '((SELECT private.firm_all_access()) OR (client_id = ANY ((SELECT private.firm_access_ids())::uuid[])))';
  old_sp constant text := '(NOT private.firm_is_salesperson(auth.uid(), client_id))';
  new_sp constant text := '(NOT (client_id = ANY ((SELECT private.firm_salesperson_ids())::uuid[])))';
begin
  for p in
    select * from pg_policies
    where schemaname = 'public' and tablename like 'firm\_%'
      and (coalesce(qual, '') like '%private.user_has_client_access(auth.uid(), client_id)%' or coalesce(qual, '') like '%private.firm_is_salesperson(auth.uid(), client_id)%'
        or coalesce(with_check, '') like '%private.user_has_client_access(auth.uid(), client_id)%' or coalesce(with_check, '') like '%private.firm_is_salesperson(auth.uid(), client_id)%')
  loop
    q := p.qual; w := p.with_check;
    if q is not null then q := replace(replace(replace(q, old_access, new_access), old_sp, new_sp), 'auth.uid()', '(SELECT auth.uid())'); end if;
    if w is not null then w := replace(replace(replace(w, old_access, new_access), old_sp, new_sp), 'auth.uid()', '(SELECT auth.uid())'); end if;
    select string_agg(quote_ident(r), ', ') into roles from unnest(p.roles) r;
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
    execute format('create policy %I on public.%I as %s for %s to %s%s%s',
      p.policyname, p.tablename, p.permissive, p.cmd, roles,
      case when q is not null then ' using (' || q || ')' else '' end,
      case when w is not null then ' with check (' || w || ')' else '' end);
  end loop;
end $$;

-- Indexes the firm boards filter on.
create index if not exists firm_nl_bdr_dial_log_client_time on public.firm_nl_bdr_dial_log (client_id, dialed_at desc);
create index if not exists firm_nl_bdr_dial_log_client_rep_time on public.firm_nl_bdr_dial_log (client_id, bdr_user_id, dialed_at desc);
create index if not exists firm_bdr_calendar_events_client_start on public.firm_bdr_calendar_events (client_id, starts_at);
create index if not exists firm_nl_bdr_leads_client_user on public.firm_nl_bdr_leads (client_id, user_id);
create index if not exists firm_crm_deals_client_stage on public.firm_crm_deals (client_id, pipeline_stage);
