-- Dec 31 2026 (Niko): a firm lead with a scheduled callback nobody made goes back to the firm's pool a week after the
-- callback day and time. Booked (warm/hot/won) leads and demo firms are never touched. Applied live; idempotent.
create or replace function public.firm_release_stale_callbacks()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  with gone as (
    update firm_nl_bdr_leads l set released_at = now(), callback_at = null, updated_at = now()
      from clients c
     where c.id = l.client_id and not coalesce(c.is_demo, false)
       and l.released_at is null and l.closed_out_at is null
       and l.callback_at is not null and l.callback_at < now() - interval '7 days'
       and (l.dialed_at is null or l.dialed_at < l.callback_at)
       and coalesce(l.pipeline_stage, 'cold') not in ('warm', 'hot', 'won')
    returning l.signal_pool_id
  ), pooled as (
    update firm_lead_pool p set status = 'new', assigned_to = null, callback_at = null, updated_at = now()
      from gone g where p.id = g.signal_pool_id
    returning p.id
  )
  select count(*) into n from gone;
  return n;
end $$;
revoke all on function public.firm_release_stale_callbacks() from public, anon, authenticated;
do $$ begin if not exists (select 1 from cron.job where jobname = 'firm-release-stale-callbacks-hourly') then
  perform cron.schedule('firm-release-stale-callbacks-hourly', '27 * * * *', 'select public.firm_release_stale_callbacks();'); end if; end $$;
