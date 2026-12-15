-- Firm workspace (new sub-account build, Dec 14 2026): the firm's own clients (households / policyholders),
-- their accounts and policies, client monitoring, a document vault, editable templates and CRM imports.
-- Every row belongs to one firm (client_id). Access: NewLight admins/operators, or members of that firm.
-- Never store SSNs or full account numbers: last 4 only.

create table if not exists public.firm_households (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null,
  kind text not null default 'household' check (kind in ('household','business','individual')),
  status text not null default 'prospect' check (status in ('prospect','client','former')),
  stage text,
  primary_email text,
  primary_phone text,
  city text,
  state text,
  advisor_user_id uuid,
  source text,
  value_amount numeric,          -- AUM (RIA/Hybrid/Advisor) or annual premium (Insurance)
  last_contact_at timestamptz,
  last_review_at timestamptz,
  review_every_months int default 12,
  tags text[] not null default '{}',
  notes text,
  external_source text,          -- e.g. redtail, wealthbox, csv
  external_id text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists firm_households_client_idx on public.firm_households(client_id, status);
create unique index if not exists firm_households_external_uq on public.firm_households(client_id, external_source, external_id) where external_id is not null;

create table if not exists public.firm_household_members (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  household_id uuid not null references public.firm_households(id) on delete cascade,
  full_name text not null,
  relationship text,             -- primary, spouse, child, beneficiary, trustee...
  birth_date date,
  email text,
  phone text,
  created_at timestamptz not null default now()
);
create index if not exists firm_members_household_idx on public.firm_household_members(household_id);

create table if not exists public.firm_holdings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  household_id uuid not null references public.firm_households(id) on delete cascade,
  kind text not null check (kind in ('account','policy')),
  label text not null,           -- "Joint brokerage", "Term life 20yr"
  provider text,                 -- custodian or carrier
  number_last4 text check (number_last4 is null or number_last4 ~ '^[0-9A-Za-z]{1,4}$'),
  value_amount numeric,          -- balance or face amount
  premium_amount numeric,
  status text not null default 'active',   -- policies: quote, application, underwriting, issued, in_force, lapsed
  renewal_at date,
  opened_at date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists firm_holdings_household_idx on public.firm_holdings(household_id);

create table if not exists public.firm_monitor_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  household_id uuid references public.firm_households(id) on delete cascade,
  kind text not null,            -- review_due, no_contact, birthday, rmd_age, renewal, beneficiary_check, custom
  title text not null,
  due_at date,
  status text not null default 'open' check (status in ('open','done','snoozed')),
  snoozed_until date,
  done_at timestamptz,
  done_by uuid,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists firm_monitor_client_idx on public.firm_monitor_items(client_id, status, due_at);

create table if not exists public.firm_vault_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  household_id uuid references public.firm_households(id) on delete set null,
  title text not null,
  category text not null default 'other',  -- agreement, statement, policy, id_verification, planning, compliance, other
  storage_path text not null,
  mime_type text,
  size_bytes bigint,
  legal_hold boolean not null default false,
  retain_until date,
  uploaded_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists firm_vault_client_idx on public.firm_vault_items(client_id, household_id);

create table if not exists public.firm_templates (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  kind text not null check (kind in ('pipeline_stages','booking_questions','meeting_types','meeting_agendas','objections','scripts')),
  content jsonb not null default '[]'::jsonb,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  unique (client_id, kind)
);

create table if not exists public.firm_crm_imports (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  provider text not null,        -- redtail, wealthbox, salesforce, agencybloc, hubspot, csv, other
  file_name text,
  rows_total int not null default 0,
  rows_imported int not null default 0,
  rows_skipped int not null default 0,
  mapping jsonb,
  created_by uuid,
  created_at timestamptz not null default now()
);

-- Demo firms (Dec 14 2026): sample accounts for sales calls; never billed or emailed.
alter table public.clients add column if not exists is_demo boolean not null default false;

-- Firm forms: booking (public, prospects), discovery questionnaire, new-client onboarding.
create table if not exists public.firm_forms (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  kind text not null check (kind in ('booking','discovery','onboarding')),
  title text not null,
  intro text,
  slug text not null unique,
  fields jsonb not null default '[]'::jsonb,   -- [{id,label,type,required,options,help}]
  active boolean not null default true,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  unique (client_id, kind)
);

create table if not exists public.firm_form_submissions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  form_id uuid not null references public.firm_forms(id) on delete cascade,
  household_id uuid references public.firm_households(id) on delete set null,
  contact_name text,
  email text,
  phone text,
  answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists firm_form_sub_client_idx on public.firm_form_submissions(client_id, created_at desc);

-- Public: read an active form by its link.
create or replace function public.firm_form_public(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('kind', f.kind, 'title', f.title, 'intro', f.intro, 'fields', f.fields, 'firm', c.business_name)
  from public.firm_forms f join public.clients c on c.id = f.client_id
  where f.slug = p_slug and f.active;
$$;

-- Public: submit a form. Booking creates a prospect; the others attach to the household with that email (or create one).
create or replace function public.firm_form_submit(p_slug text, p_name text, p_email text, p_phone text, p_answers jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare f public.firm_forms; hh uuid; sid uuid;
begin
  select * into f from public.firm_forms where slug = p_slug and active;
  if f.id is null then raise exception 'Form not found'; end if;
  if coalesce(length(trim(p_name)), 0) = 0 or length(p_name) > 200 then raise exception 'Name is required'; end if;
  if length(coalesce(p_email,'')) > 200 or length(coalesce(p_phone,'')) > 40 then raise exception 'Invalid contact details'; end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 20000 then raise exception 'Invalid answers'; end if;
  if nullif(trim(p_email), '') is not null then
    select id into hh from public.firm_households where client_id = f.client_id and lower(primary_email) = lower(trim(p_email)) limit 1;
  end if;
  if hh is null then
    insert into public.firm_households (client_id, name, status, primary_email, primary_phone, source)
    values (f.client_id, trim(p_name), 'prospect', nullif(trim(p_email), ''), nullif(trim(p_phone), ''), f.kind || ' form')
    returning id into hh;
  end if;
  insert into public.firm_form_submissions (client_id, form_id, household_id, contact_name, email, phone, answers)
  values (f.client_id, f.id, hh, trim(p_name), nullif(trim(p_email), ''), nullif(trim(p_phone), ''), p_answers)
  returning id into sid;
  return sid;
end $$;
revoke all on function public.firm_form_public(text) from public;
revoke all on function public.firm_form_submit(text, text, text, text, jsonb) from public;
grant execute on function public.firm_form_public(text) to anon, authenticated;
grant execute on function public.firm_form_submit(text, text, text, text, jsonb) to anon, authenticated;

-- Vault blocks deletes of held items.
create or replace function public.firm_vault_block_held_delete() returns trigger language plpgsql as $$
begin
  if old.legal_hold then raise exception 'This document is on legal hold.' using errcode = '42501'; end if;
  return old;
end $$;
drop trigger if exists firm_vault_held on public.firm_vault_items;
create trigger firm_vault_held before delete on public.firm_vault_items for each row execute function public.firm_vault_block_held_delete();

-- RLS: NewLight admins/operators or members of the firm. Salesmen of NewLight never qualify.
do $$
declare t text;
begin
  foreach t in array array['firm_households','firm_household_members','firm_holdings','firm_monitor_items','firm_vault_items','firm_templates','firm_crm_imports','firm_forms','firm_form_submissions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "firm access" on public.%I', t);
    execute format('create policy "firm access" on public.%I for all to authenticated
      using (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))
      with check (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Private storage bucket; paths start with the firm's client_id.
-- The private bucket 'firm-vault' is created with Lovable's storage tool (not SQL).
drop policy if exists "firm vault objects" on storage.objects;
-- CASE keeps the uuid cast away from other buckets' paths.
create policy "firm vault objects" on storage.objects for all to authenticated
  using (case when bucket_id = 'firm-vault' and split_part(name, '/', 1) ~ '^[0-9a-f-]{36}$'
    then not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid())
         or private.user_has_client_access(auth.uid(), split_part(name, '/', 1)::uuid)) else false end)
  with check (case when bucket_id = 'firm-vault' and split_part(name, '/', 1) ~ '^[0-9a-f-]{36}$'
    then not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid())
         or private.user_has_client_access(auth.uid(), split_part(name, '/', 1)::uuid)) else false end);

