-- Launch readiness (Dec 16 2026): what a real firm needs on day one.
--  1. Support requests: anyone in a firm account can message NewLight from inside the app; NewLight answers.
--  2. App errors: the app reports its own crashes so NewLight hears about them before a firm does.
--  3. National Do Not Call registry: each firm records its registry subscription and the date its lists were
--     last checked; the dialer blocks consumer calls once that check is more than 31 days old.
--  4. Offboarding: one admin action that ends a firm's access and keeps its records.

-- ── 1. Support requests ──
create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  user_id uuid not null default auth.uid(),
  name text, email text,
  kind text not null default 'question' check (kind in ('problem', 'question', 'request')),
  message text not null check (length(message) between 1 and 5000),
  page_url text, build text,
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  reply text, replied_by uuid, replied_at timestamptz,
  alerted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists support_requests_open_idx on public.support_requests (status, created_at desc);
create index if not exists support_requests_client_idx on public.support_requests (client_id, created_at desc);
alter table public.support_requests enable row level security;
drop policy if exists support_insert_own on public.support_requests;
create policy support_insert_own on public.support_requests for insert to authenticated
  with check (user_id = auth.uid() and (client_id is null or client_id = any((select private.firm_access_ids())::uuid[]) or (select private.firm_all_access())));
drop policy if exists support_read on public.support_requests;
create policy support_read on public.support_requests for select to authenticated
  using (user_id = auth.uid() or (select private.is_admin_or_operator(auth.uid())) or (client_id is not null and private.firm_manager(auth.uid(), client_id)));
drop policy if exists support_admin_update on public.support_requests;
create policy support_admin_update on public.support_requests for update to authenticated
  using ((select private.is_admin_or_operator(auth.uid()))) with check ((select private.is_admin_or_operator(auth.uid())));

-- ── 2. App errors (written only through log_app_error; repeats within an hour are counted, not re-added) ──
create table if not exists public.app_errors (
  id uuid primary key default gen_random_uuid(),
  fingerprint text not null,
  message text not null,
  stack text, url text, build text, user_agent text,
  user_id uuid, client_id uuid,
  count integer not null default 1,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  resolved_at timestamptz,
  alerted_at timestamptz
);
create index if not exists app_errors_recent_idx on public.app_errors (last_seen desc);
create index if not exists app_errors_fp_idx on public.app_errors (fingerprint, last_seen desc);
alter table public.app_errors enable row level security;
drop policy if exists app_errors_admin_read on public.app_errors;
create policy app_errors_admin_read on public.app_errors for select to authenticated using ((select private.is_admin_or_operator(auth.uid())));
drop policy if exists app_errors_admin_update on public.app_errors;
create policy app_errors_admin_update on public.app_errors for update to authenticated
  using ((select private.is_admin_or_operator(auth.uid()))) with check ((select private.is_admin_or_operator(auth.uid())));

create or replace function public.log_app_error(p_message text, p_stack text default null, p_url text default null,
  p_build text default null, p_user_agent text default null, p_client_id uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare fp text; hit uuid; recent int;
begin
  if p_message is null or length(trim(p_message)) = 0 then return; end if;
  -- Flood guard: at most 30 new error rows a minute across the app.
  select count(*) into recent from app_errors where first_seen > now() - interval '1 minute';
  fp := md5(left(regexp_replace(p_message, '[0-9a-f]{8}-[0-9a-f-]{27,}|\d+', '#', 'g'), 300) || '|' || coalesce(split_part(p_url, '?', 1), ''));
  select id into hit from app_errors where fingerprint = fp and last_seen > now() - interval '1 hour' order by last_seen desc limit 1;
  if hit is not null then
    update app_errors set count = count + 1, last_seen = now() where id = hit;
  elsif recent < 30 then
    insert into app_errors (fingerprint, message, stack, url, build, user_agent, user_id, client_id)
    values (fp, left(p_message, 1000), left(p_stack, 4000), left(p_url, 500), left(p_build, 40), left(p_user_agent, 300), auth.uid(), p_client_id);
  end if;
end $$;
revoke all on function public.log_app_error(text, text, text, text, text, uuid) from public;
grant execute on function public.log_app_error(text, text, text, text, text, uuid) to anon, authenticated;

-- ── 3. National Do Not Call registry ──
alter table public.firm_compliance_settings
  add column if not exists dnc_registry_san text,
  add column if not exists dnc_registry_checked_on date,
  add column if not exists calls_businesses_only boolean not null default false;

-- ── 4. Offboarding ──
create or replace function public.admin_offboard_firm(p_client_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare members int; roles int;
begin
  if not private.is_admin_or_operator(auth.uid()) then raise exception 'Admins only' using errcode = '42501'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'A reason is required'; end if;
  update firm_team_members set status = 'removed', updated_at = now() where client_id = p_client_id and status <> 'removed';
  get diagnostics members = row_count;
  delete from user_roles where client_id = p_client_id and role in ('client_owner', 'client_team', 'read_only');
  get diagnostics roles = row_count;
  update clients set status = 'archived', portal_access_enabled = false, former_client_at = now(), former_client_reason = left(p_reason, 500)
  where id = p_client_id;
  insert into audit_logs (user_id, client_id, action, module, status, metadata)
  values (auth.uid(), p_client_id, 'firm_offboarded', 'firm_workspaces', 'done', jsonb_build_object('reason', p_reason, 'members_removed', members, 'logins_removed', roles));
  return jsonb_build_object('members_removed', members, 'logins_removed', roles);
end $$;
revoke all on function public.admin_offboard_firm(uuid, text) from public, anon;
grant execute on function public.admin_offboard_firm(uuid, text) to authenticated;
