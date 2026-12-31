-- Candidate search lists (Dec 31 2026, Niko · Mike's recruiting account and the recruiting-firms template).
-- Decided: business pulls keep running while candidate searches are on, several searches at once; each search starts
-- with 10 candidates and "Get 10 more" raises the target; the hiring firm is picked from the firm's own hiring-firm
-- leads (or typed when new, or Talent pool); candidates see role + city only unless the search is "OK to name this firm"
-- (can_name_client). The search tag rides on the candidate lead from the pull, from a per-search booking link and into
-- forms and the placement at Won. Idempotent; applied live.

ALTER TABLE public.firm_searches ADD COLUMN IF NOT EXISTS target integer NOT NULL DEFAULT 10;
ALTER TABLE public.firm_searches DROP CONSTRAINT IF EXISTS firm_searches_target_check;
ALTER TABLE public.firm_searches ADD CONSTRAINT firm_searches_target_check CHECK (target BETWEEN 1 AND 1000);
ALTER TABLE public.firm_searches ADD COLUMN IF NOT EXISTS hiring_firm_lead_id uuid REFERENCES public.firm_nl_bdr_leads(id) ON DELETE SET NULL;

-- One list per search in the Dialer: "Candidates · <role> · <hiring firm or Talent pool> · <city>".
CREATE OR REPLACE FUNCTION private.firm_search_list_name(p_search_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT left(concat_ws(' · ', 'Candidates', q.title,
      CASE WHEN q.hiring_firm = 'Talent pool (no client yet)' THEN 'Talent pool'
           ELSE coalesce((SELECT nullif(b.business_name, '') FROM firm_nl_bdr_leads b WHERE b.id = q.hiring_firm_lead_id), q.hiring_firm) END,
      nullif(q.location, '')), 120)
  FROM firm_searches q WHERE q.id = p_search_id
$function$;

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
        OR (o.urgent_until IS NOT NULL AND o.urgent_until >= (SELECT d FROM today)),
      'target', o.target, 'found', o.found, 'quota', greatest(0, o.target - o.found)
    ) ORDER BY o.opened_at) FILTER (WHERE o.target > o.found), '[]'::jsonb)
  FROM o
$function$;

