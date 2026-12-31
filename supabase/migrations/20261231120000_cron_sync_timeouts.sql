-- Dec 31 2026: calendar-busy-sync, crm-hub and firm-crm-feed-sync were cut off by net.http_post's default 5-second wait. Give them 60s.
select cron.alter_job(733, command := $c$
  SELECT net.http_post(
    url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/calendar-busy-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'NL_BILLING_CRON_SECRET' LIMIT 1)),
    body := '{"action":"run"}'::jsonb, timeout_milliseconds := 60000);
$c$);
select cron.alter_job(684, command := $c$
  SELECT net.http_post(
    url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/crm-hub',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'NL_BILLING_CRON_SECRET' LIMIT 1)),
    body := '{"action":"run"}'::jsonb, timeout_milliseconds := 60000);
$c$);
select cron.alter_job(676, command := $c$
  SELECT net.http_post(
    url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/firm-crm-feed-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'NL_BILLING_CRON_SECRET' LIMIT 1)),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
$c$);
