-- 0116 · Recruiter accounts (Mike, Squarely Financial): week-by-week dialing days, short-list alert, overnight pull plan,
-- morning release, platform lead lists (paste box, job-alert emails). Was docs/pending-sql/20261223120000_dialing_weeks.sql.
-- Idempotent. Only recruiter accounts with an import key ever receive signal leads.

-- PENDING (Dec 23 2026, Niko): week-by-week dialing days + Jordan's weekly to-do. Not applied yet: waiting for the
-- other account's build to finish. Apply with the dialing-weeks branch, then move into drizzle/migrations with the next
-- free number. Rules mirror src/lib/dialingWeeks.ts (tested). Idempotent.

-- one row per account per week that someone set; weeks start Monday in the account's time zone
CREATE TABLE IF NOT EXISTS public.firm_dialing_weeks (
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  week_start date NOT NULL CHECK (extract(isodow FROM week_start) = 1),
  days smallint[] NOT NULL DEFAULT '{}',
  set_by uuid DEFAULT auth.uid(), set_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (client_id, week_start)
);
ALTER TABLE public.firm_dialing_weeks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "firm read" ON public.firm_dialing_weeks;
CREATE POLICY "firm read" ON public.firm_dialing_weeks FOR SELECT USING ((SELECT private.firm_all_access()) OR client_id = ANY ((SELECT private.firm_access_ids())::uuid[]));
GRANT SELECT ON public.firm_dialing_weeks TO authenticated;

