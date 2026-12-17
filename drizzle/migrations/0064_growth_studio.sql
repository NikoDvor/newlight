-- Growth Studio foundation (Dec 17 2026): the tools inside the eight growth modules (Outreach) and the AI Growth
-- Advisor hub. One shape for every module so each can have its own vault, trackers, planners and editors:
--   svc_assets       files in each client's vault, per module and folder (images, videos, documents, pages, designs),
--                    with versions and approval status. Files live in the private storage bucket 'svc-vault' at
--                    <client_id>/<module>/<file>.
--   svc_records      everything a module tracks: competitors, keywords, AI prompts, social posts, ad campaigns,
--                    landing pages, funnel steps, video edit projects… (kind + data).
--   svc_connections  each client's accounts per platform (Instagram, LinkedIn, Google Ads, GA4…) and their state.
-- Clients get the access NewLight sets per module at Activation Meeting (4): view, approve, or collaborate (upload,
-- add and edit). Salesmen viewing a demo never write.

alter table public.svc_client_services add column if not exists client_access text not null default 'approve'
  check (client_access in ('view', 'approve', 'collaborate'));
alter table public.svc_work_items add column if not exists assigned_to uuid;
create index if not exists svc_work_items_assigned_idx on public.svc_work_items (assigned_to) where status <> 'done';

-- Can this user work in this client's module (add, upload, edit)? Staff always; a firm member when the module is
-- set to collaborate.
create or replace function private.svc_can_collab(_uid uuid, _client uuid, _module text)
returns boolean language sql stable security definer set search_path = public as $$
  select private.is_admin_or_operator(_uid) or (
    not private.is_salesman(_uid) and private.firm_member(_uid, _client)
    and exists (select 1 from svc_client_services s where s.client_id = _client and s.module = _module and s.client_access = 'collaborate'));
$$;

