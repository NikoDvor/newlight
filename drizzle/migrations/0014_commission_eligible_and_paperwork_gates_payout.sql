-- Paperwork only gates getting PAID; per-salesman "earns commission" switch.

-- 1. Per-salesman switch (owner's salesman login earns no commission)
alter table public.employee_profiles
  add column commission_eligible boolean not null default true;

update public.employee_profiles
   set commission_eligible = false
 where user_id = 'dcced072-004d-43a0-a8dc-c055ceb7c0ad';

-- 2. Only admins may change commission_eligible, show_on_sales_board or daily_call_target
create or replace function public.nl_employee_profile_admin_fields_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.commission_eligible is distinct from old.commission_eligible
      or new.show_on_sales_board is distinct from old.show_on_sales_board
      or new.daily_call_target is distinct from old.daily_call_target)
     and auth.uid() is not null
     and not private.has_role(auth.uid(), 'admin'::app_role) then
    raise exception 'Only an admin can change this';
  end if;
  return new;
end $$;

revoke all on function public.nl_employee_profile_admin_fields_guard() from public, anon, authenticated;

create trigger nl_employee_profile_admin_fields_guard
  before update on public.employee_profiles
  for each row execute function public.nl_employee_profile_admin_fields_guard();

-- 3. Dialing is never blocked by paperwork; only an ended agreement blocks
create or replace function public.nl_contractor_sell_block_reason(p_uid uuid)
returns text language plpgsql stable security definer set search_path to 'public' as $function$
declare h public.nl_contractor_hires; em text;
begin
  if p_uid is null then return null; end if;
  select lower(email) into em from auth.users where id = p_uid;
  select * into h from nl_contractor_hires where user_id = p_uid or (user_id is null and lower(email) = em) order by created_at desc limit 1;
  if h.id is null then return null; end if;
  -- Paperwork never limits selling: a salesman can do everything before and after signing. Only an ended agreement blocks.
  if h.status = 'ended' then return 'Your agreement with NewLight has ended.'; end if;
  return null;
end $function$;

-- 4. Payouts need the countersigned agreement and all required documents signed
create or replace function public.nl_commission_record_payout(p_hire_id uuid, p_entry_ids uuid[], p_method text, p_sent_on date, p_reference text, p_note text default null)
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare h public.nl_contractor_hires; tot numeric; cnt int; pid uuid; missing int;
begin
  if not private.has_role(auth.uid(), 'admin'::app_role) then raise exception 'Admins only'; end if;
  select * into h from nl_contractor_hires where id = p_hire_id;
  if h.id is null then raise exception 'Rep not found'; end if;
  if h.w9_received_at is null then raise exception 'No W-9 on file for this rep yet. No W-9, no payout.'; end if;
  if h.countersigned_at is null then raise exception 'Their agreement isn''t countersigned yet. Countersign it in Contractor Paperwork before paying.'; end if;
  select count(*) into missing from nl_contractor_docs d
   where d.active and not d.after_countersign
     and d.version = (select max(version) from nl_contractor_docs x where x.slug = d.slug and x.active)
     and nl_contractor_doc_applies(d, h)
     and not exists (select 1 from nl_contractor_signatures g where g.hire_id = h.id and g.doc_slug = d.slug
                     and (d.renew_months is null or g.signed_at > now() - make_interval(months => d.renew_months)));
  if missing > 0 then raise exception 'They haven''t signed all their paperwork yet (% left). No signed agreement, no payout.', missing; end if;
  if length(trim(coalesce(p_reference, ''))) < 3 then raise exception 'Enter the wire confirmation or ACH trace number from your bank.'; end if;
  select count(*), coalesce(sum(amount), 0) into cnt, tot from nl_commission_entries
   where id = any(p_entry_ids) and hire_id = p_hire_id and status = 'earned' and payout_id is null and earned_on <= p_sent_on;
  if cnt <> coalesce(array_length(p_entry_ids, 1), 0) then raise exception 'Some lines are already paid, reversed, or their client money has not cleared yet. Refresh and try again.'; end if;
  if tot <= 0 then raise exception 'Nothing to pay: the selected lines add up to $% or less.', tot; end if;
  insert into nl_commission_payouts (hire_id, total, method, sent_on, bank_reference, note, created_by)
  values (p_hire_id, tot, p_method, p_sent_on, trim(p_reference), p_note, auth.uid()) returning id into pid;
  update nl_commission_entries set status = 'paid', payout_id = pid where id = any(p_entry_ids);
  return pid;
end $function$;

-- 5. No commission credit for people with the switch off
create or replace function public.nl_commission_credit_eligibility_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare h_user uuid; h_name text;
begin
  select user_id, full_name into h_user, h_name from nl_contractor_hires where id = new.hire_id;
  if h_user is not null and exists (
       select 1 from employee_profiles e where e.user_id = h_user and e.commission_eligible = false) then
    raise exception '% doesn''t earn commission (turned off on their salesman file).', h_name;
  end if;
  return new;
end $$;

revoke all on function public.nl_commission_credit_eligibility_guard() from public, anon, authenticated;

create trigger nl_commission_credit_eligibility_guard
  before insert on public.nl_commission_credits
  for each row execute function public.nl_commission_credit_eligibility_guard();