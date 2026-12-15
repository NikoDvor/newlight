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
  kind text not null check (kind in ('pipeline_stages','booking_questions','meeting_types','objections','scripts')),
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
  foreach t in array array['firm_households','firm_household_members','firm_holdings','firm_monitor_items','firm_vault_items','firm_templates','firm_crm_imports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "firm access" on public.%I', t);
    execute format('create policy "firm access" on public.%I for all to authenticated
      using (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))
      with check (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Private storage bucket; paths start with the firm's client_id.
insert into storage.buckets (id, name, public) values ('firm-vault', 'firm-vault', false) on conflict (id) do nothing;
drop policy if exists "firm vault objects" on storage.objects;
-- CASE keeps the uuid cast away from other buckets' paths.
create policy "firm vault objects" on storage.objects for all to authenticated
  using (case when bucket_id = 'firm-vault' and split_part(name, '/', 1) ~ '^[0-9a-f-]{36}$'
    then not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid())
         or private.user_has_client_access(auth.uid(), split_part(name, '/', 1)::uuid)) else false end)
  with check (case when bucket_id = 'firm-vault' and split_part(name, '/', 1) ~ '^[0-9a-f-]{36}$'
    then not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid())
         or private.user_has_client_access(auth.uid(), split_part(name, '/', 1)::uuid)) else false end);
