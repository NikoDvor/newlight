create table public.compliance_scan_log (
  id uuid primary key default gen_random_uuid(),
  client_id uuid null references public.clients(id) on delete cascade,
  module text not null,
  channel text not null,
  regime text not null,
  verdict text not null check (verdict in ('blocked','needs_fixes','review','clear')),
  counts jsonb not null default '{}',
  hits jsonb not null default '[]',
  ai_issues jsonb null,
  content text not null,
  content_hash text not null,
  rules_version text not null,
  title text null,
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);

comment on column public.compliance_scan_log.client_id is 'null = NewLight internal';

create index compliance_scan_log_client_created_idx on public.compliance_scan_log (client_id, created_at desc);
create index compliance_scan_log_verdict_created_idx on public.compliance_scan_log (verdict, created_at desc);

grant select, insert, delete on public.compliance_scan_log to authenticated;
grant all on public.compliance_scan_log to service_role;

alter table public.compliance_scan_log enable row level security;

create policy "compliance_scan_log_insert" on public.compliance_scan_log
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      (select private.is_admin_or_operator((select auth.uid())))
      or (client_id is not null and public.user_can_access_client((select auth.uid()), client_id))
    )
  );

create policy "compliance_scan_log_select" on public.compliance_scan_log
  for select to authenticated
  using (
    (select private.is_admin_or_operator((select auth.uid())))
    or (client_id is not null and public.user_can_access_client((select auth.uid()), client_id))
  );

create policy "compliance_scan_log_delete" on public.compliance_scan_log
  for delete to authenticated
  using ((select private.is_admin_or_operator((select auth.uid()))));

alter table public.firm_marketing_approvals
  add column compliance_verdict text null,
  add column compliance_scan jsonb null,
  add column compliance_hash text null,
  add column compliance_checked_at timestamptz null;

create or replace function public.firm_approval_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.status in ('approved','published') and new.status is distinct from old.status
     and (new.compliance_verdict is null or new.compliance_verdict = 'blocked') then
    raise exception 'Blocked by the compliance check: fix the flagged items and run the check again before approving';
  end if;
  if new.status in ('approved', 'rejected', 'changes_requested', 'published') and new.status is distinct from old.status
     and not (private.is_admin_or_operator(auth.uid()) or private.firm_can_manage_team(auth.uid(), new.client_id)
              or coalesce(private.firm_position(auth.uid(), new.client_id) ~* '(compliance|cco|supervising)', false)) then
    raise exception 'Only compliance can decide on submissions';
  end if;
  new.updated_at := now();
  return new;
end $function$;