-- Firm salesman portal (Dec 15 2026).
-- A firm's salesman gets a seat in public.firm_reps (added by the firm admin or NewLight by email). When that person
-- signs in with the same, confirmed email, my_firm_rep_seats() links the seat to their user id. Seat holders see ONLY
-- their own work in the firm: their leads (plus unclaimed new leads they can claim), their calls, their meetings, the
-- prospects they created, the firm's templates/playbook and their own lead rules. No client book, no other salesmen.
-- They get no user_roles row for the firm, so private.user_has_client_access stays false for them.

create table if not exists public.firm_reps (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  full_name text,
  role text not null default 'Sales rep',
  active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists firm_reps_client_email on public.firm_reps (client_id, lower(email));
create index if not exists firm_reps_user on public.firm_reps (user_id);
alter table public.firm_reps enable row level security;

drop policy if exists "firm access" on public.firm_reps;
create policy "firm access" on public.firm_reps for all to authenticated
  using (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))
  with check (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)));
drop policy if exists "rep reads own seat" on public.firm_reps;
create policy "rep reads own seat" on public.firm_reps for select to authenticated using (user_id = auth.uid());

create or replace function private.is_firm_rep(_uid uuid, _client uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.firm_reps where user_id = _uid and client_id = _client and active)
$$;

-- Links seats to the signed-in, email-confirmed user, then returns their active seats.
create or replace function public.my_firm_rep_seats()
returns table (client_id uuid, business_name text, firm_type text, service_package text, active_steps smallint[], full_name text, role text)
language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  if auth.uid() is null then return; end if;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if v_email is not null and v_email <> '' then
    update public.firm_reps r set user_id = auth.uid(), updated_at = now()
     where r.user_id is null and lower(r.email) = v_email;
    update public.firm_lead_rules l set rep_user_id = auth.uid()
     where lower(l.rep_email) = v_email
       and l.client_id in (select fr.client_id from public.firm_reps fr where fr.user_id = auth.uid() and fr.active)
       and (l.rep_user_id is null or not exists (select 1 from auth.users u2 where u2.id = l.rep_user_id));
  end if;
  return query
    select c.id, c.business_name, c.firm_type, c.service_package, c.active_steps, r.full_name, r.role
      from public.firm_reps r join public.clients c on c.id = r.client_id
     where r.user_id = auth.uid() and r.active
     order by c.business_name;
end $$;
revoke all on function public.my_firm_rep_seats() from public, anon;
grant execute on function public.my_firm_rep_seats() to authenticated;

-- Lead pool: own leads, plus unclaimed new leads (to claim). Writes must leave the lead assigned to the rep.
drop policy if exists "rep own leads read" on public.firm_lead_pool;
create policy "rep own leads read" on public.firm_lead_pool for select to authenticated
  using (private.is_firm_rep(auth.uid(), client_id) and (assigned_to = auth.uid() or (assigned_to is null and status = 'new')));
drop policy if exists "rep own leads update" on public.firm_lead_pool;
create policy "rep own leads update" on public.firm_lead_pool for update to authenticated
  using (private.is_firm_rep(auth.uid(), client_id) and (assigned_to = auth.uid() or (assigned_to is null and status = 'new')))
  with check (private.is_firm_rep(auth.uid(), client_id) and assigned_to = auth.uid());
drop policy if exists "rep own leads insert" on public.firm_lead_pool;
create policy "rep own leads insert" on public.firm_lead_pool for insert to authenticated
  with check (private.is_firm_rep(auth.uid(), client_id) and assigned_to = auth.uid());

-- Calls and meetings: the rep's own.
drop policy if exists "rep own calls" on public.firm_calls;
create policy "rep own calls" on public.firm_calls for select to authenticated
  using (private.is_firm_rep(auth.uid(), client_id) and rep_id = auth.uid());
drop policy if exists "rep log calls" on public.firm_calls;
create policy "rep log calls" on public.firm_calls for insert to authenticated
  with check (private.is_firm_rep(auth.uid(), client_id) and rep_id = auth.uid());
drop policy if exists "rep own meetings" on public.firm_meetings;
create policy "rep own meetings" on public.firm_meetings for select to authenticated
  using (private.is_firm_rep(auth.uid(), client_id) and rep_id = auth.uid());
drop policy if exists "rep add meetings" on public.firm_meetings;
create policy "rep add meetings" on public.firm_meetings for insert to authenticated
  with check (private.is_firm_rep(auth.uid(), client_id) and rep_id = auth.uid());
drop policy if exists "rep update meetings" on public.firm_meetings;
create policy "rep update meetings" on public.firm_meetings for update to authenticated
  using (private.is_firm_rep(auth.uid(), client_id) and rep_id = auth.uid())
  with check (private.is_firm_rep(auth.uid(), client_id) and rep_id = auth.uid());

-- Prospects the rep created (from a booked call). Never the firm's client book.
drop policy if exists "rep own prospects read" on public.firm_households;
create policy "rep own prospects read" on public.firm_households for select to authenticated
  using (private.is_firm_rep(auth.uid(), client_id) and created_by = auth.uid());
drop policy if exists "rep add prospects" on public.firm_households;
create policy "rep add prospects" on public.firm_households for insert to authenticated
  with check (private.is_firm_rep(auth.uid(), client_id) and created_by = auth.uid() and status = 'prospect');
drop policy if exists "rep update own prospects" on public.firm_households;
create policy "rep update own prospects" on public.firm_households for update to authenticated
  using (private.is_firm_rep(auth.uid(), client_id) and created_by = auth.uid())
  with check (private.is_firm_rep(auth.uid(), client_id) and created_by = auth.uid());

-- Do-not-call list: read (to block dials) and add.
drop policy if exists "rep dnc read" on public.firm_dnc;
create policy "rep dnc read" on public.firm_dnc for select to authenticated using (private.is_firm_rep(auth.uid(), client_id));
drop policy if exists "rep dnc add" on public.firm_dnc;
create policy "rep dnc add" on public.firm_dnc for insert to authenticated
  with check (private.is_firm_rep(auth.uid(), client_id) and added_by = auth.uid());

-- Playbook, scripts, objections, stages, meeting types: read only.
drop policy if exists "rep reads templates" on public.firm_templates;
create policy "rep reads templates" on public.firm_templates for select to authenticated using (private.is_firm_rep(auth.uid(), client_id));

-- Their own lead rules: read only.
drop policy if exists "rep reads own rules" on public.firm_lead_rules;
create policy "rep reads own rules" on public.firm_lead_rules for select to authenticated
  using (private.is_firm_rep(auth.uid(), client_id) and rep_user_id = auth.uid());

-- Indexes for the salesman's own-work queries.
create index if not exists firm_households_creator_idx on public.firm_households (client_id, created_by);
create index if not exists firm_meetings_rep_idx on public.firm_meetings (client_id, rep_id, starts_at desc);
