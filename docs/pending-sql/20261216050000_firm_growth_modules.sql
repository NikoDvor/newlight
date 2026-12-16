-- Firm accounts (Dec 16 2026): Google Business Profile, LinkedIn, Results, Referrals and Training modules.
-- Every table is per firm (client_id), readable and writable by the firm's own people and NewLight staff,
-- never by NewLight salesmen. Salespeople may only mark their own training done.

create or replace function private.firm_member(_user_id uuid, _client_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not private.is_salesman(_user_id) and (private.is_admin_or_operator(_user_id) or private.user_has_client_access(_user_id, _client_id))
$$;
revoke all on function private.firm_member(uuid, uuid) from public, anon;
grant execute on function private.firm_member(uuid, uuid) to authenticated;

-- Google Business Profile listings and LinkedIn pages (company page + each advisor's profile).
create table if not exists public.firm_channel_profiles (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  channel text not null check (channel in ('gbp', 'linkedin')),
  kind text not null default 'company' check (kind in ('company', 'advisor', 'office')),
  name text not null,
  url text,
  member_id uuid references public.firm_team_members(id) on delete set null,
  status text not null default 'setup' check (status in ('setup', 'claimed', 'verified', 'active', 'needs_attention')),
  followers int,
  reviews int,
  rating numeric(2,1) check (rating is null or (rating >= 0 and rating <= 5)),
  last_post_at date,
  posts_per_month int not null default 4 check (posts_per_month between 0 and 60),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists firm_channel_profiles_client on public.firm_channel_profiles (client_id, channel);

-- Monthly spend per channel, so Results can show cost per booked meeting.
create table if not exists public.firm_channel_spend (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  month date not null,
  channel text not null,
  amount numeric(12,2) not null default 0 check (amount >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, month, channel)
);

-- Referral partners (CPAs, attorneys, clients) and the people they send.
create table if not exists public.firm_referral_sources (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null,
  kind text not null default 'cpa' check (kind in ('cpa', 'attorney', 'client', 'agent', 'other')),
  company text,
  email text,
  phone text,
  household_id uuid references public.firm_households(id) on delete set null,
  last_contact_at date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.firm_referrals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  source_id uuid references public.firm_referral_sources(id) on delete set null,
  person_name text not null,
  email text,
  phone text,
  status text not null default 'new' check (status in ('asked', 'new', 'contacted', 'meeting', 'won', 'lost')),
  household_id uuid references public.firm_households(id) on delete set null,
  value_amount numeric(14,2),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists firm_referrals_client on public.firm_referrals (client_id, status);

-- Training: the firm's process, scripts and rules, by position, and who has finished each.
create table if not exists public.firm_training_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  title text not null,
  kind text not null default 'process' check (kind in ('process', 'script', 'rule', 'video', 'quiz')),
  content text,
  url text,
  positions text[] not null default '{}',
  required boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.firm_training_done (
  client_id uuid not null references public.clients(id) on delete cascade,
  item_id uuid not null references public.firm_training_items(id) on delete cascade,
  user_id uuid not null,
  done_at timestamptz not null default now(),
  primary key (item_id, user_id)
);

do $$
declare t text;
begin
  foreach t in array array['firm_channel_profiles', 'firm_channel_spend', 'firm_referral_sources', 'firm_referrals', 'firm_training_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "firm access" on public.%I', t);
    execute format('create policy "firm access" on public.%I for all to authenticated using (private.firm_member(auth.uid(), client_id)) with check (private.firm_member(auth.uid(), client_id))', t);
  end loop;
end $$;
-- Salespeople see the firm's referral partners only through their own meetings; keep them off these lists.
do $$
declare t text;
begin
  foreach t in array array['firm_referral_sources', 'firm_referrals', 'firm_channel_spend'] loop
    execute format('drop policy if exists "salesperson none" on public.%I', t);
    execute format('create policy "salesperson none" on public.%I as restrictive for all to authenticated using (not private.firm_is_salesperson(auth.uid(), client_id)) with check (not private.firm_is_salesperson(auth.uid(), client_id))', t);
  end loop;
end $$;
-- Training items: only managers write; everyone on the firm reads.
drop policy if exists "managers write" on public.firm_training_items;
create policy "managers write" on public.firm_training_items as restrictive for all to authenticated
  using (true) with check (private.firm_manager(auth.uid(), client_id));
alter table public.firm_training_done enable row level security;
drop policy if exists "own progress" on public.firm_training_done;
create policy "own progress" on public.firm_training_done for all to authenticated
  using (user_id = auth.uid() or private.firm_manager(auth.uid(), client_id))
  with check (user_id = auth.uid() and private.firm_member(auth.uid(), client_id));
