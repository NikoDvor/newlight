-- Candidate leads switch (Dec 31 2026, Niko): a recruiter turns candidate (advisor) leads on or off and picks how
-- often his open searches get candidates: every dialing day or once a week. firm_search_runs (read by the nightly
-- Claude pull through signal-import) returns no searches while it's off.
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS candidates_on boolean NOT NULL DEFAULT true;
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS candidate_cadence text NOT NULL DEFAULT 'weekly';
ALTER TABLE public.firm_recruiter_settings DROP CONSTRAINT IF EXISTS firm_recruiter_settings_candidate_cadence_check;
ALTER TABLE public.firm_recruiter_settings ADD CONSTRAINT firm_recruiter_settings_candidate_cadence_check CHECK (candidate_cadence IN ('daily', 'weekly'));

CREATE OR REPLACE FUNCTION public.firm_search_runs(p_client_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH s AS (SELECT * FROM firm_recruiter_settings WHERE client_id = p_client_id),
  tz AS (SELECT coalesce(timezone, 'America/Los_Angeles') z FROM clients WHERE id = p_client_id),
  today AS (SELECT (now() AT TIME ZONE (SELECT z FROM tz))::date d),
  o AS (SELECT * FROM firm_searches WHERE client_id = p_client_id AND status = 'open'
        AND coalesce((SELECT candidates_on FROM s), true)),
  tot AS (SELECT coalesce(sum(weight), 0) w FROM o)
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'search_id', o.id, 'title', o.title, 'hiring_firm', CASE WHEN o.confidential THEN NULL ELSE o.hiring_firm END, 'location', o.location, 'remote', o.remote,
      'comp_min', o.comp_min, 'comp_max', o.comp_max, 'requirements', o.requirements,
      'urgent', o.urgent_until IS NOT NULL AND o.urgent_until >= (SELECT d FROM today),
      'run_today', coalesce((SELECT candidate_cadence FROM s), 'weekly') = 'daily'
        OR (extract(dow FROM (SELECT d FROM today))::smallint = (SELECT search_run_dow FROM s))
        OR (o.urgent_until IS NOT NULL AND o.urgent_until >= (SELECT d FROM today)),
      'quota', CASE WHEN (SELECT w FROM tot) = 0 THEN 0 ELSE round(coalesce((SELECT candidate_share FROM s), 50) * o.weight::numeric / (SELECT w FROM tot)) END
    ) ORDER BY o.opened_at), '[]'::jsonb)
  FROM o
$function$;

CREATE OR REPLACE FUNCTION public.firm_set_candidate_plan(p_client_id uuid, p_on boolean, p_cadence text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT (private.firm_all_access() OR private.firm_manager(auth.uid(), p_client_id)) THEN
    RAISE EXCEPTION 'Only the owner or a manager can change candidate leads';
  END IF;
  IF p_cadence NOT IN ('daily', 'weekly') THEN RAISE EXCEPTION 'Pick daily or weekly'; END IF;
  INSERT INTO firm_recruiter_settings (client_id, candidates_on, candidate_cadence, updated_by, updated_at)
  VALUES (p_client_id, coalesce(p_on, true), p_cadence, auth.uid(), now())
  ON CONFLICT (client_id) DO UPDATE SET candidates_on = coalesce(p_on, true), candidate_cadence = p_cadence, updated_by = auth.uid(), updated_at = now();
  RETURN jsonb_build_object('candidates_on', coalesce(p_on, true), 'candidate_cadence', p_cadence);
END $function$;
GRANT EXECUTE ON FUNCTION public.firm_set_candidate_plan(uuid, boolean, text) TO authenticated;
