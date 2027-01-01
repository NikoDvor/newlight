-- New roles run next night (Dec 31 2026, Niko): a new candidate search, and "Get 10 more", get candidates on the very next
-- nightly pull instead of waiting for the weekly run. boost_until defaults to tomorrow on insert; the app sets it to
-- tomorrow again on "Get 10 more". firm_search_runs treats boost_until >= today like a run day. Idempotent; applied live.
ALTER TABLE public.firm_searches ADD COLUMN IF NOT EXISTS boost_until date DEFAULT (current_date + 1);

-- What the nightly pull gets: each open search still short of its target, with how many it still needs.
CREATE OR REPLACE FUNCTION public.firm_search_runs(p_client_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH s AS (SELECT * FROM firm_recruiter_settings WHERE client_id = p_client_id),
  tz AS (SELECT coalesce(timezone, 'America/Los_Angeles') z FROM clients WHERE id = p_client_id),
  today AS (SELECT (now() AT TIME ZONE (SELECT z FROM tz))::date d),
  o AS (SELECT f.*, (SELECT count(*) FROM firm_lead_pool p WHERE p.client_id = p_client_id AND p.search_id = f.id)::int AS found
        FROM firm_searches f WHERE f.client_id = p_client_id AND f.status = 'open'
        AND coalesce((SELECT candidates_on FROM s), true))
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'search_id', o.id, 'title', o.title,
      'hiring_firm', CASE WHEN o.confidential OR o.hiring_firm = 'Talent pool (no client yet)' THEN NULL
                          ELSE coalesce((SELECT nullif(b.business_name, '') FROM firm_nl_bdr_leads b WHERE b.id = o.hiring_firm_lead_id), o.hiring_firm) END,
      'location', o.location, 'remote', o.remote,
      'comp_min', o.comp_min, 'comp_max', o.comp_max, 'requirements', o.requirements,
      'urgent', o.urgent_until IS NOT NULL AND o.urgent_until >= (SELECT d FROM today),
      'run_today', coalesce((SELECT candidate_cadence FROM s), 'weekly') = 'daily'
        OR (extract(dow FROM (SELECT d FROM today))::smallint = (SELECT search_run_dow FROM s))
        OR (o.urgent_until IS NOT NULL AND o.urgent_until >= (SELECT d FROM today))
        OR (o.boost_until IS NOT NULL AND o.boost_until >= (SELECT d FROM today)),
      'target', o.target, 'found', o.found, 'quota', greatest(0, o.target - o.found)
    ) ORDER BY o.opened_at) FILTER (WHERE o.target > o.found), '[]'::jsonb)
  FROM o
$function$;