-- Booking page for one search (/meet/<slug>?as=candidate&search=<id>): role, city, remote; the hiring firm only when
-- the search is "OK to name this firm" and not confidential.
CREATE OR REPLACE FUNCTION public.get_public_firm_search(_slug_or_id text, _search_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object('title', q.title, 'location', q.location, 'remote', q.remote,
    'hiring_firm', CASE WHEN q.can_name_client AND NOT q.confidential AND q.hiring_firm <> 'Talent pool (no client yet)'
                        THEN coalesce((SELECT nullif(b.business_name, '') FROM firm_nl_bdr_leads b WHERE b.id = q.hiring_firm_lead_id), q.hiring_firm) END)
  FROM firm_searches q JOIN firm_bdr_calendars c ON c.client_id = q.client_id
  WHERE q.id = _search_id AND q.status = 'open'
    AND coalesce(c.booking_active, true) AND coalesce(c.is_template, false) = false
    AND (lower(c.booking_slug) = lower(trim(_slug_or_id)) OR c.id::text = trim(_slug_or_id))
  LIMIT 1
$function$;
GRANT EXECUTE ON FUNCTION public.get_public_firm_search(text, uuid) TO anon, authenticated;

-- After a booking from a search's link: the lead gets that search (if it has none), the candidate lane and the search's list.
CREATE OR REPLACE FUNCTION public.firm_public_tag_search(_event_id uuid, _search_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e record;
begin
  select * into e from public.firm_bdr_calendar_events where id = _event_id;
  if e.id is null or e.source <> 'booking_form' or e.created_at < now() - interval '15 minutes' or e.lead_id is null then return false; end if;
  if not exists (select 1 from public.firm_searches q where q.id = _search_id and q.client_id = e.client_id) then return false; end if;
  update public.firm_nl_bdr_leads
     set search_id = _search_id, signal_lane = coalesce(signal_lane, 'candidate'),
         list_name = coalesce(private.firm_search_list_name(_search_id), list_name), updated_at = now()
   where id = e.lead_id and client_id = e.client_id and search_id is null;
  return true;
end $function$;
GRANT EXECUTE ON FUNCTION public.firm_public_tag_search(uuid, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION private.firm_signal_claim(p_client_id uuid, p_count integer, p_rep uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r record; n int := 0;
BEGIN
  IF p_rep IS NULL THEN RETURN 0; END IF;
  FOR r IN SELECT p.* FROM firm_lead_pool p
    WHERE p.client_id = p_client_id AND p.source = 'signal' AND p.status = 'new' AND p.assigned_to IS NULL
      AND (p.phone_normalized IS NULL OR NOT EXISTS (SELECT 1 FROM firm_dnc d WHERE d.client_id = p_client_id AND d.phone_normalized = right(p.phone_normalized, 10)))
    ORDER BY p.tier_rank NULLS LAST, ('advizorpro' = ANY (p.origins)) DESC, cardinality(p.origins) DESC, p.last_signal_at DESC NULLS LAST, p.fit_score DESC NULLS LAST, p.created_at
    LIMIT greatest(0, least(coalesce(p_count, 25), 500)) FOR UPDATE SKIP LOCKED LOOP
    INSERT INTO firm_nl_bdr_leads (client_id, user_id, business_name, owner_name, phone, phone_normalized, email, city, state, crd,
      lead_source, source_type, list_name, status, pipeline_stage, notes, signal_tier, signal_list, why_now, signal_pool_id, signal_origins, signal_lane, search_id)
    VALUES (p_client_id, p_rep, coalesce(nullif(r.business_name, ''), nullif(r.contact_name, ''), 'Lead'), r.contact_name, r.phone,
      CASE WHEN length(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g')) >= 10 THEN right(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g'), 10) END,
      r.email, r.city, r.state, r.crd, 'signal', 'signal', CASE WHEN r.search_id IS NOT NULL THEN coalesce(private.firm_search_list_name(r.search_id), 'Candidate signals') WHEN r.list_kind = 'candidate' THEN 'Candidate signals' ELSE 'Hiring signals' END,
      'new_lead', 'cold', r.why_now, r.tier, r.list_kind, r.why_now, r.id, CASE WHEN cardinality(r.origins) > 0 THEN r.origins ELSE '{advizorpro}' END,
      coalesce(r.lane, CASE WHEN r.list_kind = 'candidate' THEN 'candidate' ELSE 'salary' END), r.search_id);
    UPDATE firm_lead_pool SET assigned_to = p_rep, status = 'working', updated_at = now() WHERE id = r.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $function$;

CREATE OR REPLACE FUNCTION private.firm_signal_claim_list(p_client_id uuid, p_count integer, p_rep uuid, p_list text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r record; n int := 0;
BEGIN
  IF p_rep IS NULL OR coalesce(p_count, 0) <= 0 THEN RETURN 0; END IF;
  FOR r IN SELECT p.* FROM firm_lead_pool p
    WHERE p.client_id = p_client_id AND p.source = 'signal' AND p.status = 'new' AND p.assigned_to IS NULL AND p.list_kind = p_list
      AND (p.phone_normalized IS NULL OR NOT EXISTS (SELECT 1 FROM firm_dnc d WHERE d.client_id = p_client_id AND d.phone_normalized = right(p.phone_normalized, 10)))
    ORDER BY p.tier_rank NULLS LAST, ('advizorpro' = ANY (p.origins)) DESC, cardinality(p.origins) DESC, p.last_signal_at DESC NULLS LAST, p.fit_score DESC NULLS LAST, p.created_at
    LIMIT least(p_count, 500) FOR UPDATE SKIP LOCKED LOOP
    INSERT INTO firm_nl_bdr_leads (client_id, user_id, business_name, owner_name, phone, phone_normalized, email, city, state, crd,
      lead_source, source_type, list_name, status, pipeline_stage, notes, signal_tier, signal_list, why_now, signal_pool_id, signal_origins, signal_lane, search_id)
    VALUES (p_client_id, p_rep, coalesce(nullif(r.business_name, ''), nullif(r.contact_name, ''), 'Lead'), r.contact_name, r.phone,
      CASE WHEN length(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g')) >= 10 THEN right(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g'), 10) END,
      r.email, r.city, r.state, r.crd, 'signal', 'signal', CASE WHEN r.search_id IS NOT NULL THEN coalesce(private.firm_search_list_name(r.search_id), 'Candidate signals') WHEN r.list_kind = 'candidate' THEN 'Candidate signals' ELSE 'Hiring signals' END,
      'new_lead', 'cold', r.why_now, r.tier, r.list_kind, r.why_now, r.id, CASE WHEN cardinality(r.origins) > 0 THEN r.origins ELSE '{advizorpro}' END,
      coalesce(r.lane, CASE WHEN r.list_kind = 'candidate' THEN 'candidate' ELSE 'salary' END), r.search_id);
    UPDATE firm_lead_pool SET assigned_to = p_rep, status = 'working', updated_at = now() WHERE id = r.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $function$;

CREATE OR REPLACE FUNCTION private.firm_signal_claim_lane(p_client_id uuid, p_count integer, p_rep uuid, p_lane text, p_max_rank integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r record; n int := 0; lname text;
BEGIN
  IF p_rep IS NULL OR coalesce(p_count, 0) <= 0 THEN RETURN 0; END IF;
  FOR r IN SELECT p.* FROM firm_lead_pool p
    WHERE p.client_id = p_client_id AND p.source = 'signal' AND p.status = 'new' AND p.assigned_to IS NULL
      AND coalesce(p.lane, CASE WHEN p.list_kind = 'candidate' THEN 'candidate' ELSE 'salary' END) = p_lane
      AND coalesce(p.tier_rank, 99) <= p_max_rank
      AND (p.search_id IS NULL OR EXISTS (SELECT 1 FROM firm_searches q WHERE q.id = p.search_id AND q.status = 'open'))
      AND (p.phone_normalized IS NULL OR NOT EXISTS (SELECT 1 FROM firm_dnc d WHERE d.client_id = p_client_id AND d.phone_normalized = right(p.phone_normalized, 10)))
    ORDER BY p.tier_rank NULLS LAST, ('advizorpro' = ANY (p.origins)) DESC, cardinality(p.origins) DESC, p.last_signal_at DESC NULLS LAST, p.fit_score DESC NULLS LAST, p.created_at
    LIMIT least(p_count, 500) FOR UPDATE SKIP LOCKED LOOP
    lname := CASE p_lane WHEN 'salary' THEN 'Salary roles' WHEN 'ma' THEN 'M&A'
             ELSE coalesce(private.firm_search_list_name(r.search_id), 'Candidates') END;
    INSERT INTO firm_nl_bdr_leads (client_id, user_id, business_name, owner_name, phone, phone_normalized, email, city, state, crd,
      lead_source, source_type, list_name, status, pipeline_stage, notes, signal_tier, signal_list, why_now, signal_pool_id, signal_origins, signal_lane, search_id)
    VALUES (p_client_id, p_rep, coalesce(nullif(r.business_name, ''), nullif(r.contact_name, ''), 'Lead'), r.contact_name, r.phone,
      CASE WHEN length(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g')) >= 10 THEN right(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g'), 10) END,
      r.email, r.city, r.state, r.crd, 'signal', 'signal', lname, 'new_lead', 'cold', r.why_now, r.tier, r.list_kind, r.why_now, r.id,
      CASE WHEN cardinality(r.origins) > 0 THEN r.origins ELSE '{advizorpro}' END, p_lane, r.search_id);
    UPDATE firm_lead_pool SET assigned_to = p_rep, status = 'working', updated_at = now() WHERE id = r.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $function$;

CREATE OR REPLACE FUNCTION public.firm_signal_ingest(p_client_id uuid, p_leads jsonb, p_closures jsonb, p_source text DEFAULT 'claude_task'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  l jsonb; pid uuid; bid uuid; added int := 0; stacked int := 0; dnc int := 0; working int := 0; bad int := 0;
  s firm_recruiter_settings; tz text; today_n int; moved int := 0; room int; ph text; em text; crd_ text; nclos int := 0; sid uuid;
BEGIN
  SELECT * INTO s FROM firm_recruiter_settings WHERE client_id = p_client_id;
  SELECT coalesce(timezone, 'America/Los_Angeles') INTO tz FROM clients WHERE id = p_client_id;
  FOR l IN SELECT * FROM jsonb_array_elements(coalesce(p_leads, '[]'::jsonb)) LOOP
    ph := nullif(l->>'phone10', ''); em := nullif(lower(l->>'email'), ''); crd_ := nullif(l->>'crd', '');
    -- Dec 31 2026: a candidate's search must belong to this firm; a lead already in the Dialer or waiting picks up the search if it has none.
    sid := CASE WHEN l->>'search_id' ~ '^[0-9a-f-]{36}$' AND EXISTS (SELECT 1 FROM firm_searches q WHERE q.id = (l->>'search_id')::uuid AND q.client_id = p_client_id) THEN (l->>'search_id')::uuid END;
    IF coalesce(l->>'name', '') = '' THEN bad := bad + 1; CONTINUE; END IF;
    IF ph IS NOT NULL AND EXISTS (SELECT 1 FROM firm_dnc d WHERE d.client_id = p_client_id AND d.phone_normalized = ph) THEN dnc := dnc + 1; CONTINUE; END IF;
    SELECT id INTO bid FROM firm_nl_bdr_leads b WHERE b.client_id = p_client_id AND b.released_at IS NULL
      AND ((crd_ IS NOT NULL AND b.crd = crd_) OR (ph IS NOT NULL AND b.phone_normalized = ph) OR (em IS NOT NULL AND lower(b.email) = em)) LIMIT 1;
    IF bid IS NOT NULL THEN
      UPDATE firm_nl_bdr_leads SET why_now = concat_ws(E'\n', l->>'why_now', why_now), signal_tier = coalesce(signal_tier, l->>'tier'),
        signal_closed_at = NULL, signal_closed_reason = NULL, search_id = coalesce(search_id, sid),
        signal_origins = (SELECT array_agg(DISTINCT x) FROM unnest(coalesce(signal_origins, '{}') || '{advizorpro}'::text[]) x), updated_at = now()
        WHERE id = bid AND (why_now IS NULL OR position(l->>'why_now' in why_now) = 0);
      working := working + 1; CONTINUE;
    END IF;
    SELECT id INTO pid FROM firm_lead_pool p WHERE p.client_id = p_client_id AND p.source = 'signal' AND p.status IN ('new', 'working')
      AND ((crd_ IS NOT NULL AND p.crd = crd_) OR (ph IS NOT NULL AND p.phone_normalized = ph) OR (em IS NOT NULL AND lower(p.email) = em)) LIMIT 1;
    IF pid IS NOT NULL THEN
      UPDATE firm_lead_pool p SET
        signals = (SELECT coalesce(jsonb_agg(x ORDER BY (x->>'rank')::int, x->>'date' DESC), '[]'::jsonb) FROM (
                     SELECT DISTINCT ON (y->>'type', y->>'date') y AS x FROM jsonb_array_elements(p.signals || coalesce(l->'signals', '[]'::jsonb)) y) z),
        tier = CASE WHEN (l->>'tier_rank')::int < coalesce(p.tier_rank, 99) THEN l->>'tier' ELSE p.tier END,
        tier_rank = least(coalesce(p.tier_rank, 99), (l->>'tier_rank')::int),
        last_signal_at = greatest(p.last_signal_at, nullif(l->>'last_signal_at', '')::date),
        data = p.data || coalesce(l->'columns', '{}'::jsonb), search_id = coalesce(p.search_id, sid), origins = (SELECT array_agg(DISTINCT x) FROM unnest(p.origins || '{advizorpro}'::text[]) x), updated_at = now()
      WHERE p.id = pid;
      UPDATE firm_lead_pool p SET why_now = (SELECT string_agg(x->>'line', E'\n' ORDER BY (x->>'rank')::int, x->>'date' DESC) FROM jsonb_array_elements(p.signals) x) WHERE p.id = pid;
      stacked := stacked + 1; CONTINUE;
    END IF;
    INSERT INTO firm_lead_pool (client_id, source, external_id, business_name, contact_name, title, phone, phone_normalized, email, city, state,
      is_business, data, status, list_kind, crd, tier, tier_rank, signals, why_now, fit_score, last_signal_at, origins, lane, search_id)
    VALUES (p_client_id, 'signal', coalesce(crd_, em, ph, l->>'name'), l->>'name', nullif(l->>'contact_name', ''), nullif(l->>'title', ''), nullif(l->>'phone', ''), ph, em,
      nullif(l->>'city', ''), nullif(upper(l->>'state'), ''), l->>'list' = 'firm', coalesce(l->'columns', '{}'::jsonb), 'new', l->>'list', crd_, l->>'tier', (l->>'tier_rank')::int,
      coalesce(l->'signals', '[]'::jsonb), l->>'why_now', nullif(l->>'fit_score', '')::numeric, nullif(l->>'last_signal_at', '')::date, '{advizorpro}',
      coalesce(nullif(l->>'lane', ''), CASE WHEN l->>'list' = 'candidate' THEN 'candidate' ELSE 'salary' END),
      sid);
    added := added + 1;
  END LOOP;

  FOR l IN SELECT * FROM jsonb_array_elements(coalesce(p_closures, '[]'::jsonb)) LOOP
    INSERT INTO firm_signal_closures (client_id, crd, email, phone, kind, detail, event_date, source)
    VALUES (p_client_id, nullif(l->>'crd', ''), nullif(lower(l->>'email'), ''), nullif(l->>'phone10', ''), l->>'kind', l->>'detail', nullif(l->>'date', '')::date, l->>'source');
    nclos := nclos + 1;
  END LOOP;

  IF s.client_id IS NOT NULL AND s.released_on = (now() AT TIME ZONE tz)::date AND extract(hour FROM now() AT TIME ZONE tz) < 21
     AND private.firm_is_dialing_day(p_client_id, (now() AT TIME ZONE tz)::date) THEN
    SELECT count(*) INTO today_n FROM firm_nl_bdr_leads WHERE client_id = p_client_id AND lead_source = 'signal'
      AND (created_at AT TIME ZONE tz)::date = (now() AT TIME ZONE tz)::date;
    moved := private.firm_signal_release_for(p_client_id);
  END IF;

  INSERT INTO firm_signal_pulls (client_id, source, received, added, stacked, skipped, moved_to_dialer, closures, shortfall_reason)
  VALUES (p_client_id, coalesce(p_source, 'claude_task'), jsonb_array_length(coalesce(p_leads, '[]'::jsonb)), added, stacked,
    jsonb_build_object('do_not_contact', dnc, 'already_working', working, 'invalid', bad), moved, nclos, NULL);
  RETURN jsonb_build_object('added', added, 'stacked', stacked, 'already_working', working, 'do_not_contact', dnc, 'invalid', bad, 'moved_to_dialer', moved, 'closures', nclos);
END $function$;
