-- Dec 23 2026 (Niko): NewLight no longer sends cold email. Remove the cold-email lead feature
-- (nightly email pull, YouTube/verify checks, email lead outcomes). The Email page was already removed.
-- Kept on purpose (AGENTS.md): nl_email_optouts, and every system/transactional email table and function.

drop trigger if exists nl_email_mark_booked on public.nl_bdr_leads;

-- Untouched-lead release: same rules, minus the email-lead check.
CREATE OR REPLACE FUNCTION public.nl_pool_release_untouched()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare ids uuid[]; local_now timestamp := now() at time zone 'America/Los_Angeles';
begin
  if extract(hour from local_now) <> 21 or extract(isodow from local_now) <> 5 then return 0; end if;
  select coalesce(array_agg(p.lead_id), '{}') into ids
    from nl_lead_pool_firms p join nl_bdr_leads l on l.id = p.lead_id
    where p.status = 'claimed' and l.pool_firm_id is not null and l.released_at is null
      and nl_workdays_between(p.claimed_at, now()) >= 10
      and not exists (select 1 from nl_lead_call_log g where g.lead_id = p.lead_id)
      and not exists (select 1 from bdr_call_outcomes o where o.lead_id = p.lead_id)
      and not exists (select 1 from nl_lead_texts x where x.lead_id = p.lead_id)
      and not public.nl_lead_has_other_channel_touch(p.lead_id)
      and coalesce(l.called, false) = false and coalesce(l.pipeline_stage, 'cold') = 'cold'
      and jsonb_array_length(coalesce(l.outcome_history, '[]'::jsonb)) = 0;
  if coalesce(array_length(ids, 1), 0) = 0 then return 0; end if;
  delete from nl_bdr_leads where id = any(ids);
  return array_length(ids, 1);
end $function$;

-- Other-channel touch: same channels, minus cold email leads (system email records still count).
CREATE OR REPLACE FUNCTION public.nl_lead_has_other_channel_touch(_lead uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    -- text sent from the Dialer
    exists (select 1 from nl_lead_texts x where x.lead_id = _lead)
    -- Text & LinkedIn page (active or released history rows): text sent, LinkedIn request/message, outcome logged
    or exists (select 1 from nl_text_leads t where t.lead_id = _lead
         and (t.text_sent_at is not null or t.li_sent_at is not null or t.li_accepted_at is not null
              or t.text_status <> 'new' or t.li_status <> 'new' or t.outcome is not null
              or exists (select 1 from nl_text_sends s where s.text_lead_id = t.id)
              or exists (select 1 from nl_text_outcomes o where o.text_lead_id = t.id)))
    -- email the app sent
    or exists (select 1 from email_delivery_records r where r.related_id = _lead)
    -- note or hand-logged touch (Lead Organization / profile)
    or exists (select 1 from crm_activities a where a.related_id = _lead)
    -- any meeting
    or exists (select 1 from bdr_calendar_events ev where ev.lead_id = _lead)
    or exists (select 1 from bdr_meeting_outcomes mo where mo.lead_id = _lead)
$function$;

drop function if exists public.nl_email_pull_daily();
drop function if exists public.nl_email_pull_now(uuid, integer);
drop function if exists public.nl_email_pull_for(uuid, integer);
drop function if exists public.nl_pool_claim_email_for(uuid, text, text, integer);
drop function if exists public.nl_email_mark_booked();
drop function if exists public.nl_email_youtube_tick();
drop function if exists public.nl_email_verify_tick();
drop function if exists public.nl_email_set_status(uuid, text, text);
drop function if exists public.nl_email_followup_done(uuid, boolean);

drop table if exists public.nl_email_leads;

alter table public.nl_lead_auto_pull_settings drop column if exists email_enabled;
alter table public.nl_lead_auto_pull_settings drop column if exists email_per_day;
