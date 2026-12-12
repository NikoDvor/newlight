create or replace function public.nl_closer_commission_on_paid() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  d public.crm_deals;
  k text;
  amt numeric;
  nm text;
  uid uuid;
begin
  begin
    select * into d from public.crm_deals where id = new.deal_id;
    if not found then return new; end if;

    if new.kind in ('setup', 'setup_installment_1')
       or (new.kind = 'annual' and not exists (select 1 from public.nl_billing_schedule s
             where s.deal_id = new.deal_id and s.kind in ('setup', 'setup_installment_1') and s.status <> 'cancelled')) then
      k := 'setup';
      if exists (select 1 from public.nl_closer_commission_owed o where o.deal_id = d.id and o.kind = 'setup') then return new; end if;
    elsif new.kind = 'monthly' then
      -- Monthly commission only while the ongoing plan is the retainer and the client is active.
      if coalesce(d.pricing_model, 'retainer') = 'commission' or d.work_paused_at is not null then return new; end if;
      if d.provisioned_client_id is not null and exists (select 1 from public.clients c where c.id = d.provisioned_client_id
            and (c.former_client_at is not null or c.billing_paused_at is not null or coalesce(c.status, 'active') <> 'active')) then return new; end if;
      k := 'monthly';
    else
      return new;
    end if;

    uid := coalesce(d.closer_user_id, d.assigned_user);
    nm := coalesce(nullif(btrim(d.closer_name), ''), (select e.full_name from public.employee_profiles e where e.user_id = uid limit 1));
    if nm is null and uid is null then return new; end if;  -- no salesman on this deal

    select case k when 'setup' then t.setup_amount else t.monthly_amount end into amt
      from public.nl_closer_commission_terms t where t.deal_id = d.id;
    if amt = 0 then return new; end if;  -- 0 typed in = no commission of this kind

    insert into public.nl_closer_commission_owed
      (deal_id, schedule_id, kind, amount, salesman_user_id, salesman_name, client_name, payment_label, payment_amount, payment_received_on)
    values (d.id, new.id, k, amt, uid, nm,
      coalesce((select c.business_name from public.clients c where c.id = d.provisioned_client_id), d.deal_name),
      new.label || coalesce(' (' || new.covers || ')', ''), new.amount,
      (coalesce(new.paid_at, now()) at time zone 'America/Los_Angeles')::date)
    on conflict (schedule_id) do nothing;
  exception when others then
    raise warning 'nl_closer_commission_on_paid: %', sqlerrm;
  end;
  return new;
end $$;