DO $migration$
DECLARE
  job_record record;
BEGIN
  FOR job_record IN
    SELECT jobid, command
    FROM cron.job
    WHERE position('net.http_post(' in command) > 0
      AND position('timeout_milliseconds' in command) = 0
  LOOP
    PERFORM cron.alter_job(
      job_record.jobid,
      command := regexp_replace(
        job_record.command,
        'net\.http_post\(',
        'net.http_post(timeout_milliseconds := 120000, '
      )
    );
  END LOOP;
END
$migration$;