-- that week's choice, else the account's default pattern (Mon–Fri when nothing is set)
CREATE OR REPLACE FUNCTION private.firm_dialing_days_for(p_client_id uuid, p_day date) RETURNS smallint[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(
    (SELECT days FROM firm_dialing_weeks WHERE client_id = p_client_id AND week_start = p_day - (extract(isodow FROM p_day)::int - 1)),
    (SELECT dialing_days FROM firm_recruiter_settings WHERE client_id = p_client_id),
    '{1,2,3,4,5}'::smallint[])
$$;
CREATE OR REPLACE FUNCTION private.firm_is_dialing_day(p_client_id uuid, p_day date) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT extract(dow FROM p_day)::smallint = ANY (private.firm_dialing_days_for(p_client_id, p_day))
$$;

-- set one week's days (admins/operators = Jordan, and the firm's managers = Mike); closes the matching to-do
CREATE OR REPLACE FUNCTION public.firm_set_dialing_week(p_client_id uuid, p_week_start date, p_days smallint[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL OR NOT (private.is_admin_or_operator(_uid) OR coalesce(private.firm_can_manage_team(_uid, p_client_id), false)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF extract(isodow FROM p_week_start) <> 1 THEN RAISE EXCEPTION 'Weeks start on Monday'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(coalesce(p_days, '{}')) d WHERE d < 0 OR d > 6) THEN RAISE EXCEPTION 'Days are 0 (Sunday) to 6 (Saturday)'; END IF;
  INSERT INTO firm_dialing_weeks (client_id, week_start, days, set_by, set_at)
  VALUES (p_client_id, p_week_start, (SELECT coalesce(array_agg(DISTINCT d ORDER BY d), '{}') FROM unnest(coalesce(p_days, '{}')) d), _uid, now())
  ON CONFLICT (client_id, week_start) DO UPDATE SET days = excluded.days, set_by = _uid, set_at = now();
  UPDATE nl_todos SET done_at = now(), updated_at = now()
   WHERE done_at IS NULL AND notes = format('dialing-week:%s:%s', p_client_id, p_week_start);
END $$;
GRANT EXECUTE ON FUNCTION public.firm_set_dialing_week(uuid, date, smallint[]) TO authenticated;

-- daily: put "Set next week's dialing days · <firm>" on the to-do list of whoever hosts that firm's weekly check-in
-- (Jordan), only for live recruiter accounts with signal leads on, only while next week isn't set, from the check-in
-- day (or 3 days before next week) — same rule as needsDialingTodo. One open item per account per week.
CREATE OR REPLACE FUNCTION public.firm_dialing_week_todos() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; today date; nxt date; host uuid; checkin date; due date; n int := 0; k text;
BEGIN
  FOR r IN SELECT c.id, c.business_name, coalesce(c.timezone, 'America/Los_Angeles') tz, s.addons
           FROM clients c JOIN firm_recruiter_settings s ON s.client_id = c.id
           WHERE c.firm_type = 'recruiter' AND NOT coalesce(c.is_demo, false) AND coalesce(c.status, '') = 'active' LOOP
    IF coalesce((r.addons->>'signal_leads')::boolean, true) = false THEN CONTINUE; END IF;
    today := (now() AT TIME ZONE r.tz)::date;
    nxt := today - (extract(isodow FROM today)::int - 1) + 7;
    IF EXISTS (SELECT 1 FROM firm_dialing_weeks WHERE client_id = r.id AND week_start = nxt AND days IS NOT NULL) THEN CONTINUE; END IF;
    SELECT ev.user_id, (ev.starts_at AT TIME ZONE r.tz)::date INTO host, checkin FROM bdr_calendar_events ev
     WHERE ev.client_id = r.id AND ev.meeting_kind = 'service' AND coalesce(ev.attendance, 'pending') NOT IN ('cancelled', 'rescheduled')
       AND (ev.starts_at AT TIME ZONE r.tz)::date >= nxt - 7 AND (ev.starts_at AT TIME ZONE r.tz)::date < nxt
     ORDER BY ev.starts_at LIMIT 1;
    IF host IS NULL THEN CONTINUE; END IF;               -- no weekly check-in this week: nobody to ask
    IF today < least(coalesce(checkin, nxt - 3), nxt - 3) THEN CONTINUE; END IF;
    due := CASE WHEN checkin IS NOT NULL AND checkin >= today THEN checkin ELSE nxt - 1 END;
    k := format('dialing-week:%s:%s', r.id, nxt);
    IF EXISTS (SELECT 1 FROM nl_todos WHERE notes = k) THEN CONTINUE; END IF;
    INSERT INTO nl_todos (user_id, list, title, notes, due_on, source, urgent, created_by)
    VALUES (host, 'service', format('Set next week''s dialing days · %s (week of %s)', r.business_name, to_char(nxt, 'Mon FMDD')), k, due, 'claude', false, NULL);
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.firm_dialing_week_todos() FROM PUBLIC, anon, authenticated;
DO $$ BEGIN
  PERFORM cron.unschedule('firm-dialing-week-todos') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'firm-dialing-week-todos');
  PERFORM cron.schedule('firm-dialing-week-todos', '17 * * * *', 'select public.firm_dialing_week_todos();');
END $$;

-- the import and the dialer load use the week's days
CREATE OR REPLACE FUNCTION public.firm_signal_ingest(p_client_id uuid, p_leads jsonb, p_closures jsonb, p_source text DEFAULT 'claude_task')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  l jsonb; pid uuid; bid uuid; added int := 0; stacked int := 0; dnc int := 0; working int := 0; bad int := 0;
  s firm_recruiter_settings; tz text; today_n int; moved int := 0; room int; ph text; em text; crd_ text; nclos int := 0;
BEGIN
  SELECT * INTO s FROM firm_recruiter_settings WHERE client_id = p_client_id;
  SELECT coalesce(timezone, 'America/Los_Angeles') INTO tz FROM clients WHERE id = p_client_id;
  FOR l IN SELECT * FROM jsonb_array_elements(coalesce(p_leads, '[]'::jsonb)) LOOP
    ph := nullif(l->>'phone10', ''); em := nullif(lower(l->>'email'), ''); crd_ := nullif(l->>'crd', '');
    IF coalesce(l->>'name', '') = '' THEN bad := bad + 1; CONTINUE; END IF;
    IF ph IS NOT NULL AND EXISTS (SELECT 1 FROM firm_dnc d WHERE d.client_id = p_client_id AND d.phone_normalized = ph) THEN dnc := dnc + 1; CONTINUE; END IF;
    -- already a lead in his dialer (not released): stack the signals there, never re-add
    SELECT id INTO bid FROM firm_nl_bdr_leads b WHERE b.client_id = p_client_id AND b.released_at IS NULL
      AND ((crd_ IS NOT NULL AND b.crd = crd_) OR (ph IS NOT NULL AND b.phone_normalized = ph) OR (em IS NOT NULL AND lower(b.email) = em)) LIMIT 1;
    IF bid IS NOT NULL THEN
      UPDATE firm_nl_bdr_leads SET why_now = concat_ws(E'\n', l->>'why_now', why_now), signal_tier = coalesce(signal_tier, l->>'tier'),
        signal_closed_at = NULL, signal_closed_reason = NULL,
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
        data = p.data || coalesce(l->'columns', '{}'::jsonb), origins = (SELECT array_agg(DISTINCT x) FROM unnest(p.origins || '{advizorpro}'::text[]) x), updated_at = now()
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
      CASE WHEN l->>'search_id' ~ '^[0-9a-f-]{36}$' THEN (l->>'search_id')::uuid END);
    added := added + 1;
  END LOOP;

  FOR l IN SELECT * FROM jsonb_array_elements(coalesce(p_closures, '[]'::jsonb)) LOOP
    INSERT INTO firm_signal_closures (client_id, crd, email, phone, kind, detail, event_date, source)
    VALUES (p_client_id, nullif(l->>'crd', ''), nullif(lower(l->>'email'), ''), nullif(l->>'phone10', ''), l->>'kind', l->>'detail', nullif(l->>'date', '')::date, l->>'source');
    nclos := nclos + 1;
  END LOOP;

  -- Dec 23 2026 (Niko): overnight pulls only fill the waiting list; the 7:45 AM release (firm_signal_morning_release)
  -- moves the best of all of them into the dialer together. A pull after that morning's release on a dialing day
  -- (Find more leads, a late pull) goes straight into the dialer up to the cap.
  IF s.client_id IS NOT NULL AND s.released_on = (now() AT TIME ZONE tz)::date AND extract(hour FROM now() AT TIME ZONE tz) < 21
     AND private.firm_is_dialing_day(p_client_id, (now() AT TIME ZONE tz)::date) THEN
    SELECT count(*) INTO today_n FROM firm_nl_bdr_leads WHERE client_id = p_client_id AND lead_source = 'signal'
      AND (created_at AT TIME ZONE tz)::date = (now() AT TIME ZONE tz)::date;
    -- Dec 23 2026 (Mike meeting): same lane split and tier rule as the morning release (private.firm_signal_release_for)
    moved := private.firm_signal_release_for(p_client_id);
  END IF;

  INSERT INTO firm_signal_pulls (client_id, source, received, added, stacked, skipped, moved_to_dialer, closures, shortfall_reason)
  VALUES (p_client_id, coalesce(p_source, 'claude_task'), jsonb_array_length(coalesce(p_leads, '[]'::jsonb)), added, stacked,
    jsonb_build_object('do_not_contact', dnc, 'already_working', working, 'invalid', bad), moved, nclos, NULL);
  RETURN jsonb_build_object('added', added, 'stacked', stacked, 'already_working', working, 'do_not_contact', dnc, 'invalid', bad, 'moved_to_dialer', moved, 'closures', nclos);
