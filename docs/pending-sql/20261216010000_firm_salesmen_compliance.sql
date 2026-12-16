-- Firm accounts, phase 3 (Dec 16 2026): salesmen see only their own rows (database-enforced), salesmen claim
-- leads from the firm pool, the Compliance Center's settings and approval queue fields.

-- ── Who is a firm salesperson (Positions & Access, or an older firm_reps seat) ──
create or replace function private.firm_position(_user_id uuid, _client_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select m.position from public.firm_team_members m
  where m.client_id = _client_id and m.status <> 'removed'
    and (m.user_id = _user_id or lower(m.email) = lower((select u.email from auth.users u where u.id = _user_id)))
  order by (m.user_id = _user_id) desc limit 1
$$;
create or replace function private.firm_is_salesperson(_user_id uuid, _client_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(private.firm_position(_user_id, _client_id) ~* '(sales rep|writing agent|producer|booker|assistant)', false)
    or private.is_firm_rep(_user_id, _client_id)
$$;
revoke all on function private.firm_position(uuid, uuid) from public, anon;
revoke all on function private.firm_is_salesperson(uuid, uuid) from public, anon;
grant execute on function private.firm_position(uuid, uuid) to authenticated;
grant execute on function private.firm_is_salesperson(uuid, uuid) to authenticated;

-- ── Salespeople: only their own rows (restrictive: applies on top of "firm access") ──
do $$
declare r record;
begin
  for r in select * from (values
    ('firm_nl_bdr_leads', 'user_id = auth.uid()'),
    ('firm_bdr_calendar_events', 'user_id = auth.uid()'),
    ('firm_bdr_calendars', 'user_id = auth.uid()'),
    ('firm_bdr_meeting_outcomes', 'rep_user_id = auth.uid() or exists (select 1 from public.firm_nl_bdr_leads l where l.id = lead_id and l.user_id = auth.uid())'),
    ('firm_bdr_call_outcomes', 'bdr_user_id = auth.uid()'),
    ('firm_nl_bdr_dial_log', 'bdr_user_id = auth.uid()'),
    ('firm_nl_bdr_objections', 'user_id = auth.uid()'),
    ('firm_bdr_meeting_attendees', 'exists (select 1 from public.firm_nl_bdr_leads l where l.id = lead_id and l.user_id = auth.uid()) or exists (select 1 from public.firm_bdr_calendar_events e where e.id = event_id and e.user_id = auth.uid())'),
    ('firm_nl_discovery_numbers', 'exists (select 1 from public.firm_nl_bdr_leads l where l.id = lead_id and l.user_id = auth.uid())'),
    ('firm_crm_deals', 'exists (select 1 from public.firm_nl_bdr_leads l where l.crm_deal_id = firm_crm_deals.id and l.user_id = auth.uid())'),
    ('firm_crm_tasks', 'assigned_user = auth.uid() or created_by = auth.uid()'),
    ('firm_sales_rep_days_off', 'user_id = auth.uid()'),
    ('firm_lead_pool', 'assigned_to = auth.uid() or (assigned_to is null and status = ''new'')'),
    ('firm_households', 'advisor_user_id = auth.uid() or created_by = auth.uid()')
  ) as t(tbl, own)
  loop
    execute format('drop policy if exists "salesperson own rows" on public.%I', r.tbl);
    execute format('create policy "salesperson own rows" on public.%I as restrictive for all to authenticated
      using (not private.firm_is_salesperson(auth.uid(), client_id) or (%s))
      with check (not private.firm_is_salesperson(auth.uid(), client_id) or (%s))', r.tbl, r.own, r.own);
  end loop;
end $$;

-- ── Claim leads from the firm pool into the working list (firm_nl_bdr_leads) ──
create or replace function public.firm_claim_leads(p_client_id uuid, p_count int default 25, p_state text default null, p_city text default null, p_rep uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  _uid uuid := auth.uid();
  _rep uuid := coalesce(p_rep, auth.uid());
  _n int := 0;
  r record;
begin
  if _uid is null then raise exception 'Not signed in'; end if;
  if not (private.is_admin_or_operator(_uid) or private.user_has_client_access(_uid, p_client_id)) then raise exception 'Not allowed'; end if;
  -- Only managers may hand leads to someone else.
  if _rep <> _uid and not (private.is_admin_or_operator(_uid) or private.firm_can_manage_team(_uid, p_client_id)) then raise exception 'Not allowed'; end if;
  for r in
    select p.* from public.firm_lead_pool p
    where p.client_id = p_client_id and p.assigned_to is null and p.status = 'new'
      and (p_state is null or upper(p.state) = upper(p_state))
      and (p_city is null or lower(p.city) = lower(p_city))
      and not coalesce(p.medicare_flag, false)
      and (p.phone_normalized is null or not exists (select 1 from public.firm_dnc d where d.client_id = p_client_id and d.phone_normalized = right(p.phone_normalized, 10)))
    order by p.created_at
    limit greatest(1, least(coalesce(p_count, 25), 500))
    for update skip locked
  loop
    insert into public.firm_nl_bdr_leads (client_id, user_id, business_name, owner_name, phone, phone_normalized, email, city, state, street_address, lead_source, list_name, status, notes)
    values (p_client_id, _rep, coalesce(nullif(r.business_name, ''), nullif(r.contact_name, ''), 'Lead'), r.contact_name, r.phone,
            case when length(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g')) >= 10 then right(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g'), 10) end,
            r.email, r.city, r.state, r.address, 'pool:' || coalesce(r.source, 'import'), r.source, 'new_lead', r.title)
    on conflict do nothing;
    if found then
      update public.firm_lead_pool set assigned_to = _rep, status = 'working', updated_at = now() where id = r.id;
      _n := _n + 1;
    end if;
  end loop;
  return _n;
end $$;
revoke all on function public.firm_claim_leads(uuid, int, text, text, uuid) from public, anon;
grant execute on function public.firm_claim_leads(uuid, int, text, text, uuid) to authenticated;

-- ── Compliance Center ──
create table if not exists public.firm_compliance_settings (
  client_id uuid primary key references public.clients(id) on delete cascade,
  two_step_approval boolean not null default false,
  disclosures jsonb not null default '[]'::jsonb,
  calling_start text not null default '08:00',
  calling_end text not null default '21:00',
  a2p_status text,
  review_policy text,
  review_sites text[] not null default '{}',
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.firm_compliance_settings enable row level security;
drop policy if exists "firm access" on public.firm_compliance_settings;
create policy "firm access" on public.firm_compliance_settings for all to authenticated
  using (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))
  with check (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.firm_can_manage_team(auth.uid(), client_id)
    or private.firm_position(auth.uid(), client_id) ~* '(compliance|cco|supervising)'));
revoke all on public.firm_compliance_settings from anon;
grant select, insert, update on public.firm_compliance_settings to authenticated;

alter table public.firm_marketing_approvals add column if not exists content text;
alter table public.firm_marketing_approvals add column if not exists kind text not null default 'content';
alter table public.firm_marketing_approvals add column if not exists in_library boolean not null default false;
alter table public.firm_marketing_approvals add column if not exists expires_at date;
alter table public.firm_marketing_approvals add column if not exists decision_note text;

-- Salespeople: submit drafts and read the approved library; never approve.
drop policy if exists "salesperson approvals" on public.firm_marketing_approvals;
create policy "salesperson approvals" on public.firm_marketing_approvals as restrictive for all to authenticated
  using (not private.firm_is_salesperson(auth.uid(), client_id) or status = 'approved' or created_by = auth.uid())
  with check (not private.firm_is_salesperson(auth.uid(), client_id) or (created_by = auth.uid() and status in ('draft', 'in_review')));
-- Only compliance, owners/operations or NewLight may approve.
create or replace function public.firm_approval_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('approved', 'rejected', 'changes_requested', 'published') and new.status is distinct from old.status
     and not (private.is_admin_or_operator(auth.uid()) or private.firm_can_manage_team(auth.uid(), new.client_id)
              or coalesce(private.firm_position(auth.uid(), new.client_id) ~* '(compliance|cco|supervising)', false)) then
    raise exception 'Only compliance can decide on submissions';
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.firm_approval_guard() from public, anon, authenticated;
drop trigger if exists firm_approval_guard on public.firm_marketing_approvals;
create trigger firm_approval_guard before update on public.firm_marketing_approvals for each row execute function public.firm_approval_guard();
