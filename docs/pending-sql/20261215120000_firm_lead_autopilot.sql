-- Firm lead autopilot (Dec 15 2026). Needs the firm-lead-autopilot edge function deployed first.
-- Per-salesman switch and threshold; the code treats missing columns as "on, default threshold".
alter table public.firm_lead_rules add column if not exists auto_refill boolean not null default true;
alter table public.firm_lead_rules add column if not exists refill_below integer;

-- Weeknights 4 AM Pacific (12:00 UTC): top every firm salesman's list back up before the day starts.
select cron.unschedule('firm-lead-autopilot-nightly') where exists (select 1 from cron.job where jobname = 'firm-lead-autopilot-nightly');
select cron.schedule('firm-lead-autopilot-nightly', '7 12 * * 1-5', $c$
  select net.http_post(
    url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/firm-lead-autopilot',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'CRON_SECRET' limit 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000)
$c$);