END $$;
REVOKE ALL ON FUNCTION public.firm_signal_ingest(uuid, jsonb, jsonb, text) FROM PUBLIC, anon, authenticated;

-- ── Short morning list (Dec 23 2026, Niko) ──
-- After the overnight pulls, at 8 AM account time on a dialing day, a list under the daily floor notifies Jordan
-- (the weekly check-in host, else every NewLight admin) in the admin app, and the sub-account shows
-- "NewLight is currently handling this" until later pulls fill it. Same rule as shortfallStatus in src/lib/dialingWeeks.ts.
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS shortfall_on date;
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS shortfall_loaded integer;
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS shortfall_resolved_at timestamptz;

CREATE OR REPLACE FUNCTION public.firm_signal_shortfall_check() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; today date; n_today int; host uuid; n int := 0; msg text;
BEGIN
  FOR r IN SELECT c.id, c.business_name, coalesce(c.timezone, 'America/Los_Angeles') tz, s.daily_min, s.shortfall_on, s.addons, s.import_key_hash
           FROM clients c JOIN firm_recruiter_settings s ON s.client_id = c.id
           WHERE c.firm_type = 'recruiter' AND NOT coalesce(c.is_demo, false) LOOP
    IF coalesce((r.addons->>'signal_leads')::boolean, true) = false OR r.import_key_hash IS NULL THEN CONTINUE; END IF;
    today := (now() AT TIME ZONE r.tz)::date;
    IF r.shortfall_on = today OR extract(hour FROM now() AT TIME ZONE r.tz) < 8 OR NOT private.firm_is_dialing_day(r.id, today) THEN CONTINUE; END IF;
    SELECT count(*) INTO n_today FROM firm_nl_bdr_leads WHERE client_id = r.id AND lead_source = 'signal' AND (created_at AT TIME ZONE r.tz)::date = today;
    IF n_today >= r.daily_min THEN CONTINUE; END IF;
    UPDATE firm_recruiter_settings SET shortfall_on = today, shortfall_loaded = n_today, shortfall_resolved_at = NULL WHERE client_id = r.id;
    msg := format('%s got %s of %s signal leads this morning (%s). %s', r.business_name, n_today, r.daily_min, to_char(today, 'Dy Mon FMDD'),
      coalesce((SELECT 'Last pull: ' || coalesce(shortfall_reason, format('%s received, %s new', received, added)) FROM firm_signal_pulls WHERE client_id = r.id ORDER BY created_at DESC LIMIT 1), 'No pull arrived overnight.'));
    SELECT ev.user_id INTO host FROM bdr_calendar_events ev WHERE ev.client_id = r.id AND ev.meeting_kind = 'service' AND ev.user_id IS NOT NULL ORDER BY ev.starts_at DESC LIMIT 1;
    IF host IS NOT NULL THEN
      INSERT INTO notifications (client_id, recipient_user_id, type, title, message, linked_type, linked_id)
      VALUES (NULL, host, 'signal_shortfall', format('Short lead list · %s', r.business_name), msg, 'client', r.id);
    ELSE
      INSERT INTO notifications (client_id, recipient_user_id, type, title, message, linked_type, linked_id)
      SELECT NULL, ur.user_id, 'signal_shortfall', format('Short lead list · %s', r.business_name), msg, 'client', r.id FROM user_roles ur WHERE ur.role = 'admin';
    END IF;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.firm_signal_shortfall_check() FROM PUBLIC, anon, authenticated;
