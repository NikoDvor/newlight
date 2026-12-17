-- Form 4 finishing pieces (Dec 17 2026).
-- 1. admin_activate_firm: every Form 4 save in one transaction (all or nothing).
-- 2. prospect_demo_list: the prospect demo accounts with their lead's status, for organizing.
-- 3. admin_delete_prospect_demos: permanently delete demo accounts nobody needs.
-- 4. firm_activation_status: the live checks behind Form 4's activation-meeting run sheet.

-- 1 ---------------------------------------------------------------------------------------------------------------
-- p = { client: {business_name, legal_business_name, firm_type, service_package, active_steps, is_demo, owner_name,
--        owner_email, owner_phone, website_url, primary_location, has_sales_team},
--       sales: bool, templates: [{kind, content}], playbook: jsonb|null, objections: jsonb|null,
--       forms: [{kind, title, intro, fields, slug}], waiting: [text], team: [{full_name, email, position, license, states}],
--       clear_demo: bool, draft: {form_data, current_step} }
create or replace function public.admin_activate_firm(p_client_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c jsonb := p->'client'; r jsonb; cleared jsonb := null; added int := 0; draft_id uuid;
begin
  if not private.is_admin_or_operator(auth.uid()) then raise exception 'Admins only' using errcode = '42501'; end if;
  if not exists (select 1 from clients where id = p_client_id) then raise exception 'Firm not found'; end if;

  -- A paid prospect's Form 1 demo: remove the sample data before it becomes their account.
  if coalesce((p->>'clear_demo')::boolean, false)
     and exists (select 1 from clients where id = p_client_id and is_demo and onboarding_stage = 'prospect_demo') then
    cleared := public.admin_clear_prospect_demo(p_client_id);
  end if;

  update clients set
    business_name = coalesce(nullif(c->>'business_name', ''), business_name),
    legal_business_name = nullif(c->>'legal_business_name', ''),
    firm_type = c->>'firm_type',
    service_package = c->>'service_package',
    active_steps = array(select jsonb_array_elements_text(coalesce(c->'active_steps', '[]'))::smallint),
    is_demo = coalesce((c->>'is_demo')::boolean, false),
    owner_name = nullif(c->>'owner_name', ''), owner_email = nullif(c->>'owner_email', ''), owner_phone = nullif(c->>'owner_phone', ''),
    website_url = nullif(c->>'website_url', ''), primary_location = nullif(c->>'primary_location', ''),
    has_sales_team = coalesce((c->>'has_sales_team')::boolean, false),
    status = 'active',
    onboarding_stage = case when onboarding_stage = 'prospect_demo' and not coalesce((c->>'is_demo')::boolean, false) then 'activated' else onboarding_stage end
  where id = p_client_id;

  if coalesce((p->>'sales')::boolean, false) then
    for r in select * from jsonb_array_elements(coalesce(p->'templates', '[]')) loop
      insert into firm_templates (client_id, kind, content, updated_by, updated_at) values (p_client_id, r->>'kind', r->'content', auth.uid(), now())
      on conflict (client_id, kind) do update set content = excluded.content, updated_by = excluded.updated_by, updated_at = now();
    end loop;
    if p->'playbook' is not null and jsonb_typeof(p->'playbook') = 'object' then
      insert into firm_templates (client_id, kind, content, updated_by, updated_at) values (p_client_id, 'playbook', p->'playbook', auth.uid(), now())
      on conflict (client_id, kind) do update set content = excluded.content, updated_by = excluded.updated_by, updated_at = now();
      insert into firm_templates (client_id, kind, content, updated_by, updated_at) values (p_client_id, 'objections', coalesce(p->'objections', '[]'), auth.uid(), now())
      on conflict (client_id, kind) do update set content = excluded.content, updated_by = excluded.updated_by, updated_at = now();
    end if;
    for r in select * from jsonb_array_elements(coalesce(p->'forms', '[]')) loop
      insert into firm_forms (client_id, kind, title, intro, fields, slug, updated_by, updated_at)
      values (p_client_id, r->>'kind', r->>'title', r->>'intro', r->'fields', r->>'slug', auth.uid(), now())
      on conflict (client_id, kind) do update set title = excluded.title, intro = excluded.intro, fields = excluded.fields, updated_by = excluded.updated_by, updated_at = now();
    end loop;
  end if;

  delete from firm_monitor_items where client_id = p_client_id and kind = 'setup' and status = 'open';
  insert into firm_monitor_items (client_id, kind, title)
  select p_client_id, 'setup', t from jsonb_array_elements_text(coalesce(p->'waiting', '[]')) t where btrim(t) <> '';

  insert into firm_team_members (client_id, full_name, email, position, license, states, status)
  select distinct on (lower(btrim(m->>'email'))) p_client_id, nullif(btrim(m->>'full_name'), ''), lower(btrim(m->>'email')), m->>'position', nullif(m->>'license', ''), nullif(m->>'states', ''), 'added'
  from jsonb_array_elements(coalesce(p->'team', '[]')) m
  where btrim(coalesce(m->>'email', '')) ~ '^\S+@\S+\.\S+$'
    and not exists (select 1 from firm_team_members t where t.client_id = p_client_id and lower(t.email) = lower(btrim(m->>'email')));
  get diagnostics added = row_count;

  select id into draft_id from activation_drafts where client_id = p_client_id and draft_name = 'firm-form-4' order by created_at desc limit 1;
  if draft_id is null then
    insert into activation_drafts (client_id, draft_name, form_data, draft_status, current_step, created_by)
    values (p_client_id, 'firm-form-4', p->'draft'->'form_data', 'activated', (p->'draft'->>'current_step')::int, auth.uid());
  else
    update activation_drafts set form_data = p->'draft'->'form_data', draft_status = 'activated', current_step = (p->'draft'->>'current_step')::int, updated_at = now() where id = draft_id;
  end if;

  insert into audit_logs (user_id, client_id, action, module, status, metadata)
  values (auth.uid(), p_client_id, 'firm_activated', 'firm_activation', 'done', jsonb_build_object('team_added', added, 'cleared_demo', cleared is not null));
  return jsonb_build_object('team_added', added, 'cleared', cleared);
end $$;
revoke all on function public.admin_activate_firm(uuid, jsonb) from public, anon;
grant execute on function public.admin_activate_firm(uuid, jsonb) to authenticated;

-- 2 ---------------------------------------------------------------------------------------------------------------
-- Admins see every prospect demo; a salesman sees his own (same rule as viewing them).
create or replace function public.prospect_demo_list()
returns table (client_id uuid, business_name text, firm_type text, created_at timestamptz, lead_id uuid, rep_id uuid, rep_name text,
               lead_state text, released boolean, next_meeting timestamptz, last_meeting timestamptz, paid boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.business_name, c.firm_type, c.created_at, l.id, l.user_id,
         (select e.full_name from employee_profiles e where e.user_id = l.user_id limit 1),
         case when l.id is null then 'none' else public.nl_lead_sales_state(l.id) end,
         coalesce(l.released_at is not null, true),
         (select min(ev.starts_at) from bdr_calendar_events ev where ev.lead_id = l.id and ev.starts_at > now()),
         (select max(ev.starts_at) from bdr_calendar_events ev where ev.lead_id = l.id and ev.starts_at <= now()),
         exists (select 1 from crm_deals d where d.provisioned_client_id = c.id and (d.paid_signed_at is not null or d.pay_sign_status = 'paid_signed'))
  from clients c
  left join lateral (select * from nl_bdr_leads x where x.provisioned_client_id = c.id order by x.released_at nulls first limit 1) l on true
  where c.is_demo and c.onboarding_stage = 'prospect_demo' and coalesce(c.status, '') <> 'archived'
    and (private.is_admin_or_operator(auth.uid()) or c.id = any(private.salesman_demo_ids(auth.uid())))
  order by c.created_at desc
$$;
revoke all on function public.prospect_demo_list() from public, anon;
grant execute on function public.prospect_demo_list() to authenticated;

-- 3 ---------------------------------------------------------------------------------------------------------------
-- Deletes prospect demo accounts and everything in them. Never a paid one, never anything that isn't a prospect demo.
-- The lead and its history stay; it just loses the link (a new Form 1 booking would build a fresh demo).
-- Returns the stored file paths for the caller to remove through the storage API.
create or replace function public.admin_delete_prospect_demos(p_client_ids uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare ids uuid[]; paths text[]; n int;
begin
  if not private.is_admin_or_operator(auth.uid()) then raise exception 'Admins only' using errcode = '42501'; end if;
  select coalesce(array_agg(c.id), '{}') into ids from clients c
  where c.id = any(p_client_ids) and c.is_demo and c.onboarding_stage = 'prospect_demo'
    and not exists (select 1 from crm_deals d where (d.provisioned_client_id = c.id and (d.paid_signed_at is not null or d.pay_sign_status = 'paid_signed')) or d.client_id = c.id);
  if cardinality(ids) = 0 then return jsonb_build_object('deleted', 0, 'paths', '[]'::jsonb); end if;
  select coalesce(array_agg(storage_path) filter (where storage_path is not null), '{}') into paths from firm_vault_items where client_id = any(ids);
  update nl_bdr_leads set provisioned_client_id = null where provisioned_client_id = any(ids);
  update firm_nl_bdr_leads set provisioned_client_id = null where provisioned_client_id = any(ids);
  update crm_deals set provisioned_client_id = null where provisioned_client_id = any(ids);
  insert into audit_logs (user_id, client_id, action, module, status, metadata)
  select auth.uid(), null, 'prospect_demo_deleted', 'firm_workspaces', 'done', jsonb_build_object('client_id', i, 'name', (select business_name from clients where id = i)) from unnest(ids) i;
  delete from clients where id = any(ids);
  get diagnostics n = row_count;
  return jsonb_build_object('deleted', n, 'paths', to_jsonb(paths));
end $$;
revoke all on function public.admin_delete_prospect_demos(uuid[]) from public, anon;
grant execute on function public.admin_delete_prospect_demos(uuid[]) to authenticated;

-- 4 ---------------------------------------------------------------------------------------------------------------
-- What's already done in a firm account, for the activation-meeting run sheet (refreshed live during the meeting).
create or replace function public.firm_activation_status(p_client_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not private.is_admin_or_operator(auth.uid()) then null else jsonb_build_object(
    'owner_invited', exists (select 1 from firm_team_members t join clients c on c.id = t.client_id where t.client_id = p_client_id and lower(t.email) = lower(c.owner_email) and t.status in ('invited', 'active')),
    'owner_signed_in', exists (select 1 from firm_team_members t join clients c on c.id = t.client_id join auth.users u on u.id = t.user_id
                               where t.client_id = p_client_id and lower(t.email) = lower(c.owner_email) and u.last_sign_in_at is not null),
    'team_total', (select count(*) from firm_team_members where client_id = p_client_id and status <> 'removed'),
    'team_invited', (select count(*) from firm_team_members where client_id = p_client_id and status in ('invited', 'active')),
    'team_signed_in', (select count(*) from firm_team_members t join auth.users u on u.id = t.user_id where t.client_id = p_client_id and u.last_sign_in_at is not null),
    'households', (select count(*) from firm_households where client_id = p_client_id and coalesce(external_source, '') <> 'demo'),
    'documents', (select count(*) from firm_vault_items where client_id = p_client_id),
    'calendars', (select count(*) from firm_bdr_calendars where client_id = p_client_id and not coalesce(is_template, false)),
    'setup_open', (select count(*) from firm_monitor_items where client_id = p_client_id and kind = 'setup' and status = 'open'),
    'setup_done', (select count(*) from firm_monitor_items where client_id = p_client_id and kind = 'setup' and status = 'done'),
    'owner_calendar', exists (select 1 from firm_bdr_calendars k join firm_team_members t on t.user_id = k.user_id and t.client_id = k.client_id join clients c on c.id = k.client_id
                              where k.client_id = p_client_id and not coalesce(k.is_template, false) and k.booking_slug is not null and lower(t.email) = lower(c.owner_email)),
    'branded', exists (select 1 from client_branding b where b.client_id = p_client_id and (b.logo_url is not null or b.dashboard_logo_url is not null or b.accent_color is not null)),
    'approved_wording', (select count(*) from firm_marketing_approvals where client_id = p_client_id and status = 'approved' and in_library),
    'registry_ok', exists (select 1 from firm_compliance_settings s where s.client_id = p_client_id and (s.calls_businesses_only or s.dnc_registry_checked_on >= current_date - 31)),
    'a2p_status', (select a2p_status from firm_compliance_settings where client_id = p_client_id limit 1),
    'leads', (select count(*) from firm_lead_pool where client_id = p_client_id) + (select count(*) from firm_nl_bdr_leads where client_id = p_client_id)
  ) end
$$;
revoke all on function public.firm_activation_status(uuid) from public, anon;
grant execute on function public.firm_activation_status(uuid) to authenticated;

-- 5 ---------------------------------------------------------------------------------------------------------------
-- Booked prospects with no demo account yet (booked before Dec 17 2026, when demos started): a current lead with an
-- upcoming meeting whose linked account is missing or an old-style workspace. Admins see all; a salesman his own.
create or replace function public.leads_needing_demo()
returns table (lead_id uuid, business_name text, rep_id uuid, rep_name text, next_meeting timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.business_name, l.user_id, (select e.full_name from employee_profiles e where e.user_id = l.user_id limit 1), m.next_meeting
  from nl_bdr_leads l
  join lateral (select min(ev.starts_at) next_meeting from bdr_calendar_events ev where ev.lead_id = l.id and ev.starts_at > now()) m on m.next_meeting is not null
  left join clients c on c.id = l.provisioned_client_id
  where l.released_at is null
    and (c.id is null or c.firm_type is null or c.status = 'archived')
    and (private.is_admin_or_operator(auth.uid()) or l.user_id = auth.uid())
  order by m.next_meeting
$$;
revoke all on function public.leads_needing_demo() from public, anon;
grant execute on function public.leads_needing_demo() to authenticated;
