-- Firm Workspaces (Dec 16 2026): one call that gives NewLight's admin every firm's numbers for the overview vault,
-- and payment rows that follow the deal to the firm's account the moment it exists (not only at the daily run).

-- ── Billing follows the deal to the firm ──
create or replace function public.nl_billing_fill_client()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.client_id is null and new.deal_id is not null then
    select d.provisioned_client_id into new.client_id from crm_deals d where d.id = new.deal_id;
  end if;
  return new;
end $$;
revoke all on function public.nl_billing_fill_client() from public, anon, authenticated;
drop trigger if exists nl_billing_fill_client on public.nl_billing_schedule;
create trigger nl_billing_fill_client before insert or update of deal_id, client_id on public.nl_billing_schedule
  for each row execute function public.nl_billing_fill_client();

create or replace function public.nl_deal_billing_follow_client()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.provisioned_client_id is not null and new.provisioned_client_id is distinct from old.provisioned_client_id then
    update nl_billing_schedule set client_id = new.provisioned_client_id, updated_at = now() where deal_id = new.id and client_id is null;
  end if;
  return new;
end $$;
revoke all on function public.nl_deal_billing_follow_client() from public, anon, authenticated;
drop trigger if exists nl_deal_billing_follow_client on public.crm_deals;
create trigger nl_deal_billing_follow_client after update of provisioned_client_id on public.crm_deals
  for each row execute function public.nl_deal_billing_follow_client();

update nl_billing_schedule s set client_id = d.provisioned_client_id
from crm_deals d where d.id = s.deal_id and s.client_id is null and d.provisioned_client_id is not null;

-- ── Every firm's numbers, admins only ──
create or replace function public.admin_firm_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m0 timestamptz := (date_trunc('month', now() at time zone 'America/Los_Angeles')) at time zone 'America/Los_Angeles';
  p0 timestamptz := (date_trunc('month', (now() at time zone 'America/Los_Angeles') - interval '1 month')) at time zone 'America/Los_Angeles';
  today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  if not private.is_admin_or_operator(auth.uid()) then raise exception 'Admins only' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(row order by row->>'name')
    from (
      select jsonb_build_object(
        'id', c.id, 'name', c.business_name, 'firm_type', c.firm_type, 'package', c.service_package, 'is_demo', coalesce(c.is_demo, false),
        'created_at', c.created_at,
        'sales', jsonb_build_object(
          'dials', (select count(*) from firm_nl_bdr_dial_log x where x.client_id = c.id and x.dialed_at >= m0),
          'dials_prev', (select count(*) from firm_nl_bdr_dial_log x where x.client_id = c.id and x.dialed_at >= p0 and x.dialed_at < m0),
          'last_call_at', (select max(x.dialed_at) from firm_nl_bdr_dial_log x where x.client_id = c.id),
          'booked', (select count(*) from firm_bdr_calendar_events e where e.client_id = c.id and e.meeting_kind = 'discovery' and e.lead_id is not null and public.nl_is_form1(e.source, e.reschedule_count, e.attendance) and e.created_at >= m0),
          'booked_prev', (select count(*) from firm_bdr_calendar_events e where e.client_id = c.id and e.meeting_kind = 'discovery' and e.lead_id is not null and public.nl_is_form1(e.source, e.reschedule_count, e.attendance) and e.created_at >= p0 and e.created_at < m0),
          'held', (select count(*) from firm_bdr_calendar_events e where e.client_id = c.id and e.attendance = 'attended' and e.starts_at >= m0),
          'no_shows', (select count(*) from firm_bdr_calendar_events e where e.client_id = c.id and e.attendance = 'no_show' and e.starts_at >= m0),
          'won', (select count(*) from firm_crm_deals d where d.client_id = c.id and d.pipeline_stage = 'closed_won' and d.close_date >= m0::date),
          'won_value', (select coalesce(sum(d.deal_value), 0) from firm_crm_deals d where d.client_id = c.id and d.pipeline_stage = 'closed_won' and d.close_date >= m0::date),
          'won_prev', (select count(*) from firm_crm_deals d where d.client_id = c.id and d.pipeline_stage = 'closed_won' and d.close_date >= p0::date and d.close_date < m0::date),
          'won_all', (select count(*) from firm_crm_deals d where d.client_id = c.id and d.pipeline_stage = 'closed_won'),
          'with_meeting', (select count(*) from firm_nl_bdr_leads l where l.client_id = c.id and l.meeting_booked is not null),
          'clients', (select count(*) from firm_households h where h.client_id = c.id and h.status = 'client')
        ),
        'team', (
          select jsonb_build_object(
            'total', count(*),
            'salespeople', count(*) filter (where m.position ~* '(sales rep|writing agent|producer|booker|assistant)'),
            'active', count(*) filter (where u.email_confirmed_at is not null),
            'pending', count(*) filter (where u.email_confirmed_at is null),
            'pending_old', count(*) filter (where u.email_confirmed_at is null and m.invited_at < now() - interval '3 days'),
            'quiet_7d', count(*) filter (where u.email_confirmed_at is not null and coalesce(u.last_sign_in_at, 'epoch') < now() - interval '7 days'),
            'last_login', max(u.last_sign_in_at)
          )
          from firm_team_members m left join auth.users u on u.id = m.user_id
          where m.client_id = c.id and m.status <> 'removed'
        ),
        'money', jsonb_build_object(
          'next', (select jsonb_build_object('due_date', s.due_date, 'amount', s.amount, 'label', s.label, 'status', s.status, 'method', s.method)
                   from nl_billing_schedule s where s.client_id = c.id and s.status in ('scheduled', 'failed') order by s.due_date limit 1),
          'late_count', (select count(*) from nl_billing_schedule s where s.client_id = c.id and s.status in ('scheduled', 'failed') and s.due_date < today),
          'late_amount', (select coalesce(sum(s.amount), 0) from nl_billing_schedule s where s.client_id = c.id and s.status in ('scheduled', 'failed') and s.due_date < today),
          'failed', (select count(*) from nl_billing_schedule s where s.client_id = c.id and s.status = 'failed'),
          'paid_total', (select coalesce(sum(s.amount), 0) from nl_billing_schedule s where s.client_id = c.id and s.status = 'paid')
        ),
        'compliance', jsonb_build_object(
          'waiting', (select count(*) from firm_marketing_approvals a where a.client_id = c.id and a.status = 'in_review'),
          'oldest_waiting_at', (select min(a.created_at) from firm_marketing_approvals a where a.client_id = c.id and a.status = 'in_review'),
          'changes_requested', (select count(*) from firm_marketing_approvals a where a.client_id = c.id and a.status = 'changes_requested'),
          'a2p_status', (select s.a2p_status from firm_compliance_settings s where s.client_id = c.id)
        )
      ) as row
      from clients c where c.firm_type is not null
    ) t
  ), '[]'::jsonb);
end $$;
revoke all on function public.admin_firm_overview() from public, anon;
grant execute on function public.admin_firm_overview() to authenticated;