DO $$ BEGIN
  PERFORM cron.unschedule('firm-signal-shortfall-hourly') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'firm-signal-shortfall-hourly');
  PERFORM cron.schedule('firm-signal-shortfall-hourly', '9 * * * *', 'select public.firm_signal_shortfall_check();');
END $$;

-- a later pull that fills the list clears the sub-account banner
CREATE OR REPLACE FUNCTION public.firm_signal_shortfall_clear() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE s record; tz text; n_today int;
BEGIN
  SELECT * INTO s FROM firm_recruiter_settings WHERE client_id = NEW.client_id;
  IF s.client_id IS NULL OR s.shortfall_on IS NULL OR s.shortfall_resolved_at IS NOT NULL THEN RETURN NEW; END IF;
  SELECT coalesce(timezone, 'America/Los_Angeles') INTO tz FROM clients WHERE id = NEW.client_id;
  IF s.shortfall_on <> (now() AT TIME ZONE tz)::date THEN RETURN NEW; END IF;
  SELECT count(*) INTO n_today FROM firm_nl_bdr_leads WHERE client_id = NEW.client_id AND lead_source = 'signal' AND (created_at AT TIME ZONE tz)::date = s.shortfall_on;
  IF n_today >= s.daily_min THEN UPDATE firm_recruiter_settings SET shortfall_resolved_at = now() WHERE client_id = NEW.client_id; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS firm_signal_shortfall_clear ON public.firm_signal_pulls;
CREATE TRIGGER firm_signal_shortfall_clear AFTER INSERT ON public.firm_signal_pulls FOR EACH ROW EXECUTE FUNCTION public.firm_signal_shortfall_clear();


-- ── Overnight pull plan + 7:45 AM release (Dec 23 2026, Niko) ──
-- Four full-enrichment pulls of 50 overnight, each in its own 5-hour usage window (about 2:30 PM, 7:30 PM, 12:30 AM,
-- 5:30 AM account time), then at 7:45 AM on a dialing day the best leads move into the dialer: the firms/candidates
-- split first, then the rest by tier up to the cap. Floor 200 (4 × 50), cap 350: more is better when usage allows.
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS released_on date;
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS pulls_per_night smallint NOT NULL DEFAULT 4;
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS leads_per_pull smallint NOT NULL DEFAULT 50;
ALTER TABLE public.firm_recruiter_settings ALTER COLUMN daily_min SET DEFAULT 200;
ALTER TABLE public.firm_recruiter_settings ALTER COLUMN firm_share SET DEFAULT 120;
ALTER TABLE public.firm_recruiter_settings ALTER COLUMN candidate_share SET DEFAULT 80;

