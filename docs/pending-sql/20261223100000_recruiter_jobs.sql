-- Recruiter Phase 1 (Dec 23 2026, Niko): job orders, a candidate pipeline per job, submittals with a client
-- review link, and placement → invoice with guarantee fall-off. Same access rules as every firm table.
-- Rules mirrored in src/lib/recruiting.ts (tested in src/test/recruiting.test.ts).

-- ── Job orders: an open role a hiring firm pays the agency to fill ──
create table if not exists public.firm_job_orders (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  hiring_firm_id uuid references public.firm_households(id) on delete set null,  -- kind 'business'
  title text not null check (length(title) between 1 and 200),
  location text,
  work_type text not null default 'onsite' check (work_type in ('onsite','hybrid','remote')),
  salary_min numeric check (salary_min is null or salary_min >= 0),
  salary_max numeric check (salary_max is null or salary_max >= 0),
  fee_pct numeric check (fee_pct is null or (fee_pct >= 0 and fee_pct <= 100)),
  fee_flat numeric check (fee_flat is null or fee_flat >= 0),
  guarantee_days int not null default 90 check (guarantee_days between 0 and 365),
  openings int not null default 1 check (openings between 1 and 500),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','on_hold','filled','closed')),
  deadline date,
  hiring_manager_name text,
  hiring_manager_email text,
  notes text,
  owner_user_id uuid default auth.uid(),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists firm_job_orders_client_idx on public.firm_job_orders(client_id, status);

-- ── A candidate on a job's board ──
create table if not exists public.firm_job_candidates (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  job_id uuid not null references public.firm_job_orders(id) on delete cascade,
  candidate_id uuid not null references public.firm_households(id) on delete cascade,  -- kind 'individual'
  stage text not null default 'sourced' check (stage in ('sourced','screened','submitted','interview','offer','placed','rejected')),
  reject_reason text,
  stage_changed_at timestamptz not null default now(),
  notes text,
  owner_user_id uuid default auth.uid(),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (job_id, candidate_id)
);
create index if not exists firm_job_candidates_job_idx on public.firm_job_candidates(job_id, stage);

-- ── Submittal: a candidate profile sent to the hiring manager, answered from a link ──
create table if not exists public.firm_submittals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  job_id uuid not null references public.firm_job_orders(id) on delete cascade,
  application_id uuid not null references public.firm_job_candidates(id) on delete cascade,
  token text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  summary text not null default '' check (length(summary) <= 8000),
  hide_contact boolean not null default true,
  hide_name boolean not null default false,
  decision text not null default 'pending' check (decision in ('pending','interview','pass')),
  decision_note text check (decision_note is null or length(decision_note) <= 2000),
  decided_by_name text check (decided_by_name is null or length(decided_by_name) <= 200),
  decided_at timestamptz,
  viewed_at timestamptz,
  expires_at timestamptz not null default now() + interval '30 days',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists firm_submittals_job_idx on public.firm_submittals(job_id);

-- ── Invoices to hiring firms (placement fee; credit when a hire leaves inside the guarantee) ──
create table if not exists public.firm_invoices (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  hiring_firm_id uuid references public.firm_households(id) on delete set null,
  job_id uuid references public.firm_job_orders(id) on delete set null,
  placement_id uuid references public.firm_holdings(id) on delete set null,
  kind text not null default 'placement' check (kind in ('placement','credit')),
  number text,
  description text,
  amount numeric not null,
  issued_at date not null default current_date,
  due_at date,
  status text not null default 'draft' check (status in ('draft','sent','paid','void')),
  sent_at timestamptz,
  paid_at date,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists firm_invoices_client_idx on public.firm_invoices(client_id, status);

alter table public.firm_holdings add column if not exists job_id uuid references public.firm_job_orders(id) on delete set null;
alter table public.firm_holdings add column if not exists application_id uuid references public.firm_job_candidates(id) on delete set null;

-- Stage time, and invoice numbers per firm (INV-2026-0001).
create or replace function public.firm_job_candidate_stage_time() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then new.stage_changed_at := now(); end if;
  if new.stage <> 'rejected' then new.reject_reason := null; end if;
  return new;
end $$;
drop trigger if exists firm_job_candidate_stage_time on public.firm_job_candidates;
create trigger firm_job_candidate_stage_time before insert or update on public.firm_job_candidates
  for each row execute function public.firm_job_candidate_stage_time();

create or replace function public.firm_job_orders_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists firm_job_orders_touch on public.firm_job_orders;
create trigger firm_job_orders_touch before update on public.firm_job_orders for each row execute function public.firm_job_orders_touch();

create or replace function public.firm_invoice_number() returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.number is null then
    perform pg_advisory_xact_lock(hashtext('firm_invoice_' || new.client_id::text));
    select count(*) + 1 into n from public.firm_invoices where client_id = new.client_id;
    new.number := 'INV-' || to_char(new.issued_at, 'YYYY') || '-' || lpad(n::text, 4, '0');
  end if;
  return new;
end $$;
drop trigger if exists firm_invoice_number on public.firm_invoices;
create trigger firm_invoice_number before insert on public.firm_invoices for each row execute function public.firm_invoice_number();

-- ── Access: same as every firm table, plus demo and salesperson limits ──
do $$
declare t text;
begin
  foreach t in array array['firm_job_orders','firm_job_candidates','firm_submittals','firm_invoices'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "firm access" on public.%I', t);
    execute format('create policy "firm access" on public.%I for all to authenticated
      using ((select private.firm_all_access()) or client_id = any((select private.firm_access_ids())::uuid[]))
      with check ((select private.firm_all_access()) or client_id = any((select private.firm_access_ids())::uuid[]))', t);
    execute format('drop policy if exists "salesman demo no insert" on public.%I', t);
    execute format('drop policy if exists "salesman demo no update" on public.%I', t);
    execute format('drop policy if exists "salesman demo no delete" on public.%I', t);
    execute format('create policy "salesman demo no insert" on public.%I as restrictive for insert to authenticated with check (not (client_id = any((select private.salesman_demo_ids(auth.uid()))::uuid[])))', t);
    execute format('create policy "salesman demo no update" on public.%I as restrictive for update to authenticated using (not (client_id = any((select private.salesman_demo_ids(auth.uid()))::uuid[]))) with check (not (client_id = any((select private.salesman_demo_ids(auth.uid()))::uuid[])))', t);
    execute format('create policy "salesman demo no delete" on public.%I as restrictive for delete to authenticated using (not (client_id = any((select private.salesman_demo_ids(auth.uid()))::uuid[])))', t);
    execute format('drop policy if exists "salesperson own rows" on public.%I', t);
    execute format('create policy "salesperson own rows" on public.%I as restrictive for all to authenticated
      using (not private.firm_is_salesperson(auth.uid(), client_id) or created_by = auth.uid())
      with check (not private.firm_is_salesperson(auth.uid(), client_id) or created_by = auth.uid())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- ── Public: the hiring manager's review page (/review/<token>) ──
create or replace function public.firm_submittal_public(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.firm_submittals; j public.firm_job_orders; c public.firm_households; a public.firm_job_candidates; firm text;
begin
  if p_token is null or length(p_token) <> 64 then return null; end if;
  select * into s from public.firm_submittals where token = p_token;
  if s.id is null then return null; end if;
  if s.expires_at < now() then return jsonb_build_object('expired', true); end if;
  select * into a from public.firm_job_candidates where id = s.application_id;
  select * into j from public.firm_job_orders where id = s.job_id;
  select * into c from public.firm_households where id = a.candidate_id;
  select business_name into firm from public.clients where id = s.client_id;
  if s.viewed_at is null then update public.firm_submittals set viewed_at = now() where id = s.id; end if;
  return jsonb_build_object(
    'agency', firm, 'job', j.title, 'location', j.location,
    'candidate', case when s.hide_name then 'Candidate ' || upper(left(replace(s.id::text, '-', ''), 4)) else c.name end,
    'city', c.city, 'state', c.state,
    'email', case when s.hide_contact then null else c.primary_email end,
    'phone', case when s.hide_contact then null else c.primary_phone end,
    'summary', s.summary, 'decision', s.decision, 'decision_note', s.decision_note, 'decided_at', s.decided_at, 'sent_at', s.created_at);
end $$;

create or replace function public.firm_submittal_decide(p_token text, p_decision text, p_note text, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.firm_submittals;
begin
  if p_decision not in ('interview','pass') then raise exception 'Pick interview or pass'; end if;
  if length(coalesce(p_note, '')) > 2000 or length(coalesce(p_name, '')) > 200 then raise exception 'Too long'; end if;
  select * into s from public.firm_submittals where token = p_token;
  if s.id is null then raise exception 'Link not found'; end if;
  if s.expires_at < now() then raise exception 'This link has expired. Ask the recruiter for a new one.'; end if;
  update public.firm_submittals set decision = p_decision, decision_note = nullif(trim(p_note), ''), decided_by_name = nullif(trim(p_name), ''), decided_at = now()
    where id = s.id;
  -- Move the candidate on the board, but never back from offer or placed.
  if p_decision = 'interview' then
    update public.firm_job_candidates set stage = 'interview' where id = s.application_id and stage in ('sourced','screened','submitted');
  else
    update public.firm_job_candidates set stage = 'rejected',
      reject_reason = 'Client passed' || coalesce(': ' || nullif(trim(p_note), ''), '')
      where id = s.application_id and stage in ('sourced','screened','submitted','interview');
  end if;
  return jsonb_build_object('ok', true, 'decision', p_decision);
end $$;
revoke all on function public.firm_submittal_public(text) from public;
revoke all on function public.firm_submittal_decide(text, text, text, text) from public;
grant execute on function public.firm_submittal_public(text) to anon, authenticated;
grant execute on function public.firm_submittal_decide(text, text, text, text) to anon, authenticated;

-- ── Placement: one step creates the placement and its fee invoice (runs with the caller's access) ──
create or replace function public.firm_place_candidate(p_application uuid, p_start date, p_salary numeric, p_fee numeric, p_due_days int default 30)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare a public.firm_job_candidates; j public.firm_job_orders; firm public.firm_households; h uuid; inv uuid; placed int;
begin
  select * into a from public.firm_job_candidates where id = p_application;
  if a.id is null then raise exception 'Candidate not found on this job'; end if;
  if a.stage = 'placed' then raise exception 'Already placed'; end if;
  if p_start is null or p_fee is null or p_fee < 0 then raise exception 'Start date and fee are required'; end if;
  select * into j from public.firm_job_orders where id = a.job_id;
  select * into firm from public.firm_households where id = j.hiring_firm_id;
  insert into public.firm_holdings (client_id, household_id, kind, label, provider, value_amount, premium_amount, status, opened_at, renewal_at, job_id, application_id)
    values (a.client_id, a.candidate_id, 'placement', j.title, coalesce(firm.name, 'Hiring firm'), p_salary, p_fee,
            case when j.guarantee_days > 0 then 'guarantee' else 'complete' end, p_start, p_start + j.guarantee_days, j.id, a.id)
    returning id into h;
  insert into public.firm_invoices (client_id, hiring_firm_id, job_id, placement_id, kind, description, amount, issued_at, due_at)
    values (a.client_id, j.hiring_firm_id, j.id, h, 'placement', 'Placement fee: ' || j.title, p_fee, current_date, current_date + greatest(coalesce(p_due_days, 30), 0))
    returning id into inv;
  update public.firm_job_candidates set stage = 'placed' where id = a.id;
  update public.firm_households set status = 'client' where id = a.candidate_id and status <> 'client';
  select count(*) into placed from public.firm_job_candidates where job_id = j.id and stage = 'placed';
  if placed >= j.openings then update public.firm_job_orders set status = 'filled' where id = j.id; end if;
  return jsonb_build_object('placement_id', h, 'invoice_id', inv);
end $$;

-- ── A hire left inside the guarantee: replace (reopen the job) or credit the fee ──
create or replace function public.firm_placement_fell_off(p_placement uuid, p_remedy text, p_credit numeric default null, p_note text default null)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare p public.firm_holdings; j public.firm_job_orders; inv uuid;
begin
  if p_remedy not in ('replace','credit','none') then raise exception 'Pick replace, credit or none'; end if;
  select * into p from public.firm_holdings where id = p_placement and kind = 'placement';
  if p.id is null then raise exception 'Placement not found'; end if;
  if p.status = 'fell_off' then raise exception 'Already marked as left'; end if;
  update public.firm_holdings set status = 'fell_off',
    notes = trim(coalesce(notes || E'\n', '') || 'Left ' || to_char(current_date, 'YYYY-MM-DD') || ' · ' || p_remedy || coalesce(': ' || nullif(trim(p_note), ''), ''))
    where id = p.id;
  if p.job_id is not null then select * into j from public.firm_job_orders where id = p.job_id; end if;
  if p_remedy = 'replace' and j.id is not null then
    update public.firm_job_orders set status = 'open' where id = j.id;
  elsif p_remedy = 'credit' then
    if p_credit is null or p_credit <= 0 then raise exception 'Enter the credit amount'; end if;
    insert into public.firm_invoices (client_id, hiring_firm_id, job_id, placement_id, kind, description, amount, due_at)
      values (p.client_id, j.hiring_firm_id, p.job_id, p.id, 'credit', 'Guarantee credit: ' || p.label, -abs(p_credit), current_date)
      returning id into inv;
  end if;
  return jsonb_build_object('ok', true, 'credit_invoice_id', inv);
end $$;
grant execute on function public.firm_place_candidate(uuid, date, numeric, numeric, int) to authenticated;
grant execute on function public.firm_placement_fell_off(uuid, text, numeric, text) to authenticated;
