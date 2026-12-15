-- Database health check (Dec 15 2026). Run read-only parts with query_database once the database is reachable.
-- Context: the Tiny instance keeps exhausting its disk IO budget. Goal: find what writes/reads the most, then trim.

-- 1. Biggest tables (incl. system schemas: cron, net, auth, storage)
select n.nspname || '.' || c.relname as rel, pg_total_relation_size(c.oid) / 1048576 as mb, c.reltuples::bigint as est_rows
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'r' order by pg_total_relation_size(c.oid) desc limit 25;

-- 2. Write-heavy and dead-row-heavy tables (bloat → autovacuum IO)
select relname, n_live_tup, n_dead_tup, seq_scan, idx_scan, n_tup_ins + n_tup_upd + n_tup_del as writes, last_autovacuum
from pg_stat_user_tables order by (n_tup_ins + n_tup_upd + n_tup_del) desc limit 20;

-- 3. Tables read by full scans a lot (missing index candidates)
select relname, seq_scan, seq_tup_read, idx_scan, n_live_tup
from pg_stat_user_tables where seq_scan > 0 order by seq_tup_read desc limit 20;

-- 4. Costliest queries (needs pg_stat_statements)
select calls, round(total_exec_time) as total_ms, round(mean_exec_time::numeric, 1) as mean_ms, shared_blks_read, left(regexp_replace(query, '\s+', ' ', 'g'), 140) as q
from extensions.pg_stat_statements order by shared_blks_read desc limit 20;

-- 5. Background jobs and their history size
select jobid, jobname, schedule, active from cron.job order by schedule;
select count(*) as cron_history_rows from cron.job_run_details;
select count(*) as http_responses, pg_size_pretty(pg_total_relation_size('net._http_response')) as size from net._http_response;
select count(*) as http_queue from net.http_request_queue;

-- 6. Realtime: which tables publish every change
select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1;

-- ---------------------------------------------------------------------------------------------------------------
-- Cleanup (system data only; nothing a person entered). Run after checking 5:
-- delete from cron.job_run_details where end_time < now() - interval '3 days';
-- delete from net._http_response where created < now() - interval '1 hour';
-- Then, if a table in 2 shows many dead rows:  vacuum (analyze) public.<table>;   (not inside a transaction)