-- same as private.firm_signal_claim, limited to one list (firm or candidate)
CREATE OR REPLACE FUNCTION private.firm_signal_claim_list(p_client_id uuid, p_count integer, p_rep uuid, p_list text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; n int := 0;
BEGIN
  IF p_rep IS NULL OR coalesce(p_count, 0) <= 0 THEN RETURN 0; END IF;
  FOR r IN SELECT p.* FROM firm_lead_pool p
    WHERE p.client_id = p_client_id AND p.source = 'signal' AND p.status = 'new' AND p.assigned_to IS NULL AND p.list_kind = p_list
      AND (p.phone_normalized IS NULL OR NOT EXISTS (SELECT 1 FROM firm_dnc d WHERE d.client_id = p_client_id AND d.phone_normalized = right(p.phone_normalized, 10)))
    ORDER BY p.tier_rank NULLS LAST, p.last_signal_at DESC NULLS LAST, p.fit_score DESC NULLS LAST, p.created_at
    LIMIT least(p_count, 500) FOR UPDATE SKIP LOCKED LOOP
    INSERT INTO firm_nl_bdr_leads (client_id, user_id, business_name, owner_name, phone, phone_normalized, email, city, state, crd,
      lead_source, source_type, list_name, status, pipeline_stage, notes, signal_tier, signal_list, why_now, signal_pool_id)
    VALUES (p_client_id, p_rep, coalesce(nullif(r.business_name, ''), nullif(r.contact_name, ''), 'Lead'), r.contact_name, r.phone,
      CASE WHEN length(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g')) >= 10 THEN right(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g'), 10) END,
      r.email, r.city, r.state, r.crd, 'signal', 'signal', CASE WHEN r.list_kind = 'candidate' THEN 'Candidate signals' ELSE 'Hiring signals' END,
      'new_lead', 'cold', r.why_now, r.tier, r.list_kind, r.why_now, r.id);
    UPDATE firm_lead_pool SET assigned_to = p_rep, status = 'working', updated_at = now() WHERE id = r.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.firm_signal_morning_release() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; today date; rep uuid; have int; f int; c int; rest int; n int := 0;
BEGIN
  FOR r IN SELECT s.*, coalesce(k.timezone, 'America/Los_Angeles') tz FROM firm_recruiter_settings s JOIN clients k ON k.id = s.client_id
           WHERE k.firm_type = 'recruiter' AND coalesce(k.status, '') <> 'archived' LOOP
    today := (now() AT TIME ZONE r.tz)::date;
    IF r.released_on = today OR (extract(hour FROM now() AT TIME ZONE r.tz) * 60 + extract(minute FROM now() AT TIME ZONE r.tz)) < 7 * 60 + 45
       OR NOT private.firm_is_dialing_day(r.client_id, today) THEN CONTINUE; END IF;
    rep := private.firm_signal_owner(r.client_id);
    SELECT count(*) INTO have FROM firm_nl_bdr_leads WHERE client_id = r.client_id AND lead_source = 'signal' AND (created_at AT TIME ZONE r.tz)::date = today;
    f := private.firm_signal_claim_list(r.client_id, greatest(0, least(r.firm_share, r.daily_max - have)), rep, 'firm');
    c := private.firm_signal_claim_list(r.client_id, greatest(0, least(r.candidate_share, r.daily_max - have - f)), rep, 'candidate');
    rest := greatest(0, r.daily_max - have - f - c);
    IF rest > 0 THEN rest := private.firm_signal_claim(r.client_id, rest, rep); END IF;
    UPDATE firm_recruiter_settings SET released_on = today WHERE client_id = r.client_id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.firm_signal_morning_release() FROM PUBLIC, anon, authenticated;
DO $$ BEGIN
  PERFORM cron.unschedule('firm-signal-morning-release') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'firm-signal-morning-release');
  PERFORM cron.schedule('firm-signal-morning-release', '*/15 * * * *', 'select public.firm_signal_morning_release();');
END $$;

-- ── Lead platforms: AdvizorPro (core) + CFP Board, Indeed, LinkedIn pasted lists (Dec 23 2026, Niko) ──
-- Every signal lead keeps every platform that found it. Pasted job posts that aren't already a lead wait as
-- 'needs_enrichment' (no phone yet) and are looked up first by that night's AdvizorPro pull, which fills in the CRD and
-- phone and makes them callable. Order everywhere: tier, then AdvizorPro-confirmed, then more platforms, then newest
-- (compareSignalLeads in src/lib/signalSources.ts).
ALTER TABLE public.firm_lead_pool ADD COLUMN IF NOT EXISTS origins text[] NOT NULL DEFAULT '{}';
-- pasted posts waiting for a phone ('needs_enrichment') and ones merged into an AdvizorPro lead ('merged')
ALTER TABLE public.firm_lead_pool DROP CONSTRAINT IF EXISTS firm_lead_pool_status_check;
ALTER TABLE public.firm_lead_pool ADD CONSTRAINT firm_lead_pool_status_check
  CHECK (status IN ('new', 'working', 'callback', 'booked', 'not_interested', 'dnc', 'dead', 'needs_enrichment', 'merged'));
ALTER TABLE public.nl_bdr_leads ADD COLUMN IF NOT EXISTS signal_origins text[];
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS signal_origins text[];
UPDATE public.firm_lead_pool SET origins = '{advizorpro}' WHERE source = 'signal' AND origins = '{}';
UPDATE public.firm_nl_bdr_leads SET signal_origins = '{advizorpro}' WHERE lead_source = 'signal' AND signal_origins IS NULL;

