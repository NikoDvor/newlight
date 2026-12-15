-- Firm accounts: the team by position (Dec 15 2026). Each person's position decides which modules they open
-- (src/lib/firmModules.ts). NewLight sets the team up; invites go through the existing invite-user function.
create table if not exists public.firm_team_members (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  full_name text,
  email text not null,
  phone text,
  position text not null,
  license text,
  states text,
  user_id uuid,
  status text not null default 'added' check (status in ('added', 'invited', 'active', 'removed')),
  invited_at timestamptz,
  invited_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists firm_team_members_email_key on public.firm_team_members (client_id, lower(email));
create index if not exists firm_team_members_client_idx on public.firm_team_members (client_id);

-- Who may change a firm's team: NewLight admins/operators, or that firm's owner / operations people.
create or replace function private.firm_can_manage_team(_user_id uuid, _client_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select private.is_admin_or_operator(_user_id) or exists (
    select 1 from public.firm_team_members m
    where m.client_id = _client_id and m.user_id = _user_id and m.status <> 'removed'
      and m.position ~* '(owner|operations|lead / senior)'
  )
$$;
revoke all on function private.firm_can_manage_team(uuid, uuid) from public, anon;
grant execute on function private.firm_can_manage_team(uuid, uuid) to authenticated;

alter table public.firm_team_members enable row level security;
drop policy if exists "firm team read" on public.firm_team_members;
create policy "firm team read" on public.firm_team_members for select to authenticated
  using (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)));
drop policy if exists "firm team own row" on public.firm_team_members;
create policy "firm team own row" on public.firm_team_members for select to authenticated
  using (user_id = auth.uid() or lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists "firm team manage" on public.firm_team_members;
create policy "firm team manage" on public.firm_team_members for all to authenticated
  using (private.firm_can_manage_team(auth.uid(), client_id))
  with check (private.firm_can_manage_team(auth.uid(), client_id));
revoke all on public.firm_team_members from anon;
grant select, insert, update, delete on public.firm_team_members to authenticated;
