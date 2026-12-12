-- ============ 1. SECURITY ============
-- The stale-lead release is for the nightly job only; nobody signed in can run it.
revoke execute on function public.release_stale_bdr_leads(integer) from public, anon, authenticated;
grant execute on function public.release_stale_bdr_leads(integer) to service_role;

-- ============ 2. DO NOT CALL on Text / LinkedIn ============
alter table public.nl_text_leads add column if not exists dnc_at timestamptz;
comment on column public.nl_text_leads.dnc_at is 'Set when this contact or its number is on the Do Not Call list. Such rows leave the Text and LinkedIn tabs and refuse sends.';
create index if not exists nl_text_leads_phone10_idx on public.nl_text_leads (public.nl_phone10(phone)) where phone is not null;
create index if not exists nl_dnc_numbers_contact_idx on public.nl_dnc_numbers (contact_id) where contact_id is not null;

create or replace function public.nl_text_is_dnc(_phone text, _contact uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select (public.nl_phone10(_phone) is not null and exists (select 1 from nl_dnc_numbers d where d.phone_normalized = public.nl_phone10(_phone)))
      or (_contact is not null and (
            exists (select 1 from nl_lead_pool_contacts c where c.id = _contact and c.do_not_call)
         or exists (select 1 from nl_dnc_numbers d where d.contact_id = _contact)));
$$;
revoke execute on function public.nl_text_is_dnc(text, uuid) from public, anon, authenticated;
grant execute on function public.nl_text_is_dnc(text, uuid) to service_role;

-- New or re-pointed Text/LinkedIn rows are checked against the list as they are saved.
create or replace function public.nl_text_lead_dnc_stamp() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if public.nl_text_is_dnc(new.phone, new.contact_id) then new.dnc_at := coalesce(new.dnc_at, now());
  else new.dnc_at := null; end if;
  return new;
end $$;
drop trigger if exists nl_text_lead_dnc_stamp_trg on public.nl_text_leads;
create trigger nl_text_lead_dnc_stamp_trg before insert or update of phone, contact_id on public.nl_text_leads
  for each row execute function public.nl_text_lead_dnc_stamp();

-- Marking a number Do Not Call (Dialer, a "Stop" reply, an admin) takes it off Text and LinkedIn at once.
create or replace function public.nl_dnc_number_text_sync() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    if tg_op = 'INSERT' then
      update nl_text_leads t set dnc_at = now()
       where t.dnc_at is null
         and ((t.phone is not null and public.nl_phone10(t.phone) = new.phone_normalized)
           or (new.contact_id is not null and t.contact_id = new.contact_id));
    else
      update nl_text_leads t set dnc_at = null
       where t.dnc_at is not null
         and ((t.phone is not null and public.nl_phone10(t.phone) = old.phone_normalized)
           or (old.contact_id is not null and t.contact_id = old.contact_id))
         and not public.nl_text_is_dnc(t.phone, t.contact_id);
    end if;
  exception when others then
    raise warning 'nl_dnc_number_text_sync(%): %', tg_op, sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists nl_dnc_number_text_sync_trg on public.nl_dnc_numbers;
create trigger nl_dnc_number_text_sync_trg after insert or delete on public.nl_dnc_numbers
  for each row execute function public.nl_dnc_number_text_sync();

create or replace function public.nl_contact_dnc_text_sync() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    if new.do_not_call then
      update nl_text_leads t set dnc_at = now() where t.contact_id = new.id and t.dnc_at is null;
    else
      update nl_text_leads t set dnc_at = null
       where t.contact_id = new.id and t.dnc_at is not null and not public.nl_text_is_dnc(t.phone, t.contact_id);
    end if;
  exception when others then
    raise warning 'nl_contact_dnc_text_sync: %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists nl_contact_dnc_text_sync_trg on public.nl_lead_pool_contacts;
create trigger nl_contact_dnc_text_sync_trg after update of do_not_call on public.nl_lead_pool_contacts
  for each row when (new.do_not_call is distinct from old.do_not_call) execute function public.nl_contact_dnc_text_sync();

-- Rows already on the list.
update public.nl_text_leads t set dnc_at = now() where t.dnc_at is null and public.nl_text_is_dnc(t.phone, t.contact_id);

-- ============ 4. A paid NewLight deal can be marked won ============
-- The revenue auto-log belongs to client workspaces; a NewLight sales deal has no workspace to log against.
create or replace function public.auto_log_closed_won_revenue() returns trigger
language plpgsql security definer set search_path to 'public' as $$
BEGIN
  IF NEW.pipeline_stage = 'closed_won'
     AND (TG_OP = 'INSERT' OR OLD.pipeline_stage IS DISTINCT FROM NEW.pipeline_stage)
     AND COALESCE(NEW.revenue_auto_logged, false) = false
     AND COALESCE(NEW.deal_value, 0) > 0
     AND NEW.client_id IS NOT NULL THEN

    INSERT INTO public.financial_adjustments (client_id, type, amount, reason, created_at)
    VALUES (NEW.client_id, 'revenue', NEW.deal_value,
            'Auto-logged: deal closed won — ' || COALESCE(NEW.deal_name, 'Untitled deal'),
            now());

    NEW.revenue_auto_logged := true;
  END IF;
  RETURN NEW;
END $$;

-- ============ Functions with the new checks (1, 2) ============
CREATE OR REPLACE FUNCTION public.nl_text_send(_id uuid, _channel text, _when timestamp with time zone DEFAULT NULL::timestamp with time zone, _template uuid DEFAULT NULL::uuid, _body text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare _uid uuid := auth.uid(); t nl_text_leads; w timestamptz := coalesce(_when, now()); caps record; used int; cap int;
begin
  select * into t from nl_text_leads where id = _id and rep_user_id = _uid;
  if not found then raise exception 'Not your lead'; end if;
  if t.dnc_at is not null or nl_text_is_dnc(t.phone, t.contact_id) then raise exception 'This contact is on the Do Not Call list. No texts, LinkedIn messages or bookings from this page.'; end if;
  if _channel not in ('text','li_connect','li_message') then raise exception 'Bad channel'; end if;
  if t.result = 'closed' then raise exception 'This firm was already closed (won or lost) on another lead'; end if;
  if t.pool_firm_id is not null and exists (select 1 from nl_bdr_leads l join bdr_calendar_events e on e.lead_id = l.id where l.pool_firm_id = t.pool_firm_id and e.meeting_kind is not null and coalesce(e.attendance,'pending') in ('pending','attended')) then raise exception 'This firm already has a meeting booked'; end if;
  if t.result in ('stop','wrong_number') and _channel = 'text' then raise exception 'This lead asked to stop or has a wrong number'; end if;
  select * into caps from nl_text_caps(_uid);
  cap := case _channel when 'text' then caps.text_cap when 'li_connect' then caps.li_request_cap else caps.li_message_cap end;
  select count(*) into used from nl_text_sends s where s.rep_user_id = _uid and s.channel = _channel
    and (s.sent_at at time zone 'America/Los_Angeles')::date = (w at time zone 'America/Los_Angeles')::date;
  if used >= cap then raise exception 'Daily limit reached for that day (% a day)', cap; end if;
  insert into nl_text_sends (rep_user_id, text_lead_id, channel, template_id, body, sent_at) values (_uid, _id, _channel, _template, _body, w);
  if _channel = 'text' then
    update nl_text_leads set text_status = 'sent', text_sent_at = w, text_template_id = _template where id = _id;
  else
    update nl_text_leads set li_status = case _channel when 'li_connect' then 'requested' else 'sent' end, li_sent_at = w,
      li_accepted_at = case when _channel = 'li_message' then coalesce(li_accepted_at, w) else li_accepted_at end where id = _id;
  end if;
end $function$;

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
  if t.dnc_at is not null or nl_text_is_dnc(t.phone, t.contact_id) then raise exception 'This contact is on the Do Not Call list. No texts, LinkedIn messages or bookings from this page.'; end if;
  if t.lead_id is not null then return t.lead_id; end if;
  select case when s.channel = 'text' then 'text' else 'linkedin' end, s.template_id into lc, lt
    from nl_text_sends s where s.text_lead_id = _id and s.sent_at <= now() order by s.sent_at desc limit 1;
  if t.pool_firm_id is not null then select id into lid from nl_bdr_leads where user_id = _uid and pool_firm_id = t.pool_firm_id limit 1; end if;
  if lid is null and t.pool_firm_id is null then
    insert into nl_bdr_leads (user_id, client_id, business_name, owner_name, city, state, lead_source, list_name, pipeline_stage, notes)
    values (_uid, internal, t.firm_name, t.contact_name, t.city, upper(t.state), 'linkedin', 'LinkedIn import', 'cold', 'LinkedIn: ' || coalesce(t.linkedin_url, '')) returning id into lid;
  elsif lid is null then
    select * into f from nl_lead_pool_firms where id = t.pool_firm_id;
    if (f.owner_rep_id is not null and f.owner_rep_id <> _uid)
       or exists (select 1 from nl_bdr_leads o where o.pool_firm_id = t.pool_firm_id and o.user_id <> _uid and o.closed_out_at is null) then
      raise exception 'This firm is already another salesman''s lead. Ask an admin to reassign it.';
    end if;
    begin
      insert into nl_bdr_leads (user_id, client_id, business_name, owner_name, phone, front_desk_phone, owner_direct_phone, website, niche, city, state, crd, lead_source, list_name, pipeline_stage, pool_firm_id)
      values (_uid, internal, f.name, t.contact_name, f.main_phone, f.main_phone, t.phone, f.website, nl_niche_label(f.firm_type), f.city, upper(f.state), f.crd, 'advizorpro',
              'Text · ' || coalesce(nullif(initcap(f.city), '') || ', ' || upper(f.state), 'Pool'), 'cold', f.id) returning id into lid;
    exception when unique_violation then
      insert into nl_bdr_leads (user_id, client_id, business_name, owner_name, website, niche, city, state, crd, lead_source, list_name, pipeline_stage, pool_firm_id, notes)
      values (_uid, internal, f.name, t.contact_name, f.website, nl_niche_label(f.firm_type), f.city, upper(f.state), f.crd, 'advizorpro',
              'Text · ' || coalesce(nullif(initcap(f.city), '') || ', ' || upper(f.state), 'Pool'), 'cold', f.id, 'Phone shared with another lead — from text outreach.') returning id into lid;
    end;
    update nl_lead_pool_firms set status = 'claimed', owner_rep_id = _uid, lead_id = lid, claimed_at = now(), last_activity_at = now(), attempt_count = 0, updated_at = now()
     where id = f.id and status = 'available';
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
end $function$;

CREATE OR REPLACE FUNCTION public.nl_text_sync_lead(_lead_id uuid, _retire_others boolean DEFAULT true)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_lead nl_bdr_leads; v_firm nl_lead_pool_firms; v_id uuid; k record; v_phone text; v_li text; v_closed boolean;
begin
  select * into v_lead from nl_bdr_leads where id = _lead_id;
  if not found or v_lead.pool_firm_id is null then return null; end if;
  select * into v_firm from nl_lead_pool_firms where id = v_lead.pool_firm_id;
  if not found then return null; end if;

  -- One firm = one owner: anyone else's active rows for this firm leave their lists.
  if _retire_others then
    delete from nl_text_leads t
     where t.pool_firm_id = v_firm.id and t.rep_user_id <> v_lead.user_id and t.released_at is null and nl_text_lead_untouched(t);
    update nl_text_leads t set released_at = now(), lead_id = null
     where t.pool_firm_id = v_firm.id and t.rep_user_id <> v_lead.user_id and t.released_at is null;
  end if;

  -- Already has one: just link it.
  select t.id into v_id from nl_text_leads t
   where t.pool_firm_id = v_firm.id and t.rep_user_id = v_lead.user_id and t.released_at is null
   order by (t.lead_id is not distinct from _lead_id) desc, t.seq limit 1;
  if v_id is not null then
    update nl_text_leads set lead_id = _lead_id where id = v_id and lead_id is distinct from _lead_id;
    return v_id;
  end if;

  -- The same rep got the firm back: bring their history row back instead of starting over.
  if _retire_others then
    select t.id into v_id from nl_text_leads t
     where t.pool_firm_id = v_firm.id and t.rep_user_id = v_lead.user_id and t.released_at is not null
       and not exists (select 1 from nl_text_leads a where a.contact_id = t.contact_id and a.released_at is null)
     order by t.released_at desc limit 1;
    if v_id is not null then
      update nl_text_leads set released_at = null, lead_id = _lead_id where id = v_id;
      return v_id;
    end if;
  end if;

  -- Best contact: one with something usable, owner first, then rank (same order nl_text_pull used).
  select * into k from (
    select c.id, c.full_name, coalesce(nl_first_name(c.first_name), nl_first_name(c.full_name)) first_name,
           nl_contact_text_phone(c.mobile_phone, c.phone, c.landline_phone, v_firm.main_phone) tp,
           nullif(trim(c.linkedin_url), '') lu, c.is_owner, c.rank, c.created_at
    from nl_lead_pool_contacts c
    where c.firm_id = v_firm.id and not c.do_not_call
      and not exists (select 1 from nl_dnc_numbers d where d.contact_id = c.id)
      and not exists (select 1 from nl_text_leads t where t.contact_id = c.id and t.released_at is null)
  ) x
  order by (x.tp is not null or x.lu is not null) desc, x.is_owner desc nulls last, x.rank, x.created_at limit 1;
  if not found then return null; end if;
  v_phone := k.tp; v_li := k.lu;
  if v_phone is not null and exists (select 1 from nl_text_leads t where t.released_at is null and t.phone is not null and nl_phone10(t.phone) = nl_phone10(v_phone)) then
    v_phone := null;
  end if;
  if v_phone is null and v_li is null then return null; end if;

  v_closed := v_lead.closed_out_at is not null or v_lead.pipeline_stage = 'won'
    or exists (select 1 from bdr_call_outcomes o where o.lead_id = v_lead.id and o.outcome in ('Won','Lost'));

  insert into nl_text_leads (rep_user_id, contact_id, pool_firm_id, lead_id, firm_name, contact_name, first_name, phone, linkedin_url, city, state, aum, signal,
                             result, outcome, outcome_at)
  values (v_lead.user_id, k.id, v_firm.id, _lead_id, v_firm.name, k.full_name, k.first_name, v_phone, v_li, v_firm.city, upper(v_firm.state), v_firm.aum, v_firm.signal,
          case when v_closed then 'closed' end, case when v_closed then 'Closed in Dialer' end, case when v_closed then now() end)
  returning id into v_id;
  return v_id;
exception when unique_violation then
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public.nl_commission_sync_sale(p_sale_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s record; b record; n int := 0; inst int;
begin
  -- Cron, triggers and the billing service have no signed-in user; a signed-in caller must be an admin or own the deal.
  select * into s from nl_commission_sales where id = p_sale_id;
  if s is null or s.deal_id is null then return 0; end if;
  if auth.uid() is not null and not private.is_admin_or_operator(auth.uid())
     and not exists (select 1 from crm_deals d where d.id = s.deal_id and d.assigned_user = auth.uid()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  for b in select * from nl_billing_schedule where deal_id = s.deal_id and status = 'paid'
             and kind in ('setup','setup_installment_1','setup_installment_2','annual') order by due_date loop
    inst := case when b.kind = 'setup_installment_2' then 2 else 1 end;
    if not exists (select 1 from nl_commission_client_payments where billing_schedule_id = b.id or (sale_id = s.id and installment_no = inst)) then
      insert into nl_commission_client_payments (sale_id, installment_no, amount, method, received_on, cleared_on, bank_reference, billing_schedule_id)
      values (s.id, inst, coalesce(b.amount, s.setup_fee / s.installments), case when b.method = 'wire' then 'wire' else 'stripe' end,
              coalesce(b.paid_at, now())::date, coalesce(b.paid_at, now())::date, b.wire_reference, b.id);
      n := n + 1;
    end if;
  end loop;
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.nl_contractor_refresh_status(p_hire_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare h public.nl_contractor_hires; remaining int; st text;
begin
  select * into h from nl_contractor_hires where id = p_hire_id;
  -- A signed-in caller must be an admin or the contractor this record belongs to.
  if auth.uid() is not null and not private.is_admin_or_operator(auth.uid()) and h.user_id is distinct from auth.uid() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if h.id is null or h.status = 'ended' then return h.status; end if;
  select count(*) into remaining from nl_contractor_docs d
   where d.active and d.version = (select max(version) from nl_contractor_docs x where x.slug = d.slug and x.active)
     and nl_contractor_doc_applies(d, h)
     and not exists (select 1 from nl_contractor_signatures g where g.hire_id = h.id and g.doc_slug = d.slug
                     and (d.renew_months is null or g.signed_at > now() - make_interval(months => d.renew_months)));
  st := case when remaining > 0 then 'invited' when h.w9_received_at is null then 'signed' else 'active' end;
  if st <> h.status then update nl_contractor_hires set status = st, updated_at = now() where id = h.id; end if;
  return st;
end $function$;