-- claims carry the platforms onto the dialer lead and use the platform-aware order
CREATE OR REPLACE FUNCTION private.firm_signal_claim(p_client_id uuid, p_count integer, p_rep uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
      r.email, r.city, r.state, r.crd, 'signal', 'signal', CASE WHEN r.list_kind = 'candidate' THEN 'Candidate signals' ELSE 'Hiring signals' END,
      'new_lead', 'cold', r.why_now, r.tier, r.list_kind, r.why_now, r.id, CASE WHEN cardinality(r.origins) > 0 THEN r.origins ELSE '{advizorpro}' END,
      coalesce(r.lane, CASE WHEN r.list_kind = 'candidate' THEN 'candidate' ELSE 'salary' END), r.search_id);
    UPDATE firm_lead_pool SET assigned_to = p_rep, status = 'working', updated_at = now() WHERE id = r.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
CREATE OR REPLACE FUNCTION private.firm_signal_claim_list(p_client_id uuid, p_count integer, p_rep uuid, p_list text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
      r.email, r.city, r.state, r.crd, 'signal', 'signal', CASE WHEN r.list_kind = 'candidate' THEN 'Candidate signals' ELSE 'Hiring signals' END,
      'new_lead', 'cold', r.why_now, r.tier, r.list_kind, r.why_now, r.id, CASE WHEN cardinality(r.origins) > 0 THEN r.origins ELSE '{advizorpro}' END,
      coalesce(r.lane, CASE WHEN r.list_kind = 'candidate' THEN 'candidate' ELSE 'salary' END), r.search_id);
    UPDATE firm_lead_pool SET assigned_to = p_rep, status = 'working', updated_at = now() WHERE id = r.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- AdvizorPro pull results fill in pasted job posts that were waiting for a phone (same firm name + state)
CREATE OR REPLACE FUNCTION public.firm_signal_enrich_match() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE w record;
BEGIN
  IF NEW.source <> 'signal' OR NEW.status <> 'new' OR NOT ('advizorpro' = ANY (NEW.origins) OR cardinality(NEW.origins) = 0) THEN RETURN NEW; END IF;
  FOR w IN SELECT * FROM firm_lead_pool p WHERE p.client_id = NEW.client_id AND p.status = 'needs_enrichment' AND p.id <> NEW.id
      AND lower(regexp_replace(p.business_name, '[^a-z0-9]', '', 'gi')) = lower(regexp_replace(NEW.business_name, '[^a-z0-9]', '', 'gi'))
      AND (p.state IS NULL OR NEW.state IS NULL OR upper(p.state) = upper(NEW.state)) LOOP
    NEW.signals := NEW.signals || w.signals;
    NEW.origins := (SELECT array_agg(DISTINCT x) FROM unnest(NEW.origins || w.origins || '{advizorpro}'::text[]) x);
    NEW.why_now := concat_ws(E'\n', NEW.why_now, w.why_now);
    NEW.tier_rank := least(coalesce(NEW.tier_rank, 99), coalesce(w.tier_rank, 99));
    NEW.tier := CASE WHEN coalesce(w.tier_rank, 99) < coalesce(NEW.tier_rank, 99) THEN w.tier ELSE NEW.tier END;
    NEW.data := w.data || NEW.data;
    UPDATE firm_lead_pool SET status = 'merged', closed_at = now(), closed_reason = 'Matched by the AdvizorPro pull' WHERE id = w.id;
  END LOOP;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS firm_signal_enrich_match ON public.firm_lead_pool;
CREATE TRIGGER firm_signal_enrich_match BEFORE INSERT ON public.firm_lead_pool FOR EACH ROW EXECUTE FUNCTION public.firm_signal_enrich_match();
-- the AdvizorPro pull's new rows are AdvizorPro rows
ALTER TABLE public.firm_lead_pool ALTER COLUMN origins SET DEFAULT '{}';

-- pasted lists (rows already read in the browser by parsePaste; nothing is scraped)
CREATE OR REPLACE FUNCTION public.firm_signal_paste(p_client_id uuid, p_origin text, p_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); r jsonb; nm text; st text; key text; bid uuid; pid uuid; sig jsonb; v_tier text; v_rank int; v_kind text;
  added int := 0; waiting int := 0; on_dialer int := 0; on_list int := 0; bad int := 0; ph text;
