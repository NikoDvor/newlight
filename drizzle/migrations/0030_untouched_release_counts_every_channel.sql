-- "Untouched" must mean untouched on EVERY channel, not just never called.
-- One place that answers: has this Dialer lead been contacted any way other than a call?
create or replace function public.nl_lead_has_other_channel_touch(_lead uuid)
returns boolean language sql stable security definer set search_path = public as $fn$
  select
    -- text sent from the Dialer
    exists (select 1 from nl_lead_texts x where x.lead_id = _lead)
    -- Text & LinkedIn page (active or released history rows): text sent, LinkedIn request/message, outcome logged
    or exists (select 1 from nl_text_leads t where t.lead_id = _lead
         and (t.text_sent_at is not null or t.li_sent_at is not null or t.li_accepted_at is not null
              or t.text_status <> 'new' or t.li_status <> 'new' or t.outcome is not null
              or exists (select 1 from nl_text_sends s where s.text_lead_id = t.id)
              or exists (select 1 from nl_text_outcomes o where o.text_lead_id = t.id)))
    -- email
    or exists (select 1 from nl_email_leads e where e.lead_id = _lead and (e.status <> 'new' or e.sent_at is not null))
    or exists (select 1 from email_delivery_records r where r.related_id = _lead)
    -- note or hand-logged touch (Lead Organization / profile)
    or exists (select 1 from crm_activities a where a.related_id = _lead)
    -- any meeting
    or exists (select 1 from bdr_calendar_events ev where ev.lead_id = _lead)
    or exists (select 1 from bdr_meeting_outcomes mo where mo.lead_id = _lead)
$fn$;
revoke all on function public.nl_lead_has_other_channel_touch(uuid) from public, anon, authenticated;
grant execute on function public.nl_lead_has_other_channel_touch(uuid) to service_role;

create index if not exists crm_activities_related_idx on public.crm_activities (related_id) where related_id is not null;
create index if not exists email_delivery_records_related_idx on public.email_delivery_records (related_id) where related_id is not null;
create index if not exists nl_text_sends_lead_idx on public.nl_text_sends (text_lead_id);
create index if not exists nl_text_outcomes_lead_idx on public.nl_text_outcomes (text_lead_id);

-- Friday 9 PM PT release: identical rule, plus "no touch on any other channel".
create or replace function public.nl_pool_release_untouched()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare a int; local_now timestamp := now() at time zone 'America/Los_Angeles';
begin
  if extract(hour from local_now) <> 21 or extract(isodow from local_now) <> 5 then return 0; end if;
  with idle as (
    select p.id, p.lead_id from nl_lead_pool_firms p join nl_bdr_leads l on l.id = p.lead_id
    where p.status = 'claimed' and l.pool_firm_id is not null
      and nl_workdays_between(p.claimed_at, now()) >= 10
      and not exists (select 1 from nl_lead_call_log g where g.lead_id = p.lead_id)
      and not exists (select 1 from bdr_call_outcomes o where o.lead_id = p.lead_id)
      and not exists (select 1 from nl_email_leads e where e.lead_id = p.lead_id and e.status <> 'new')
      and not exists (select 1 from nl_lead_texts x where x.lead_id = p.lead_id)
      and not public.nl_lead_has_other_channel_touch(p.lead_id)
      and coalesce(l.called, false) = false and coalesce(l.pipeline_stage, 'cold') = 'cold'
      and jsonb_array_length(coalesce(l.outcome_history, '[]'::jsonb)) = 0
  ), del as (delete from nl_bdr_leads l using idle where l.id = idle.lead_id returning idle.id)
  update nl_lead_pool_firms p set status = 'available', previous_owner_ids = array_append(previous_owner_ids, owner_rep_id),
     owner_rep_id = null, lead_id = null, claimed_at = null, updated_at = now()
  from del where p.id = del.id;
  get diagnostics a = row_count;
  return a;
end $function$;

-- Daily stale release (90 days): identical rule, plus "no touch on any other channel".
create or replace function public.release_stale_bdr_leads(_days integer default 90)
 returns table(released_count integer)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
DECLARE cnt int;
BEGIN
  WITH cutoff AS (SELECT now() - make_interval(days => _days) AS t)
  UPDATE public.nl_bdr_leads l
     SET status = 'released', updated_at = now()
   FROM cutoff
   WHERE l.phone_normalized IS NOT NULL
     AND COALESCE(l.updated_at, l.created_at) < cutoff.t
     AND (l.callback_at IS NULL OR l.callback_at < now())
     AND jsonb_array_length(COALESCE(l.outcome_history,'[]'::jsonb)) = 0
     AND COALESCE(l.status,'') NOT IN ('closed_won','meeting_booked','warm','hot','qualified')
     AND NOT public.nl_lead_has_other_channel_touch(l.id);
  GET DIAGNOSTICS cnt = ROW_COUNT;
  RETURN QUERY SELECT cnt;
END $function$;