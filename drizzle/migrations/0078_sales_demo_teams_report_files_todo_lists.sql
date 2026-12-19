-- 1. Sample demo accounts for salesmen
alter table public.clients add column sales_demo boolean not null default false;

update public.clients set sales_demo = true where id in (
  'd0000000-0000-4000-8001-000000000002',
  'fba06b8e-ec7a-4cc7-92ae-c850b44542d4',
  'a6325883-3e64-42fe-b022-61d23c3bf6b7',
  'c8a8db1f-2617-4d72-a7a6-37816a1e4894'
);

create or replace function private.salesman_demo_ids(_uid uuid)
returns uuid[]
language sql
stable security definer
set search_path to 'public'
as $function$
  select case when not private.is_salesman(_uid) then '{}'::uuid[] else coalesce(array(
    select distinct c.id from public.clients c
    join public.nl_bdr_leads l on l.provisioned_client_id = c.id
    where l.user_id = _uid and l.released_at is null
      and c.is_demo and c.onboarding_stage = 'prospect_demo' and coalesce(c.status, '') <> 'archived'
    union
    select c.id from public.clients c
    where c.sales_demo and c.is_demo and coalesce(c.status, '') <> 'archived'
  ), '{}'::uuid[]) end
$function$;

-- 2. Sales teams
create table public.nl_sales_teams (
  id uuid primary key default gen_random_uuid(),
  client_id uuid null references public.clients(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.nl_sales_team_members (
  team_id uuid not null references public.nl_sales_teams(id) on delete cascade,
  user_id uuid not null,
  client_id uuid null references public.clients(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create index nl_sales_teams_client_id_idx on public.nl_sales_teams (client_id);
create index nl_sales_team_members_client_id_idx on public.nl_sales_team_members (client_id);
create index nl_sales_team_members_user_id_idx on public.nl_sales_team_members (user_id);

alter table public.nl_sales_teams enable row level security;
alter table public.nl_sales_team_members enable row level security;

revoke all on public.nl_sales_teams from anon;
revoke all on public.nl_sales_team_members from anon;
grant select, insert, update, delete on public.nl_sales_teams to authenticated;
grant select, insert, update, delete on public.nl_sales_team_members to authenticated;

create policy "admin all" on public.nl_sales_teams for all to authenticated
  using ((select private.is_admin_or_operator((select auth.uid()))))
  with check ((select private.is_admin_or_operator((select auth.uid()))));
create policy "firm members manage own" on public.nl_sales_teams for all to authenticated
  using (client_id is not null and private.user_has_client_access((select auth.uid()), client_id))
  with check (client_id is not null and private.user_has_client_access((select auth.uid()), client_id));

create policy "admin all" on public.nl_sales_team_members for all to authenticated
  using ((select private.is_admin_or_operator((select auth.uid()))))
  with check ((select private.is_admin_or_operator((select auth.uid()))));
create policy "firm members manage own" on public.nl_sales_team_members for all to authenticated
  using (client_id is not null and private.user_has_client_access((select auth.uid()), client_id))
  with check (client_id is not null and private.user_has_client_access((select auth.uid()), client_id));

-- 3. Report files (bucket itself is created outside the migration)
create policy "client-reports staff select" on storage.objects for select to authenticated
  using (bucket_id = 'client-reports' and (select private.is_admin_or_operator((select auth.uid()))));
create policy "client-reports staff insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'client-reports' and (select private.is_admin_or_operator((select auth.uid()))));
create policy "client-reports staff update" on storage.objects for update to authenticated
  using (bucket_id = 'client-reports' and (select private.is_admin_or_operator((select auth.uid()))))
  with check (bucket_id = 'client-reports' and (select private.is_admin_or_operator((select auth.uid()))));
create policy "client-reports staff delete" on storage.objects for delete to authenticated
  using (bucket_id = 'client-reports' and (select private.is_admin_or_operator((select auth.uid()))));

-- 4. To-do lists
alter table public.nl_todos add column list text not null default 'service' check (list in ('service','sales'));