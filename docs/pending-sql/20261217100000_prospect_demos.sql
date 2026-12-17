-- Prospect demo accounts (Dec 17 2026).
-- Form 1 builds an Enterprise demo firm for each booked prospect (supabase/functions/prospect-demo): a clients row with
-- is_demo = true and onboarding_stage = 'prospect_demo', linked by nl_bdr_leads.provisioned_client_id.
-- The salesman who owns that lead may VIEW that demo account, read-only. Salesmen still see no other firm account
-- (Niko's Dec 10 rule), and nothing else changes for admins, firm users or other salesmen.

-- 1. Which demo accounts a salesman may view: their own, current leads' prospect demos.
create or replace function private.salesman_demo_ids(_uid uuid)
returns uuid[] language sql stable security definer set search_path = public as $$
  select case when not private.is_salesman(_uid) then '{}'::uuid[] else coalesce(array(
    select distinct c.id from public.clients c
    join public.nl_bdr_leads l on l.provisioned_client_id = c.id
    where l.user_id = _uid and l.released_at is null
      and c.is_demo and c.onboarding_stage = 'prospect_demo' and coalesce(c.status, '') <> 'archived'
  ), '{}'::uuid[]) end
$$;
revoke all on function private.salesman_demo_ids(uuid) from public, anon;
grant execute on function private.salesman_demo_ids(uuid) to authenticated;

-- 2. Firm reads: a salesman's firm access is exactly those demos (was always none).
create or replace function private.firm_access_ids()
returns uuid[] language sql stable security definer set search_path = public as $$
  select case when private.is_salesman(auth.uid()) then private.salesman_demo_ids(auth.uid()) else coalesce(array(
    select r.client_id from public.user_roles r where r.user_id = auth.uid() and r.client_id is not null
    union
    select public.get_employee_client_id(auth.uid()) where public.get_employee_client_id(auth.uid()) is not null
  ), '{}'::uuid[]) end
$$;

create or replace function private.firm_member(_user_id uuid, _client_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (not private.is_salesman(_user_id) and (private.is_admin_or_operator(_user_id) or private.user_has_client_access(_user_id, _client_id)))
      or _client_id = any(private.salesman_demo_ids(_user_id))
$$;

-- 3. The demo's own clients row, so the firm account can open.
drop policy if exists "Salesmen view their prospects' demos" on public.clients;
create policy "Salesmen view their prospects' demos" on public.clients for select to authenticated
  using (id = any((select private.salesman_demo_ids(auth.uid()))::uuid[]));

-- 4. View-only: on every firm table (client_id column, firm access rules), a salesman can't add, change or delete
--    rows of those demos. Restrictive policies, so they only ever take access away.
do $$
declare t text;
begin
  for t in
    select distinct p.tablename from pg_policies p
    join information_schema.columns c on c.table_schema = 'public' and c.table_name = p.tablename and c.column_name = 'client_id'
    where p.schemaname = 'public'
      and (coalesce(p.qual, '') ~ '(firm_access_ids|firm_member)' or coalesce(p.with_check, '') ~ '(firm_access_ids|firm_member)')
  loop
    execute format('drop policy if exists "salesman demo no insert" on public.%I', t);
    execute format('drop policy if exists "salesman demo no update" on public.%I', t);
    execute format('drop policy if exists "salesman demo no delete" on public.%I', t);
    execute format('create policy "salesman demo no insert" on public.%I as restrictive for insert to authenticated with check (not (client_id = any((select private.salesman_demo_ids(auth.uid()))::uuid[])))', t);
    execute format('create policy "salesman demo no update" on public.%I as restrictive for update to authenticated using (not (client_id = any((select private.salesman_demo_ids(auth.uid()))::uuid[]))) with check (not (client_id = any((select private.salesman_demo_ids(auth.uid()))::uuid[])))', t);
    execute format('create policy "salesman demo no delete" on public.%I as restrictive for delete to authenticated using (not (client_id = any((select private.salesman_demo_ids(auth.uid()))::uuid[])))', t);
  end loop;
end $$;

-- 5. Form 4 turns a paid prospect's demo into their real account: remove the fictional sample data in one step.
--    Admins/operators only; refuses anything that isn't a prospect demo.
create or replace function public.admin_clear_prospect_demo(p_client_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare hh int; docs int; subs int; paths text[];
begin
  if not private.is_admin_or_operator(auth.uid()) then raise exception 'Admins only' using errcode = '42501'; end if;
  if not exists (select 1 from clients where id = p_client_id and is_demo and onboarding_stage = 'prospect_demo') then
    raise exception 'Not a prospect demo account';
  end if;
  select coalesce(array_agg(storage_path), '{}') into paths from firm_vault_items
    where client_id = p_client_id and household_id in (select id from firm_households where client_id = p_client_id and external_source = 'demo');
  delete from firm_vault_items where client_id = p_client_id and storage_path = any(paths);
  get diagnostics docs = row_count;
  delete from firm_form_submissions where client_id = p_client_id and email = 'sample@example.com';
  get diagnostics subs = row_count;
  delete from firm_monitor_items where client_id = p_client_id and household_id in (select id from firm_households where client_id = p_client_id and external_source = 'demo');
  delete from firm_holdings where client_id = p_client_id and household_id in (select id from firm_households where client_id = p_client_id and external_source = 'demo');
  delete from firm_household_members where client_id = p_client_id and household_id in (select id from firm_households where client_id = p_client_id and external_source = 'demo');
  delete from firm_households where client_id = p_client_id and external_source = 'demo';
  get diagnostics hh = row_count;
  update clients set is_demo = false, onboarding_stage = 'activated' where id = p_client_id;
  insert into audit_logs (user_id, client_id, action, module, status, metadata)
  values (auth.uid(), p_client_id, 'prospect_demo_cleared', 'firm_workspaces', 'done', jsonb_build_object('households', hh, 'documents', docs, 'form_answers', subs));
  -- The sample files themselves are removed by the caller through the storage API (direct deletes are blocked).
  return jsonb_build_object('households', hh, 'documents', docs, 'form_answers', subs, 'paths', to_jsonb(paths));
end $$;
revoke all on function public.admin_clear_prospect_demo(uuid) from public, anon;
grant execute on function public.admin_clear_prospect_demo(uuid) to authenticated;