create table if not exists public.svc_assets (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  module text not null check (module in ('market-research','website','seo','ai-visibility','social-media','ads','landing-pages','funnels')),
  folder text not null default 'General',
  kind text not null default 'other' check (kind in ('image','video','audio','doc','design','page','other')),
  name text not null check (btrim(name) <> ''),
  storage_path text,
  url text,
  mime text,
  size_bytes bigint,
  duration_s numeric,
  width integer,
  height integer,
  tags text[] not null default '{}',
  version integer not null default 1,
  parent_id uuid references public.svc_assets(id) on delete set null,
  status text not null default 'draft' check (status in ('draft','in_review','approved','changes','archived')),
  note text,
  meta jsonb not null default '{}',
  client_visible boolean not null default true,
  uploaded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists svc_assets_client_idx on public.svc_assets (client_id, module, folder, created_at desc);

create table if not exists public.svc_records (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  module text not null check (module in ('market-research','website','seo','ai-visibility','social-media','ads','landing-pages','funnels')),
  kind text not null check (kind ~ '^[a-z_]{2,40}$'),
  title text not null check (btrim(title) <> ''),
  status text not null default 'active',
  data jsonb not null default '{}',
  scheduled_at timestamptz,
  due_on date,
  position integer not null default 0,
  assigned_to uuid,
  client_visible boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists svc_records_idx on public.svc_records (client_id, module, kind, position);
create index if not exists svc_records_sched_idx on public.svc_records (module, kind, scheduled_at) where scheduled_at is not null;

create table if not exists public.svc_connections (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  platform text not null check (platform ~ '^[a-z0-9_]{2,40}$'),
  handle text,
  url text,
  status text not null default 'not_connected' check (status in ('not_connected','requested','connected','error')),
  connected_at timestamptz,
  note text,
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  unique (client_id, platform)
);

alter table public.svc_assets enable row level security;
alter table public.svc_records enable row level security;
alter table public.svc_connections enable row level security;
grant select, insert, update, delete on public.svc_assets, public.svc_records, public.svc_connections to authenticated;

drop policy if exists "staff all assets" on public.svc_assets;
create policy "staff all assets" on public.svc_assets for all to authenticated
  using (private.is_admin_or_operator(auth.uid())) with check (private.is_admin_or_operator(auth.uid()));
drop policy if exists "firm reads assets" on public.svc_assets;
create policy "firm reads assets" on public.svc_assets for select to authenticated
  using (client_visible and private.firm_member(auth.uid(), client_id));
drop policy if exists "firm adds assets" on public.svc_assets;
create policy "firm adds assets" on public.svc_assets for insert to authenticated
  with check (private.svc_can_collab(auth.uid(), client_id, module));
drop policy if exists "firm edits assets" on public.svc_assets;
create policy "firm edits assets" on public.svc_assets for update to authenticated
  using (private.svc_can_collab(auth.uid(), client_id, module)) with check (private.svc_can_collab(auth.uid(), client_id, module));

drop policy if exists "staff all records" on public.svc_records;
create policy "staff all records" on public.svc_records for all to authenticated
  using (private.is_admin_or_operator(auth.uid())) with check (private.is_admin_or_operator(auth.uid()));
drop policy if exists "firm reads records" on public.svc_records;
create policy "firm reads records" on public.svc_records for select to authenticated
  using (client_visible and private.firm_member(auth.uid(), client_id));
drop policy if exists "firm writes records" on public.svc_records;
create policy "firm writes records" on public.svc_records for insert to authenticated
  with check (private.svc_can_collab(auth.uid(), client_id, module));
drop policy if exists "firm edits records" on public.svc_records;
create policy "firm edits records" on public.svc_records for update to authenticated
  using (private.svc_can_collab(auth.uid(), client_id, module)) with check (private.svc_can_collab(auth.uid(), client_id, module));

drop policy if exists "staff all connections" on public.svc_connections;
create policy "staff all connections" on public.svc_connections for all to authenticated
  using (private.is_admin_or_operator(auth.uid())) with check (private.is_admin_or_operator(auth.uid()));
drop policy if exists "firm reads connections" on public.svc_connections;
create policy "firm reads connections" on public.svc_connections for select to authenticated
  using (private.firm_member(auth.uid(), client_id));

-- A firm with "approve" or "collaborate" access approves or asks for changes on a vault file or a record (a post,
-- a page, an ad) NewLight sent for review. Same rules as svc_client_decide.
create or replace function public.svc_client_review(p_kind text, p_id uuid, p_decision text, p_note text default null, p_client_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid; mod text; vis boolean; acc text;
begin
  if p_decision not in ('approved', 'changes') then raise exception 'Decision must be approved or changes'; end if;
  if p_kind = 'asset' then select client_id, module, client_visible into cid, mod, vis from svc_assets where id = p_id for update;
  elsif p_kind = 'record' then select client_id, module, client_visible into cid, mod, vis from svc_records where id = p_id for update;
  else raise exception 'Unknown kind'; end if;
  if cid is null or not vis or (p_client_id is not null and p_client_id <> cid) then raise exception 'Not found'; end if;
  if not private.is_admin_or_operator(auth.uid()) then
    if private.is_salesman(auth.uid()) or not private.firm_member(auth.uid(), cid) then raise exception 'Not allowed' using errcode = '42501'; end if;
    select client_access into acc from svc_client_services where client_id = cid and module = mod;
    if coalesce(acc, 'approve') = 'view' then raise exception 'Your plan for this service is view only' using errcode = '42501'; end if;
  end if;
  if p_kind = 'asset' then
    update svc_assets set status = p_decision, note = coalesce(nullif(btrim(p_note), ''), note), updated_at = now(),
      meta = meta || jsonb_build_object('reviewed_by', auth.uid(), 'reviewed_at', now()) where id = p_id;
  else
    update svc_records set status = case when p_decision = 'approved' then 'approved' else 'changes' end, updated_at = now(),
      data = data || jsonb_build_object('review_note', nullif(btrim(p_note), ''), 'reviewed_by', auth.uid(), 'reviewed_at', now()) where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.svc_client_review(text, uuid, text, text, uuid) from public, anon;
grant execute on function public.svc_client_review(text, uuid, text, text, uuid) to authenticated;

-- Vault files: private bucket 'svc-vault' (created with Lovable's storage tool), paths <client_id>/<module>/<file>.
drop policy if exists "svc vault read" on storage.objects;
create policy "svc vault read" on storage.objects for select to authenticated
  using (case when bucket_id = 'svc-vault' and split_part(name, '/', 1) ~ '^[0-9a-f-]{36}$'
    then private.is_admin_or_operator(auth.uid()) or private.firm_member(auth.uid(), split_part(name, '/', 1)::uuid) else false end);
drop policy if exists "svc vault write" on storage.objects;
create policy "svc vault write" on storage.objects for insert to authenticated
  with check (case when bucket_id = 'svc-vault' and split_part(name, '/', 1) ~ '^[0-9a-f-]{36}$'
    then private.svc_can_collab(auth.uid(), split_part(name, '/', 1)::uuid, split_part(name, '/', 2)) else false end);
drop policy if exists "svc vault delete" on storage.objects;
create policy "svc vault delete" on storage.objects for delete to authenticated
  using (case when bucket_id = 'svc-vault' then private.is_admin_or_operator(auth.uid()) else false end);
