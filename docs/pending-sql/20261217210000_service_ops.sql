-- Service operations (Dec 17 2026): the work NewLight does for clients in Outreach (Step One · Get Found, Step Two ·
-- Fill the Calendar), tracked in the AI Growth Advisor. Rules: src/lib/serviceOps.ts.
-- Admins/operators run everything. A firm's own team can read its services, the work marked visible to the client,
-- its monthly numbers and its plan, and approve or ask for changes on work sent to it (svc_client_decide only).

create table if not exists public.svc_client_services (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  module text not null check (module in ('market-research','website','seo','ai-visibility','social-media','ads','landing-pages','funnels')),
  started_on date not null default current_date,
  paused boolean not null default false,
  access_needed text,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, module)
);

create table if not exists public.svc_work_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  module text not null check (module in ('market-research','website','seo','ai-visibility','social-media','ads','landing-pages','funnels')),
  stage smallint not null default 0 check (stage between 0 and 3),
  title text not null check (btrim(title) <> ''),
  details text,
  status text not null default 'todo' check (status in ('todo','doing','waiting_client','done')),
  due_on date,
  done_at timestamptz,
  done_by uuid,
  needs_approval boolean not null default false,
  approval_status text check (approval_status in ('pending','approved','changes')),
  approval_note text,
  sent_for_approval_at timestamptz,
  approved_at timestamptz,
  approved_by uuid,
  recurrence text check (recurrence in ('monthly')),
  link_url text,
  position integer not null default 0,
  client_visible boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists svc_work_items_client_module on public.svc_work_items (client_id, module);
create index if not exists svc_work_items_open on public.svc_work_items (status, due_on) where status <> 'done';

create table if not exists public.svc_metrics (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  module text not null check (module in ('market-research','website','seo','ai-visibility','social-media','ads','landing-pages','funnels','overall')),
  metric text not null,
  period date not null check (extract(day from period) = 1),
  value numeric not null,
  note text,
  entered_by uuid,
  updated_at timestamptz not null default now(),
  unique (client_id, module, metric, period)
);

create table if not exists public.svc_client_plan (
  client_id uuid primary key references public.clients(id) on delete cascade,
  goal text,
  goal_metric text,
  goal_target numeric,
  next_checkin date,
  notes text,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

alter table public.svc_client_services enable row level security;
alter table public.svc_work_items enable row level security;
alter table public.svc_metrics enable row level security;
alter table public.svc_client_plan enable row level security;
grant select, insert, update, delete on public.svc_client_services, public.svc_work_items, public.svc_metrics, public.svc_client_plan to authenticated;

-- NewLight's team: everything.
create policy "staff run services" on public.svc_client_services for all to authenticated using (private.is_admin_or_operator(auth.uid())) with check (private.is_admin_or_operator(auth.uid()));
create policy "staff run work" on public.svc_work_items for all to authenticated using (private.is_admin_or_operator(auth.uid())) with check (private.is_admin_or_operator(auth.uid()));
create policy "staff enter results" on public.svc_metrics for all to authenticated using (private.is_admin_or_operator(auth.uid())) with check (private.is_admin_or_operator(auth.uid()));
create policy "staff set plans" on public.svc_client_plan for all to authenticated using (private.is_admin_or_operator(auth.uid())) with check (private.is_admin_or_operator(auth.uid()));

-- The firm's own team: read only.
create policy "firm reads its services" on public.svc_client_services for select to authenticated using (private.firm_member(auth.uid(), client_id));
create policy "firm reads its work" on public.svc_work_items for select to authenticated using (client_visible and private.firm_member(auth.uid(), client_id));
create policy "firm reads its results" on public.svc_metrics for select to authenticated using (private.firm_member(auth.uid(), client_id));
create policy "firm reads its plan" on public.svc_client_plan for select to authenticated using (private.firm_member(auth.uid(), client_id));

-- A firm approves, or asks for changes on, work NewLight sent it. Salesmen viewing a demo can't.
-- p_client_id: the app adds the open firm's id to every call made inside a firm account; it must match the work's firm.
create or replace function public.svc_client_decide(p_item uuid, p_decision text, p_note text default null, p_client_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w svc_work_items; who text;
begin
  if p_decision not in ('approved', 'changes') then raise exception 'Decision must be approved or changes'; end if;
  select * into w from svc_work_items where id = p_item for update;
  if not found or not w.client_visible or (p_client_id is not null and p_client_id <> w.client_id) then raise exception 'Not found'; end if;
  if private.is_salesman(auth.uid()) or not private.firm_member(auth.uid(), w.client_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if w.approval_status is distinct from 'pending' then raise exception 'This is not waiting for approval'; end if;
  if p_decision = 'changes' and btrim(coalesce(p_note, '')) = '' then raise exception 'Say what should change'; end if;
  update svc_work_items set approval_status = p_decision, approval_note = nullif(btrim(coalesce(p_note, '')), ''),
    approved_at = case when p_decision = 'approved' then now() else null end, approved_by = auth.uid(),
    status = 'doing', updated_at = now()
  where id = p_item;
  select coalesce((select full_name from firm_team_members where client_id = w.client_id and user_id = auth.uid() limit 1), 'The client') into who;
  insert into notifications (client_id, recipient_user_id, type, title, message, linked_type, linked_id, is_read)
  values (null, null, case when p_decision = 'approved' then 'success' else 'warning' end,
    (select business_name from clients where id = w.client_id) || case when p_decision = 'approved' then ' approved: ' else ' asked for changes: ' end || w.title,
    who || case when p_decision = 'approved' then ' approved it.' else ' asked for changes: ' || btrim(p_note) end,
    'svc_work_item', w.id::text, false);
  insert into audit_logs (user_id, client_id, action, module, status, metadata)
  values (auth.uid(), w.client_id, 'service_' || p_decision, w.module, 'done', jsonb_build_object('item', w.id, 'title', w.title, 'note', p_note));
  return jsonb_build_object('ok', true, 'decision', p_decision);
end $$;
revoke all on function public.svc_client_decide(uuid, text, text, uuid) from public, anon;
grant execute on function public.svc_client_decide(uuid, text, text, uuid) to authenticated;