BEGIN
  -- signed-in users with access, or the service role (signal-import's job-alert emails, read by the firm's own Claude)
  IF NOT (coalesce(auth.role(), '') = 'service_role' OR (_uid IS NOT NULL AND (private.is_admin_or_operator(_uid) OR coalesce(private.user_has_client_access(_uid, p_client_id), false)))) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF p_origin NOT IN ('cfp_board', 'indeed', 'linkedin') THEN RAISE EXCEPTION 'Pick CFP Board, Indeed or LinkedIn'; END IF;
  IF jsonb_array_length(coalesce(p_rows, '[]')) > 1000 THEN RAISE EXCEPTION 'Paste at most 1,000 rows at a time'; END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(coalesce(p_rows, '[]')) LOOP
    nm := nullif(trim(r->>'name'), ''); st := nullif(upper(trim(r->>'state')), '');
    IF nm IS NULL THEN bad := bad + 1; CONTINUE; END IF;
    v_kind := CASE WHEN r->>'kind' = 'people' THEN 'candidate' ELSE 'firm' END;
    v_tier := CASE WHEN v_kind = 'firm' THEN 'A' ELSE 'B' END; v_rank := CASE WHEN v_kind = 'firm' THEN 1 ELSE 2 END;
    sig := jsonb_build_object('type', CASE WHEN v_kind = 'firm' THEN 'job_post' ELSE 'linkedin_match' END, 'label', r->>'why_now', 'date', to_char(now(), 'YYYY-MM-DD'),
      'source', p_origin, 'url', r->>'url', 'tier', v_tier, 'rank', v_rank, 'line', r->>'why_now');
    key := lower(regexp_replace(nm, '[^a-z0-9]', '', 'gi'));
    ph := CASE WHEN length(regexp_replace(coalesce(r->>'phone', ''), '\D', '', 'g')) >= 10 THEN right(regexp_replace(r->>'phone', '\D', '', 'g'), 10) END;
    -- already a lead in his dialer: stack it there and flag the extra platform
    SELECT id INTO bid FROM firm_nl_bdr_leads b WHERE b.client_id = p_client_id AND b.released_at IS NULL
      AND lower(regexp_replace(b.business_name, '[^a-z0-9]', '', 'gi')) = key AND (st IS NULL OR b.state IS NULL OR upper(b.state) = st) LIMIT 1;
    IF bid IS NOT NULL THEN
      UPDATE firm_nl_bdr_leads SET why_now = concat_ws(E'\n', r->>'why_now', why_now),
        signal_origins = (SELECT array_agg(DISTINCT x) FROM unnest(coalesce(signal_origins, '{}') || ARRAY[p_origin]) x), updated_at = now()
      WHERE id = bid AND (why_now IS NULL OR position(r->>'why_now' in why_now) = 0);
      on_dialer := on_dialer + 1; CONTINUE;
    END IF;
    -- already on a list (waiting or needs a phone): stack
    SELECT id INTO pid FROM firm_lead_pool p WHERE p.client_id = p_client_id AND p.source = 'signal' AND p.status IN ('new', 'working', 'needs_enrichment')
      AND lower(regexp_replace(p.business_name, '[^a-z0-9]', '', 'gi')) = key AND (st IS NULL OR p.state IS NULL OR upper(p.state) = st) LIMIT 1;
    IF pid IS NOT NULL THEN
      UPDATE firm_lead_pool SET signals = signals || jsonb_build_array(sig), origins = (SELECT array_agg(DISTINCT x) FROM unnest(origins || ARRAY[p_origin]) x),
        why_now = concat_ws(E'\n', r->>'why_now', why_now), tier = CASE WHEN v_rank < coalesce(tier_rank, 99) THEN v_tier ELSE tier END, tier_rank = least(coalesce(tier_rank, 99), v_rank), last_signal_at = current_date, updated_at = now()
      WHERE id = pid;
      on_list := on_list + 1; CONTINUE;
    END IF;
    INSERT INTO firm_lead_pool (client_id, source, external_id, business_name, contact_name, title, phone, phone_normalized, email, city, state,
      is_business, data, status, list_kind, tier, tier_rank, signals, why_now, last_signal_at, origins, lane)
    VALUES (p_client_id, 'signal', p_origin || ':' || key || ':' || coalesce(st, ''), nm, nullif(r->>'contact_name', ''), nullif(r->>'title', ''), nullif(r->>'phone', ''), ph,
      nullif(lower(r->>'email'), ''), nullif(r->>'city', ''), st, v_kind = 'firm',
      jsonb_strip_nulls(jsonb_build_object('job_title', r->>'title', 'pay', r->>'pay', 'posted', r->>'posted', 'link', r->>'url', 'remote', (r->>'remote')::boolean)),
      CASE WHEN ph IS NULL THEN 'needs_enrichment' ELSE 'new' END, v_kind, v_tier, v_rank, jsonb_build_array(sig), r->>'why_now', current_date, ARRAY[p_origin],
      CASE WHEN v_kind = 'candidate' THEN 'candidate' ELSE 'salary' END)
    ON CONFLICT (client_id, source, external_id) WHERE external_id IS NOT NULL DO NOTHING;
    IF NOT FOUND THEN on_list := on_list + 1; CONTINUE; END IF;  -- pasted before and already handled
    IF ph IS NULL THEN waiting := waiting + 1; ELSE added := added + 1; END IF;
  END LOOP;
  RETURN jsonb_build_object('added', added, 'needs_phone', waiting, 'stacked_on_dialer_leads', on_dialer, 'stacked_on_waiting', on_list, 'skipped', bad);
