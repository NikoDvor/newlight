-- 1) internal constant -> null
CREATE OR REPLACE FUNCTION public.nl_pool_claim_for(_rep uuid, _state text, _city text, _firm_type text, _count integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  f record; top record; n int := 0; new_id uuid;
  internal constant uuid := null;
  type_label text;
begin
  if not exists (select 1 from public.user_roles ur where ur.user_id = _rep and ur.role = 'marketing_staff') then raise exception 'That user is not a salesman'; end if;
  if _count is null or _count < 1 then return 0; end if;
  if _count > 500 then _count := 500; end if;
  for f in
    select * from public.nl_lead_pool_firms p
    where p.status = 'available'
      and not exists (select 1 from public.nl_dnc_numbers dn where dn.phone_normalized = public.nl_phone10(p.main_phone))
      and (_state is null or upper(p.state) = upper(_state))
      and (_city is null or upper(p.city) = upper(_city))
      and (_firm_type is null or _firm_type = 'any' or p.firm_type = _firm_type)
    order by (p.signal is not null) desc,
             (_rep = any(p.previous_owner_ids)) asc,
             case p.firm_type when 'ria' then 1 when 'ibd' then 2 when 'hybrid' then 3 when 'independent_advisor' then 4 else 5 end,
             p.recycle_count asc, p.created_at asc
    limit _count
    for update skip locked
  loop
    top := null;
    select * into top from public.nl_lead_pool_contacts c
      where c.firm_id = f.id and not c.do_not_call and not exists (select 1 from public.nl_dnc_numbers dn where dn.phone_normalized in (public.nl_phone10(c.mobile_phone), public.nl_phone10(c.landline_phone), public.nl_phone10(c.phone))) order by c.rank, c.created_at limit 1;
    type_label := public.nl_niche_label(f.firm_type);
    begin
      insert into public.nl_bdr_leads (user_id, client_id, business_name, owner_name, phone, front_desk_phone,
          owner_direct_phone, website, niche, city, state, crd, email, lead_source, list_name, pipeline_stage, pool_firm_id)
      values (_rep, internal, f.name, top.full_name, f.main_phone, f.main_phone,
          coalesce(top.mobile_phone, top.landline_phone, top.phone), f.website, type_label, f.city, upper(f.state), f.crd,
          coalesce(top.email, f.general_email), 'advizorpro', public.nl_list_name_for(_rep, f.city, f.state), 'cold', f.id)
      returning id into new_id;
    exception when unique_violation then
      begin
        insert into public.nl_bdr_leads (user_id, client_id, business_name, owner_name, website, niche, city, state, crd,
            email, lead_source, list_name, pipeline_stage, pool_firm_id, notes)
        values (_rep, internal, f.name, top.full_name, f.website, type_label, f.city, upper(f.state), f.crd,
            coalesce(top.email, f.general_email), 'advizorpro', public.nl_list_name_for(_rep, f.city, f.state), 'cold', f.id,
            'Phone shared with another lead — see Decision Makers for numbers.')
        returning id into new_id;
      exception when others then
        update public.nl_lead_pool_firms set status = 'disqualified', updated_at = now() where id = f.id;
        continue;
      end;
    end;
    update public.nl_lead_pool_firms
      set status = 'claimed', owner_rep_id = _rep, lead_id = new_id, claimed_at = now(),
          last_activity_at = now(), attempt_count = 0, updated_at = now()
      where id = f.id;
    n := n + 1;
  end loop;
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.nl_pool_claim_email_for(_rep uuid, _state text, _city text, _count integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare f record; k record; n int := 0; new_id uuid;
  internal constant uuid := null;
begin
  if _count is null or _count < 1 then return 0; end if;
  for f in
    select p.* from nl_lead_pool_firms p
    where p.status = 'available'
      and (_state is null or upper(p.state) = upper(_state))
      and (_city is null or upper(p.city) = upper(_city))
      and exists (select 1 from nl_lead_pool_contacts c where c.firm_id = p.id and not c.do_not_call and coalesce(c.email, '') <> ''
                  and not exists (select 1 from nl_email_optouts o where o.email = lower(c.email)))
    order by (p.signal is not null) desc, (_rep = any(p.previous_owner_ids)) asc,
             case p.firm_type when 'ria' then 1 when 'ibd' then 2 when 'hybrid' then 3 when 'independent_advisor' then 4 else 5 end,
             p.recycle_count asc, p.created_at asc
    limit _count
    for update skip locked
  loop
    select c.* into k from nl_lead_pool_contacts c
      where c.firm_id = f.id and not c.do_not_call and coalesce(c.email, '') <> ''
        and not exists (select 1 from nl_email_optouts o where o.email = lower(c.email))
      order by c.is_owner desc nulls last, c.rank, c.created_at limit 1;
    begin
      insert into nl_bdr_leads (user_id, client_id, business_name, owner_name, phone, front_desk_phone, owner_direct_phone, website,
          niche, city, state, crd, email, lead_source, list_name, pipeline_stage, pool_firm_id)
      values (_rep, internal, f.name, k.full_name, f.main_phone, f.main_phone, coalesce(k.mobile_phone, k.landline_phone, k.phone),
          f.website, nl_niche_label(f.firm_type), f.city, upper(f.state), f.crd, k.email, 'advizorpro',
          'Email · ' || coalesce(nullif(initcap(f.city), '') || ', ' || upper(f.state), 'AdvizorPro Pool'), 'cold', f.id)
      returning id into new_id;
    exception when unique_violation then
      begin
        insert into nl_bdr_leads (user_id, client_id, business_name, owner_name, website, niche, city, state, crd, email,
            lead_source, list_name, pipeline_stage, pool_firm_id, notes)
        values (_rep, internal, f.name, k.full_name, f.website, nl_niche_label(f.firm_type), f.city, upper(f.state), f.crd, k.email,
            'advizorpro', 'Email · ' || coalesce(nullif(initcap(f.city), '') || ', ' || upper(f.state), 'AdvizorPro Pool'), 'cold', f.id,
            'Phone shared with another lead — see Decision Makers for numbers.')
        returning id into new_id;
      exception when others then
        update nl_lead_pool_firms set status = 'disqualified', updated_at = now() where id = f.id;
        continue;
      end;
    end;
    update nl_lead_pool_firms set status = 'claimed', owner_rep_id = _rep, lead_id = new_id, claimed_at = now(),
      last_activity_at = now(), attempt_count = 0, updated_at = now() where id = f.id;
    insert into nl_email_leads (rep_user_id, lead_id, pool_firm_id, contact_id, firm_name, owner_name, owner_first, owner_email, website, city, state, youtube_status)
    values (_rep, new_id, f.id, k.id, f.name, k.full_name, coalesce(nl_first_name(k.first_name), nl_first_name(k.full_name)), lower(k.email),
            nullif(trim(f.website), ''), f.city, upper(f.state), 'pending');
    n := n + 1;
  end loop;
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.nl_text_book(_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare _uid uuid := auth.uid(); t nl_text_leads; f nl_lead_pool_firms; lid uuid; lc text; lt uuid;
  internal constant uuid := null;
begin
  select * into t from nl_text_leads where id = _id and rep_user_id = _uid;
  if not found then raise exception 'Not your lead'; end if;
  if t.lead_id is not null then return t.lead_id; end if;
  select case when s.channel = 'text' then 'text' else 'linkedin' end, s.template_id into lc, lt
    from nl_text_sends s where s.text_lead_id = _id and s.sent_at <= now() order by s.sent_at desc limit 1;
  if t.pool_firm_id is not null then select id into lid from nl_bdr_leads where user_id = _uid and pool_firm_id = t.pool_firm_id limit 1; end if;
  if lid is null and t.pool_firm_id is null then
    insert into nl_bdr_leads (user_id, client_id, business_name, owner_name, city, state, lead_source, list_name, pipeline_stage, notes)
    values (_uid, internal, t.firm_name, t.contact_name, t.city, upper(t.state), 'linkedin', 'LinkedIn import', 'cold', 'LinkedIn: ' || coalesce(t.linkedin_url, '')) returning id into lid;
  elsif lid is null then
    select * into f from nl_lead_pool_firms where id = t.pool_firm_id;
    begin
      insert into nl_bdr_leads (user_id, client_id, business_name, owner_name, phone, front_desk_phone, owner_direct_phone, website, niche, city, state, crd, lead_source, list_name, pipeline_stage, pool_firm_id)
      values (_uid, internal, f.name, t.contact_name, f.main_phone, f.main_phone, t.phone, f.website, nl_niche_label(f.firm_type), f.city, upper(f.state), f.crd, 'advizorpro',
              'Text · ' || coalesce(nullif(initcap(f.city), '') || ', ' || upper(f.state), 'Pool'), 'cold', f.id) returning id into lid;
    exception when unique_violation then
      insert into nl_bdr_leads (user_id, client_id, business_name, owner_name, website, niche, city, state, crd, lead_source, list_name, pipeline_stage, pool_firm_id, notes)
      values (_uid, internal, f.name, t.contact_name, f.website, nl_niche_label(f.firm_type), f.city, upper(f.state), f.crd, 'advizorpro',
              'Text · ' || coalesce(nullif(initcap(f.city), '') || ', ' || upper(f.state), 'Pool'), 'cold', f.id, 'Phone shared with another lead — from text outreach.') returning id into lid;
    end;
  end if;
  update nl_bdr_leads set outreach_channel = coalesce(lc, outreach_channel), outreach_template_id = coalesce(lt, outreach_template_id) where id = lid;
  update nl_text_leads set lead_id = lid, result = 'booked', outcome_at = now() where id = _id;
  if t.pool_firm_id is not null then
    update nl_bdr_leads set closed_out_at = now(), closed_out_reason = 'Booked by text outreach'
    where pool_firm_id = t.pool_firm_id and closed_out_at is null and id <> lid;
    update nl_text_leads set result = 'closed', outcome = 'Closed: booked on another lead', outcome_at = now()
    where pool_firm_id = t.pool_firm_id and id <> t.id and result is null;
  end if;
  return lid;
end $function$
;

-- 2) nl_release_rep_assets
CREATE OR REPLACE FUNCTION public.nl_release_rep_assets(p_rep uuid, p_to uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare released int := 0; moved int := 0; deals int := 0; firms int := 0; ids uuid[];
begin
  select coalesce(array_agg(id), '{}') into ids from nl_bdr_leads
   where user_id = p_rep and pool_firm_id is not null and coalesce(called, false) = false
     and crm_deal_id is null and callback_at is null and coalesce(pipeline_stage, 'cold') = 'cold';
  if array_length(ids, 1) > 0 then
    update nl_lead_pool_firms set status = 'available', owner_rep_id = null, lead_id = null, claimed_at = null,
           previous_owner_ids = case when p_rep = any(previous_owner_ids) then previous_owner_ids else previous_owner_ids || p_rep end, updated_at = now()
     where lead_id = any(ids);
    get diagnostics released = row_count;
    delete from nl_bdr_leads where id = any(ids);
  end if;
  if p_to is not null then
    update crm_deals set assigned_user = p_to where assigned_user = p_rep and (client_id is null or client_id = '00000000-0000-0000-0000-0000000000ff');
    get diagnostics deals = row_count;
    update nl_lead_pool_firms set owner_rep_id = p_to where owner_rep_id = p_rep;
    get diagnostics firms = row_count;
    update nl_bdr_leads set user_id = p_to where user_id = p_rep;
    get diagnostics moved = row_count;
  end if;
  return jsonb_build_object('released_to_pool', released, 'leads_reassigned', moved, 'deals_reassigned', deals, 'firms_reassigned', firms,
    'leads_left', (select count(*) from nl_bdr_leads where user_id = p_rep));
end $function$
;

-- 3) nl_paid_deals_without_sale
CREATE OR REPLACE FUNCTION public.nl_paid_deals_without_sale()
 RETURNS TABLE(deal_id uuid, deal_name text, setup_fee numeric, payment_plan boolean, assigned_user uuid, closer_hire_id uuid, closer_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select d.id, d.deal_name, d.initial_fee, d.payment_plan, d.assigned_user, h.id, h.full_name
  from crm_deals d
  left join nl_contractor_hires h on h.user_id = d.assigned_user
  where private.is_admin_or_operator(auth.uid())
    and (d.client_id is null or d.client_id = '00000000-0000-0000-0000-0000000000ff')
    and exists (select 1 from nl_billing_schedule b where b.deal_id = d.id and b.status = 'paid' and b.kind in ('setup','setup_installment_1','setup_installment_2','annual'))
    and not exists (select 1 from nl_commission_sales s where s.deal_id = d.id)
  order by d.updated_at desc;
$function$
;

-- 4) client_id nullable
alter table public.form_fields alter column client_id drop not null;
alter table public.nl_meeting_recordings alter column client_id drop not null;

-- 5) additive policies
drop policy if exists admin_owned_rows on public.form_fields;
create policy admin_owned_rows on public.form_fields for all to authenticated
  using (client_id is null and private.is_newlight_staff(auth.uid()))
  with check (client_id is null and private.is_newlight_staff(auth.uid()));

drop policy if exists admin_owned_select on public.nl_meeting_recordings;
create policy admin_owned_select on public.nl_meeting_recordings for select to authenticated
  using (client_id is null and (owner_user_id = auth.uid() or private.is_admin_or_operator(auth.uid())));

drop policy if exists admin_owned_update on public.nl_meeting_recordings;
create policy admin_owned_update on public.nl_meeting_recordings for update to authenticated
  using (client_id is null and (owner_user_id = auth.uid() or private.is_admin_or_operator(auth.uid())))
  with check (client_id is null and (owner_user_id = auth.uid() or private.is_admin_or_operator(auth.uid())));

drop policy if exists admin_owned_delete on public.nl_meeting_recordings;
create policy admin_owned_delete on public.nl_meeting_recordings for delete to authenticated
  using (client_id is null and private.is_admin_or_operator(auth.uid()));

drop policy if exists admin_owned_insert on public.nl_meeting_recordings;
create policy admin_owned_insert on public.nl_meeting_recordings for insert to authenticated
  with check (client_id is null and owner_user_id = auth.uid() and source = 'upload' and private.is_newlight_staff(auth.uid()));

drop policy if exists admin_recordings_read on storage.objects;
create policy admin_recordings_read on storage.objects for select to authenticated
  using (bucket_id = 'meeting-recordings' and (storage.foldername(name))[1] = 'admin' and ((storage.foldername(name))[2] = auth.uid()::text or private.is_admin_or_operator(auth.uid())));

drop policy if exists admin_recordings_upload on storage.objects;
create policy admin_recordings_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'meeting-recordings' and (storage.foldername(name))[1] = 'admin' and (storage.foldername(name))[2] = auth.uid()::text and private.is_newlight_staff(auth.uid()));

drop policy if exists admin_recordings_delete on storage.objects;
create policy admin_recordings_delete on storage.objects for delete to authenticated
  using (bucket_id = 'meeting-recordings' and (storage.foldername(name))[1] = 'admin' and private.is_admin_or_operator(auth.uid()));

-- 6) NewLight's own settings on agency_settings
alter table public.agency_settings
  add column if not exists revenue_target numeric,
  add column if not exists avg_deal_value numeric default 25000,
  add column if not exists timezone text default 'America/Los_Angeles';

update public.agency_settings a
   set revenue_target = c.revenue_target,
       avg_deal_value = coalesce(c.avg_deal_value, 25000),
       timezone = coalesce(c.timezone, 'America/Los_Angeles')
  from public.clients c
 where c.id = '00000000-0000-0000-0000-0000000000ff';

drop policy if exists agency_settings_staff_read on public.agency_settings;
create policy agency_settings_staff_read on public.agency_settings for select to authenticated
  using (private.is_newlight_staff(auth.uid()));
-- agency_settings_admin_update not created: existing policy "Admin/operator full access on agency_settings" (FOR ALL) already allows admin/operator updates.
