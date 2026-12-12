alter table public.crm_deals add column if not exists closer_user_id uuid, add column if not exists closer_name text;

create table public.nl_closer_commission_terms (
  deal_id uuid primary key references public.crm_deals(id) on delete cascade,
  setup_amount numeric(12,2),
  monthly_amount numeric(12,2),
  updated_by uuid,
  updated_at timestamptz not null default now()
);

create table public.nl_closer_commission_owed (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.crm_deals(id) on delete cascade,
  schedule_id uuid unique references public.nl_billing_schedule(id) on delete set null,
  kind text not null check (kind in ('setup','monthly')),
  amount numeric(12,2),
  status text not null default 'owed' check (status in ('owed','paid')),
  salesman_user_id uuid,
  salesman_name text,
  client_name text,
  payment_label text,
  payment_amount numeric(12,2),
  payment_received_on date,
  paid_on date,
  paid_note text,
  paid_by uuid,
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index nl_closer_commission_owed_deal_idx on public.nl_closer_commission_owed (deal_id, created_at desc);
create index nl_closer_commission_owed_status_idx on public.nl_closer_commission_owed (status, created_at);

alter table public.nl_closer_commission_terms enable row level security;
alter table public.nl_closer_commission_owed enable row level security;
revoke all on public.nl_closer_commission_terms, public.nl_closer_commission_owed from anon, public;
grant select, insert, update, delete on public.nl_closer_commission_terms, public.nl_closer_commission_owed to authenticated;
grant all on public.nl_closer_commission_terms, public.nl_closer_commission_owed to service_role;

create policy "closer commission terms admin" on public.nl_closer_commission_terms for all to authenticated
  using ((select private.has_role((select auth.uid()), 'admin'::app_role)))
  with check ((select private.has_role((select auth.uid()), 'admin'::app_role)));
create policy "closer commission owed admin" on public.nl_closer_commission_owed for all to authenticated
  using ((select private.has_role((select auth.uid()), 'admin'::app_role)))
  with check ((select private.has_role((select auth.uid()), 'admin'::app_role)));

-- A client payment was received: add the commission line owed to the salesman. Never blocks the payment.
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
      coalesce((select c.name from public.clients c where c.id = d.provisioned_client_id), d.deal_name),
      new.label || coalesce(' (' || new.covers || ')', ''), new.amount,
      (coalesce(new.paid_at, now()) at time zone 'America/Los_Angeles')::date)
    on conflict (schedule_id) do nothing;
  exception when others then
    raise warning 'nl_closer_commission_on_paid: %', sqlerrm;
  end;
  return new;
end $$;
revoke all on function public.nl_closer_commission_on_paid() from public, anon, authenticated;

create trigger nl_closer_commission_paid_au after update of status on public.nl_billing_schedule
  for each row when (new.status = 'paid' and old.status is distinct from 'paid')
  execute function public.nl_closer_commission_on_paid();

-- Admin typed in an amount: fill the owed lines that were waiting for it.
create or replace function public.nl_closer_commission_fill_blanks() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.setup_amount > 0 then
    update public.nl_closer_commission_owed set amount = new.setup_amount
      where deal_id = new.deal_id and kind = 'setup' and status = 'owed' and amount is null;
  end if;
  if new.monthly_amount > 0 then
    update public.nl_closer_commission_owed set amount = new.monthly_amount
      where deal_id = new.deal_id and kind = 'monthly' and status = 'owed' and amount is null;
  end if;
  return new;
end $$;
revoke all on function public.nl_closer_commission_fill_blanks() from public, anon, authenticated;

create trigger nl_closer_commission_terms_aiu after insert or update on public.nl_closer_commission_terms
  for each row execute function public.nl_closer_commission_fill_blanks();