END $$;
GRANT EXECUTE ON FUNCTION public.firm_signal_paste(uuid, text, jsonb) TO authenticated;

-- what tonight's pull should look up first (pasted posts without a phone)
CREATE OR REPLACE FUNCTION public.firm_signal_to_enrich(p_client_id uuid, p_limit integer DEFAULT 100)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('name', business_name, 'city', city, 'state', state, 'title', title, 'platforms', origins, 'list', list_kind) ORDER BY created_at), '[]'::jsonb)
  FROM (SELECT * FROM firm_lead_pool WHERE client_id = p_client_id AND status = 'needs_enrichment' ORDER BY created_at LIMIT least(coalesce(p_limit, 100), 500)) x
$$;
REVOKE ALL ON FUNCTION public.firm_signal_to_enrich(uuid, integer) FROM PUBLIC, anon, authenticated;

-- Dec 29 2026 (found in testing): user_has_client_access can return NULL for someone with no role (get_employee_client_id
-- is NULL), and NOT(NULL) let them through these two checks. Same functions, with the check made strict.

CREATE OR REPLACE FUNCTION public.firm_claim_signal_leads(p_client_id uuid, p_count integer DEFAULT 25)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT (private.is_admin_or_operator(_uid) OR coalesce(private.user_has_client_access(_uid, p_client_id), false)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  RETURN private.firm_signal_claim(p_client_id, least(greatest(coalesce(p_count, 25), 1), 100),
    CASE WHEN private.is_admin_or_operator(_uid) THEN coalesce(private.firm_signal_owner(p_client_id), _uid) ELSE _uid END);
END $function$;

CREATE OR REPLACE FUNCTION public.firm_signal_summary(p_client_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _uid uuid := auth.uid(); out jsonb;
BEGIN
  IF _uid IS NULL OR NOT (private.is_admin_or_operator(_uid) OR coalesce(private.user_has_client_access(_uid, p_client_id), false)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  SELECT jsonb_build_object(
    'waiting', coalesce((SELECT jsonb_object_agg(coalesce(tier, 'none'), c) FROM (SELECT tier, count(*) c FROM firm_lead_pool WHERE client_id = p_client_id AND source = 'signal' AND status = 'new' AND assigned_to IS NULL GROUP BY tier) x), '{}'::jsonb),
    'waiting_firms', (SELECT count(*) FROM firm_lead_pool WHERE client_id = p_client_id AND source = 'signal' AND status = 'new' AND assigned_to IS NULL AND list_kind = 'firm'),
    'waiting_candidates', (SELECT count(*) FROM firm_lead_pool WHERE client_id = p_client_id AND source = 'signal' AND status = 'new' AND assigned_to IS NULL AND list_kind = 'candidate'),
    'in_dialer_today', (SELECT count(*) FROM firm_nl_bdr_leads l JOIN clients c ON c.id = l.client_id WHERE l.client_id = p_client_id AND l.lead_source = 'signal'
                          AND (l.created_at AT TIME ZONE coalesce(c.timezone, 'America/Los_Angeles'))::date = (now() AT TIME ZONE coalesce(c.timezone, 'America/Los_Angeles'))::date),
    'last_pull', (SELECT to_jsonb(p) FROM firm_signal_pulls p WHERE p.client_id = p_client_id ORDER BY created_at DESC LIMIT 1),
    'key_set_at', (SELECT import_key_set_at FROM firm_recruiter_settings WHERE client_id = p_client_id),
    'closed_flags', (SELECT count(*) FROM firm_nl_bdr_leads WHERE client_id = p_client_id AND signal_closed_at IS NOT NULL AND released_at IS NULL AND closed_out_at IS NULL)
  ) INTO out;
  RETURN out;
END $function$;