-- ── Firm sales system (Dec 14 2026): lead pool, Lead Finder sources, dialer calls, DNC list, meetings. ──
create table if not exists public.firm_lead_pool (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  source text not null,                 -- npi, sos_ny, sos_co, sos_ct, form_5500, csv, vendor, manual
  external_id text,
  business_name text,
  contact_name text,
  title text,
  phone text,
  phone_normalized text,
  email text,
  address text, city text, state text, zip text,
  is_business boolean not null default true,
  medicare_flag boolean not null default false,
  consent_source text,                  -- where consent to contact came from (vendor, form, none)
  dnc_checked_at date,                  -- national registry scrub date (consumers)
  data jsonb not null default '{}'::jsonb,
  status text not null default 'new' check (status in ('new','working','callback','booked','not_interested','dnc','dead')),
  assigned_to uuid,
  attempts int not null default 0,
  last_called_at timestamptz,
  callback_at timestamptz,
  household_id uuid references public.firm_households(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists firm_pool_ext_uq on public.firm_lead_pool(client_id, source, external_id) where external_id is not null;
create index if not exists firm_pool_queue_idx on public.firm_lead_pool(client_id, status, assigned_to);

create table if not exists public.firm_calls (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  lead_id uuid references public.firm_lead_pool(id) on delete set null,
  household_id uuid references public.firm_households(id) on delete set null,
  rep_id uuid,
  phone text,
  outcome text not null check (outcome in ('talked','no_answer','voicemail','callback','booked','not_interested','do_not_call','wrong_number')),
  objection text,
  notes text,
  called_at timestamptz not null default now()
);
create index if not exists firm_calls_client_idx on public.firm_calls(client_id, called_at desc);
create index if not exists firm_calls_rep_idx on public.firm_calls(client_id, rep_id, called_at desc);

create table if not exists public.firm_dnc (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  phone_normalized text not null,
  reason text,
  added_by uuid,
  created_at timestamptz not null default now(),
  unique (client_id, phone_normalized)
);

create table if not exists public.firm_meetings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  household_id uuid references public.firm_households(id) on delete set null,
  lead_id uuid references public.firm_lead_pool(id) on delete set null,
  rep_id uuid,
  kind text not null,                   -- from the firm's meeting types
  starts_at timestamptz not null,
  outcome text check (outcome in ('attended','no_show','rescheduled','cancelled')),
  next_stage text,
  objections text[] not null default '{}',
  notes text,
  outcome_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists firm_meetings_client_idx on public.firm_meetings(client_id, starts_at desc);

-- Call and DNC records are kept (no deletes) for the 5-year telemarketing record rule.
create or replace function public.firm_block_delete() returns trigger language plpgsql as $$
begin raise exception 'Call and do-not-call records are kept for 5 years.' using errcode = '42501'; end $$;
drop trigger if exists firm_calls_keep on public.firm_calls;
create trigger firm_calls_keep before delete on public.firm_calls for each row execute function public.firm_block_delete();
drop trigger if exists firm_dnc_keep on public.firm_dnc;
create trigger firm_dnc_keep before delete on public.firm_dnc for each row execute function public.firm_block_delete();

do $$
declare t text;
begin
  foreach t in array array['firm_lead_pool','firm_calls','firm_dnc','firm_meetings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "firm access" on public.%I', t);
    execute format('create policy "firm access" on public.%I for all to authenticated
      using (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))
      with check (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Lead Organization rules (firm admin sets them; salesmen pull and dial within them).
create table if not exists public.firm_lead_rules (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  rep_email text not null,
  rep_name text,
  rep_user_id uuid,
  sources text[] not null default '{}',     -- npi, sos, csv, form_5500, vendor
  cities text[] not null default '{}',
  zips text[] not null default '{}',
  states text[] not null default '{}',
  specialties text[] not null default '{}',
  daily_dials int,                          -- suggested pace
  weekly_meetings int,
  pull_size int not null default 100,
  active boolean not null default true,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  unique (client_id, rep_email)
);
alter table public.firm_lead_rules enable row level security;
drop policy if exists "firm access" on public.firm_lead_rules;
create policy "firm access" on public.firm_lead_rules for all to authenticated
  using (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))
  with check (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)));
