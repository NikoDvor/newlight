CREATE OR REPLACE FUNCTION public.nl_pool_recycle()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a int := 0; b int; c int; d int; e int; m int; done_firms uuid[]; done_leads uuid[];
begin
  -- 1. Won, or still in progress (warm/hot, a meeting ahead) -> out of the pool. Won is for good.
  update nl_lead_pool_firms p set status='converted', updated_at=now(), cooldown_until = null,
    reactivated_at = case when coalesce(p.recycle_count,0) > 0 then now() else p.reactivated_at end
  from nl_bdr_leads l where l.id=p.lead_id and p.status in ('claimed','cooldown')
    and public.nl_lead_sales_state(l.id) in ('won','active');
  get diagnostics c = row_count;

  -- 1b. Met, but it ended in a no-show, expiry or a loss -> NOT converted forever: rest 90 days, then back to the pool.
  update nl_lead_pool_firms p set status='cooldown', cooldown_until = now() + interval '90 days', updated_at=now(),
    rested_at = now(),
    rest_reason = coalesce(
      (select 'Met before — lost: ' || coalesce(mo.primary_lost_reason, 'no reason') from bdr_meeting_outcomes mo
         where mo.lead_id=l.id and mo.result='lost' order by mo.logged_at desc limit 1),
      case when l.pipeline_stage = 'expired_no_close_prep' then 'Met before — expired' end,
      (select 'Met before — no-show' from bdr_calendar_events ev where ev.lead_id=l.id and ev.meeting_kind is not null
         and ev.attendance='no_show' limit 1),
      'Met before')
  from nl_bdr_leads l where l.id=p.lead_id and p.status in ('claimed','converted')
    and public.nl_lead_sales_state(l.id) = 'dead';
  get diagnostics m = row_count;

  -- 3. Business closed -> permanently out
  update nl_lead_pool_firms p set status='disqualified', updated_at=now()
  from nl_bdr_leads l where l.id=p.lead_id and p.status='claimed'
    and (l.outcome_history->-1->>'label') = 'Business Closed';

  -- 4. Every number at the firm is do-not-call -> permanently out
  update nl_lead_pool_firms p set status='dnc', updated_at=now()
  where p.status='claimed'
    and (p.main_phone is null or exists(select 1 from nl_dnc_numbers n where n.phone_normalized=nl_phone10(p.main_phone)))
    and not exists (select 1 from nl_lead_pool_contacts k where k.firm_id=p.id and not k.do_not_call
         and exists (select 1 from unnest(array[k.mobile_phone,k.landline_phone,k.phone]) ph where ph is not null
                     and not exists (select 1 from nl_dnc_numbers n where n.phone_normalized=nl_phone10(ph))))
    and exists (select 1 from nl_dnc_numbers n where n.contact_id in (select id from nl_lead_pool_contacts where firm_id=p.id)
                or n.phone_normalized=nl_phone10(p.main_phone));

  -- 5. Said no (still cold) -> rest by reason (nl_rest_days: 60 days to a year), then a different rep
  update nl_lead_pool_firms p set status='cooldown', updated_at=now(), rested_at=now(),
    rest_reason = coalesce(
      (select o.outcome from bdr_call_outcomes o where o.lead_id=l.id order by o.logged_at desc limit 1),
      (select mo.primary_lost_reason from bdr_meeting_outcomes mo where mo.lead_id=l.id and mo.result='lost' order by mo.logged_at desc limit 1),
      (select g.outcome from nl_lead_call_log g where g.lead_id=l.id and g.outcome is not null order by g.called_at desc limit 1),
      'Lost'),
    cooldown_until = now() + make_interval(days => nl_rest_days(coalesce(
      (select o.outcome from bdr_call_outcomes o where o.lead_id=l.id order by o.logged_at desc limit 1),
      (select mo.primary_lost_reason from bdr_meeting_outcomes mo where mo.lead_id=l.id and mo.result='lost' order by mo.logged_at desc limit 1),
      (select g.outcome from nl_lead_call_log g where g.lead_id=l.id and g.outcome is not null order by g.called_at desc limit 1),
      'Lost')))
  from nl_bdr_leads l where l.id=p.lead_id and p.status='claimed' and coalesce(l.pipeline_stage,'cold')='cold'
    and (l.status='closed_lost'
         or (select g.outcome from nl_lead_call_log g where g.lead_id=l.id and g.outcome is not null order by g.called_at desc limit 1)='Not interested'
         or (select o.outcome from bdr_call_outcomes o where o.lead_id=l.id order by o.logged_at desc limit 1)
            in ('Lost','Not Interested','Don''t See the Value','Already Have Someone','In-House Team','Bad Experience'));
  get diagnostics d = row_count;

  -- 6. 6+ calls with no real conversation (still cold) -> rest 60 days, then a different rep
  update nl_lead_pool_firms p set status='cooldown', cooldown_until=now()+interval '60 days', updated_at=now(),
    rested_at=now(), rest_reason='No real contact after 6+ tries'
  from nl_bdr_leads l where l.id=p.lead_id and p.status='claimed' and coalesce(l.pipeline_stage,'cold')='cold'
    and greatest((select count(*) from nl_lead_call_log g where g.lead_id=l.id),(select count(*) from nl_bdr_dial_log dl where dl.lead_id=l.id)) >= 6
    and not exists (select 1 from nl_lead_call_log g where g.lead_id=l.id and g.outcome in ('Talked','Callback','Booked','Not interested'))
    and not exists (select 1 from bdr_call_outcomes o where o.lead_id=l.id and o.outcome not in ('Didn''t Answer','Left a Voicemail','Gatekeeper','Didn''t Get Past Gatekeeper'))
    and (l.callback_at is null or l.callback_at < now());
  get diagnostics e = row_count;

  -- 7. Rest is over -> the firm reopens for someone else; the old salesman's copy is released with its history kept.
  --    (Anything won or back in progress was already taken out of the rest in step 1.)
  select coalesce(array_agg(id), '{}'), coalesce(array_agg(lead_id) filter (where lead_id is not null), '{}')
    into done_firms, done_leads
    from nl_lead_pool_firms where status='cooldown' and cooldown_until <= now();
  update nl_lead_pool_firms p set status='available', cooldown_until=null,
     previous_owner_ids = case when p.owner_rep_id is null or p.owner_rep_id = any(p.previous_owner_ids) then p.previous_owner_ids
                               else array_append(p.previous_owner_ids, p.owner_rep_id) end,
     owner_rep_id=null, lead_id=null, claimed_at=null, recycle_count=coalesce(recycle_count,0)+1, attempt_count=0, updated_at=now()
  where p.id = any(done_firms);
  get diagnostics b = row_count;
  if coalesce(array_length(done_leads, 1), 0) > 0 then
    delete from nl_bdr_leads where id = any(done_leads);
  end if;

  return jsonb_build_object('converted',c,'met_before_rest',m,'released_idle',a,'not_interested_rest',d,'no_contact_rest',e,'reopened',b);
end $function$
;