grant select, insert, update, delete on public.firm_lead_rules to authenticated;

-- Marketing approval log (Dec 14 2026): every post/ad/page/message, who approved it and when (SEC 204-2 / FINRA 2210 evidence).
create table if not exists public.firm_marketing_approvals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  title text not null,
  channel text not null default 'other',     -- social, ad, website, email, text, print, other
  link text,
  submitted_by text,
  submitted_at timestamptz not null default now(),
  status text not null default 'in_review' check (status in ('draft','in_review','changes_requested','approved','published','rejected')),
  reviewer text,                              -- firm compliance officer (CCO)
  approved_at timestamptz,
  bd_reviewer text,                           -- hybrid / broker-dealer principal
  bd_approved_at timestamptz,
  published_at timestamptz,
  archived boolean not null default false,
  notes text,
  created_by uuid,
  updated_at timestamptz not null default now()
);
create index if not exists firm_mkt_appr_client_idx on public.firm_marketing_approvals(client_id, submitted_at desc);
alter table public.firm_marketing_approvals enable row level security;
drop policy if exists "firm access" on public.firm_marketing_approvals;
create policy "firm access" on public.firm_marketing_approvals for all to authenticated
  using (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))
  with check (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)));
grant select, insert, update on public.firm_marketing_approvals to authenticated;
-- Approved/published records are evidence: block deletes (5-year retention).
create or replace function public.firm_mkt_block_delete() returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() > 1 then return old; end if; -- allow removal when the whole firm is deleted
  raise exception 'Marketing approval records are kept for 5 years and cannot be deleted';
end $$;
drop trigger if exists firm_mkt_no_delete on public.firm_marketing_approvals;
create trigger firm_mkt_no_delete before delete on public.firm_marketing_approvals for each row execute function public.firm_mkt_block_delete();
