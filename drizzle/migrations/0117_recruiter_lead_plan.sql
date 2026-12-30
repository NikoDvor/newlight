-- 0117 · Mike's lead plan after the Dec 23 2026 meeting (lanes, weekly lead mix, job searches, email drip plan).
-- Was docs/pending-sql/20261223190000_mike_meeting_plan.sql. Idempotent. The email drip only plans; nothing sends.

-- PENDING (Dec 23 2026, Niko, after the Mike meeting). Apply AFTER 20261223120000_dialing_weeks.sql, with the
-- dialing-weeks branch, once the other account's build is merged. Nothing here runs until applied. Idempotent.
--   1. 40 business leads a day: 24 salary-role firms + 16 M&A firms (ratio set weekly), 2 batches of 20, A-tier only
--   2. lanes on every signal lead: salary | ma | candidate (candidates belong to a job search)
--   3. job searches (job orders) with what the client wants; weekly candidate runs + urgent runs; LinkedIn post to-dos
--   4. email drip plan (4/3/2/1 then quarterly, CFP Board businesses first, 800/day cap) — PLANS ONLY, sends nothing
-- Pure rules mirrored in src/lib/leadPlan.ts, src/lib/searches.ts, src/lib/emailDrip.ts (tested).

-- ── 1. settings ──
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS ma_pct smallint NOT NULL DEFAULT 40 CHECK (ma_pct BETWEEN 0 AND 100);
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS min_tier text NOT NULL DEFAULT 'A' CHECK (min_tier IN ('A', 'B', 'C', 'any'));
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS fill_short_with_b boolean NOT NULL DEFAULT false;
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS search_run_dow smallint NOT NULL DEFAULT 1 CHECK (search_run_dow BETWEEN 0 AND 6);
ALTER TABLE public.firm_recruiter_settings ALTER COLUMN daily_min SET DEFAULT 40;
ALTER TABLE public.firm_recruiter_settings ALTER COLUMN daily_max SET DEFAULT 40;
ALTER TABLE public.firm_recruiter_settings ALTER COLUMN firm_share SET DEFAULT 40;      -- business leads a day (salary + M&A)
ALTER TABLE public.firm_recruiter_settings ALTER COLUMN candidate_share SET DEFAULT 50; -- candidate leads per weekly run, split across open searches
ALTER TABLE public.firm_recruiter_settings ALTER COLUMN pulls_per_night SET DEFAULT 2;
ALTER TABLE public.firm_recruiter_settings ALTER COLUMN leads_per_pull SET DEFAULT 20;

-- weekly lead mix, set in the weekly check-in (Jordan) from the month's revenue trend
ALTER TABLE public.firm_dialing_weeks ADD COLUMN IF NOT EXISTS ma_pct smallint CHECK (ma_pct BETWEEN 0 AND 100);
ALTER TABLE public.firm_dialing_weeks ADD COLUMN IF NOT EXISTS ma_revenue numeric;
ALTER TABLE public.firm_dialing_weeks ADD COLUMN IF NOT EXISTS salary_revenue numeric;
ALTER TABLE public.firm_dialing_weeks ALTER COLUMN days DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.firm_set_lead_mix(p_client_id uuid, p_week_start date, p_ma_pct smallint, p_ma_revenue numeric DEFAULT NULL, p_salary_revenue numeric DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); tz text; this_week date;
BEGIN
  IF _uid IS NULL OR NOT (private.is_admin_or_operator(_uid) OR coalesce(private.firm_can_manage_team(_uid, p_client_id), false)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF extract(isodow FROM p_week_start) <> 1 THEN RAISE EXCEPTION 'Weeks start on Monday'; END IF;
  IF p_ma_pct IS NULL OR p_ma_pct < 0 OR p_ma_pct > 100 THEN RAISE EXCEPTION 'M&A share is 0 to 100%%'; END IF;
  INSERT INTO firm_dialing_weeks (client_id, week_start, days, ma_pct, ma_revenue, salary_revenue, set_by, set_at)
  VALUES (p_client_id, p_week_start, NULL, p_ma_pct, p_ma_revenue, p_salary_revenue, _uid, now())
  ON CONFLICT (client_id, week_start) DO UPDATE SET ma_pct = excluded.ma_pct, ma_revenue = coalesce(excluded.ma_revenue, firm_dialing_weeks.ma_revenue),
    salary_revenue = coalesce(excluded.salary_revenue, firm_dialing_weeks.salary_revenue), set_by = _uid, set_at = now();
  SELECT coalesce(timezone, 'America/Los_Angeles') INTO tz FROM clients WHERE id = p_client_id;
  this_week := (now() AT TIME ZONE tz)::date - (extract(isodow FROM (now() AT TIME ZONE tz)::date)::int - 1);
  -- the current week's (or the newest past week's) mix is the one the release uses
  IF p_week_start <= this_week + 7 THEN UPDATE firm_recruiter_settings SET ma_pct = p_ma_pct, updated_at = now() WHERE client_id = p_client_id; END IF;
END $$;
GRANT EXECUTE ON FUNCTION public.firm_set_lead_mix(uuid, date, smallint, numeric, numeric) TO authenticated;

-- a week row made only for the lead mix keeps the default dialing days
CREATE OR REPLACE FUNCTION private.firm_dialing_days_for(p_client_id uuid, p_day date) RETURNS smallint[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(
    (SELECT days FROM firm_dialing_weeks WHERE client_id = p_client_id AND week_start = p_day - (extract(isodow FROM p_day)::int - 1) AND days IS NOT NULL),
    (SELECT dialing_days FROM firm_recruiter_settings WHERE client_id = p_client_id),
    '{1,2,3,4,5}'::smallint[])
$$;

-- ── 2. lanes ──
ALTER TABLE public.firm_lead_pool ADD COLUMN IF NOT EXISTS lane text CHECK (lane IN ('salary', 'ma', 'candidate'));
ALTER TABLE public.firm_lead_pool ADD COLUMN IF NOT EXISTS search_id uuid;
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS signal_lane text;
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS search_id uuid;
ALTER TABLE public.nl_bdr_leads ADD COLUMN IF NOT EXISTS signal_lane text;
ALTER TABLE public.nl_bdr_leads ADD COLUMN IF NOT EXISTS search_id uuid;
UPDATE public.firm_lead_pool SET lane = CASE WHEN list_kind = 'candidate' THEN 'candidate' ELSE 'salary' END WHERE source = 'signal' AND lane IS NULL;

-- move the next n leads of one lane (tier rank <= p_max_rank) into the dialer
CREATE OR REPLACE FUNCTION private.firm_signal_claim_lane(p_client_id uuid, p_count integer, p_rep uuid, p_lane text, p_max_rank integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
             ELSE coalesce('Candidates · ' || (SELECT q.title FROM firm_searches q WHERE q.id = r.search_id), 'Candidates') END;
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
END $$;

-- fill today's dialer for one account: salary and M&A to their split of the daily business number (A-tier only unless
-- settings allow lower), optional B top-up on short days, then candidates from open searches
CREATE OR REPLACE FUNCTION private.firm_signal_release_for(p_client_id uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE s firm_recruiter_settings; tz text; today date; rep uuid; mx int; ma_n int; sal_n int; h_sal int; h_ma int; h_c int; m int := 0;
BEGIN
  SELECT * INTO s FROM firm_recruiter_settings WHERE client_id = p_client_id;
  IF NOT FOUND THEN RETURN 0; END IF;
  SELECT coalesce(timezone, 'America/Los_Angeles') INTO tz FROM clients WHERE id = p_client_id;
  today := (now() AT TIME ZONE tz)::date;
  rep := private.firm_signal_owner(p_client_id);
  IF rep IS NULL THEN RETURN 0; END IF;
  mx := CASE s.min_tier WHEN 'A' THEN 1 WHEN 'B' THEN 2 WHEN 'C' THEN 3 ELSE 99 END;
  ma_n := round(coalesce(s.firm_share, 40) * coalesce(s.ma_pct, 40) / 100.0);
  sal_n := coalesce(s.firm_share, 40) - ma_n;
  SELECT count(*) FILTER (WHERE coalesce(signal_lane, 'salary') = 'salary'), count(*) FILTER (WHERE signal_lane = 'ma'), count(*) FILTER (WHERE signal_lane = 'candidate')
    INTO h_sal, h_ma, h_c FROM firm_nl_bdr_leads
   WHERE client_id = p_client_id AND lead_source = 'signal' AND (created_at AT TIME ZONE tz)::date = today;
  m := m + private.firm_signal_claim_lane(p_client_id, sal_n - h_sal, rep, 'salary', mx);
  m := m + private.firm_signal_claim_lane(p_client_id, ma_n - h_ma, rep, 'ma', mx);
  IF s.fill_short_with_b AND mx < 2 THEN
    SELECT count(*) FILTER (WHERE coalesce(signal_lane, 'salary') = 'salary'), count(*) FILTER (WHERE signal_lane = 'ma')
      INTO h_sal, h_ma FROM firm_nl_bdr_leads WHERE client_id = p_client_id AND lead_source = 'signal' AND (created_at AT TIME ZONE tz)::date = today;
    m := m + private.firm_signal_claim_lane(p_client_id, sal_n - h_sal, rep, 'salary', 2);
    m := m + private.firm_signal_claim_lane(p_client_id, ma_n - h_ma, rep, 'ma', 2);
  END IF;
  -- candidates are already sized by the search runs; release what's waiting, up to one run's worth a day
  m := m + private.firm_signal_claim_lane(p_client_id, coalesce(s.candidate_share, 50) - h_c, rep, 'candidate', 99);
  RETURN m;
END $$;

CREATE OR REPLACE FUNCTION public.firm_signal_morning_release() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; today date; n int := 0;
BEGIN
  FOR r IN SELECT s.client_id, s.released_on, coalesce(k.timezone, 'America/Los_Angeles') tz FROM firm_recruiter_settings s JOIN clients k ON k.id = s.client_id
           WHERE k.firm_type = 'recruiter' AND coalesce(k.status, '') <> 'archived' AND NOT coalesce(k.is_demo, false) LOOP
    today := (now() AT TIME ZONE r.tz)::date;
    IF r.released_on = today OR (extract(hour FROM now() AT TIME ZONE r.tz) * 60 + extract(minute FROM now() AT TIME ZONE r.tz)) < 7 * 60 + 45
       OR NOT private.firm_is_dialing_day(r.client_id, today) THEN CONTINUE; END IF;
    PERFORM private.firm_signal_release_for(r.client_id);
    UPDATE firm_recruiter_settings SET released_on = today WHERE client_id = r.client_id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.firm_signal_morning_release() FROM PUBLIC, anon, authenticated;

-- short-list check counts business leads only (candidates come from weekly search runs)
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
    SELECT count(*) INTO n_today FROM firm_nl_bdr_leads WHERE client_id = r.id AND lead_source = 'signal' AND coalesce(signal_lane, 'salary') <> 'candidate'
       AND (created_at AT TIME ZONE r.tz)::date = today;
    IF n_today >= r.daily_min THEN CONTINUE; END IF;
    UPDATE firm_recruiter_settings SET shortfall_on = today, shortfall_loaded = n_today, shortfall_resolved_at = NULL WHERE client_id = r.id;
    msg := format('%s got %s of %s business leads this morning (%s). %s', r.business_name, n_today, r.daily_min, to_char(today, 'Dy Mon FMDD'),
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

-- ── 3. job searches ──
CREATE TABLE IF NOT EXISTS public.firm_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  hiring_firm text NOT NULL,
  household_id uuid,                                  -- the hiring firm's profile (firm_households kind 'business'), when linked
  title text NOT NULL,
  location text, remote boolean NOT NULL DEFAULT false,
  comp_min numeric, comp_max numeric,
  requirements jsonb NOT NULL DEFAULT '{}'::jsonb,    -- licenses, designations, min_years, firm_types, states, aum_per_rep_min, must_haves, nice_to_haves, avoid
  weight smallint NOT NULL DEFAULT 1 CHECK (weight BETWEEN 1 AND 5),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'on_hold', 'filled', 'closed')),
  urgent_until date,
  confidential boolean NOT NULL DEFAULT true,
  can_name_client boolean NOT NULL DEFAULT false,     -- written OK to name the client in LinkedIn posts
  opened_at timestamptz NOT NULL DEFAULT now(), filled_at timestamptz, closed_at timestamptz,
  created_by uuid DEFAULT auth.uid(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS firm_searches_client ON public.firm_searches (client_id, status);
ALTER TABLE public.firm_searches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "firm read" ON public.firm_searches;
CREATE POLICY "firm read" ON public.firm_searches FOR SELECT USING ((SELECT private.firm_all_access()) OR client_id = ANY ((SELECT private.firm_access_ids())::uuid[]));
DROP POLICY IF EXISTS "firm write" ON public.firm_searches;
CREATE POLICY "firm write" ON public.firm_searches FOR ALL
  USING ((SELECT private.firm_all_access()) OR private.firm_can_manage_team(auth.uid(), client_id))
  WITH CHECK ((SELECT private.firm_all_access()) OR private.firm_can_manage_team(auth.uid(), client_id));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.firm_searches TO authenticated;

-- stamps + LinkedIn post to-dos (new job, job closed, role filled) for whoever hosts the weekly check-in (Jordan)
CREATE OR REPLACE FUNCTION public.firm_searches_events() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE ev text; host uuid; firmname text; who text; k text;
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'filled' THEN NEW.filled_at := coalesce(NEW.filled_at, now()); END IF;
    IF NEW.status = 'closed' THEN NEW.closed_at := coalesce(NEW.closed_at, now()); END IF;
  END IF;
  ev := CASE WHEN TG_OP = 'INSERT' AND NEW.status = 'open' THEN 'new'
             WHEN TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('filled', 'closed') THEN NEW.status END;
  IF ev IS NULL THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM clients WHERE id = NEW.client_id AND coalesce(is_demo, false)) THEN RETURN NEW; END IF;
  SELECT business_name INTO firmname FROM clients WHERE id = NEW.client_id;
  SELECT e.user_id INTO host FROM bdr_calendar_events e WHERE e.client_id = NEW.client_id AND e.meeting_kind = 'service' AND e.user_id IS NOT NULL ORDER BY e.starts_at DESC LIMIT 1;
  IF host IS NULL THEN RETURN NEW; END IF;
  who := CASE WHEN NEW.can_name_client AND NOT NEW.confidential THEN NEW.hiring_firm ELSE 'confidential client, don''t name them' END;
  k := format('search-post:%s:%s', NEW.id, ev);
  IF NOT EXISTS (SELECT 1 FROM nl_todos WHERE notes = k) THEN
    INSERT INTO nl_todos (user_id, list, title, notes, due_on, source, urgent, created_by)
    VALUES (host, 'service', format('LinkedIn post for %s · %s: %s (%s)', firmname,
      CASE ev WHEN 'new' THEN 'new search' WHEN 'filled' THEN 'role filled' ELSE 'search closed' END, NEW.title, who), k, current_date + 1, 'claude', false, NULL);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS firm_searches_events ON public.firm_searches;
CREATE TRIGGER firm_searches_events BEFORE INSERT OR UPDATE ON public.firm_searches FOR EACH ROW EXECUTE FUNCTION public.firm_searches_events();

-- what the nightly pull should look for (signal-import status): open searches, each one's share of the weekly run,
-- and whether today is a run day (the weekly run day, or an urgent search)
CREATE OR REPLACE FUNCTION public.firm_search_runs(p_client_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH s AS (SELECT * FROM firm_recruiter_settings WHERE client_id = p_client_id),
  tz AS (SELECT coalesce(timezone, 'America/Los_Angeles') z FROM clients WHERE id = p_client_id),
  today AS (SELECT (now() AT TIME ZONE (SELECT z FROM tz))::date d),
  o AS (SELECT * FROM firm_searches WHERE client_id = p_client_id AND status = 'open'),
  tot AS (SELECT coalesce(sum(weight), 0) w FROM o)
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'search_id', o.id, 'title', o.title, 'hiring_firm', CASE WHEN o.confidential THEN NULL ELSE o.hiring_firm END, 'location', o.location, 'remote', o.remote,
      'comp_min', o.comp_min, 'comp_max', o.comp_max, 'requirements', o.requirements,
      'urgent', o.urgent_until IS NOT NULL AND o.urgent_until >= (SELECT d FROM today),
      'run_today', (extract(dow FROM (SELECT d FROM today))::smallint = (SELECT search_run_dow FROM s)) OR (o.urgent_until IS NOT NULL AND o.urgent_until >= (SELECT d FROM today)),
      'quota', CASE WHEN (SELECT w FROM tot) = 0 THEN 0 ELSE round(coalesce((SELECT candidate_share FROM s), 50) * o.weight::numeric / (SELECT w FROM tot)) END
    ) ORDER BY o.opened_at), '[]'::jsonb)
  FROM o
$$;
REVOKE ALL ON FUNCTION public.firm_search_runs(uuid) FROM PUBLIC, anon, authenticated;

-- ── 4. email drip plan (sends nothing; a sender is connected later: Loxo sequences or sending inboxes) ──
CREATE TABLE IF NOT EXISTS public.firm_email_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  pool_id uuid REFERENCES public.firm_lead_pool(id) ON DELETE SET NULL,
  email text NOT NULL,
  lane text, origin text,
  priority smallint NOT NULL DEFAULT 3,               -- 1 CFP Board job post, 2 Indeed / LinkedIn, 3 AdvizorPro
  step smallint NOT NULL DEFAULT 0,                   -- emails sent so far
  enrolled_on date NOT NULL DEFAULT current_date,
  next_due date NOT NULL DEFAULT current_date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'quarterly', 'replied', 'booked', 'unsubscribed', 'bounced', 'stopped')),
  last_sent_at timestamptz,
  UNIQUE (client_id, email)
);
ALTER TABLE public.firm_email_enrollments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "firm read" ON public.firm_email_enrollments;
CREATE POLICY "firm read" ON public.firm_email_enrollments FOR SELECT USING ((SELECT private.firm_all_access()) OR client_id = ANY ((SELECT private.firm_access_ids())::uuid[]));
GRANT SELECT ON public.firm_email_enrollments TO authenticated;

-- business leads with an email join the drip when the drip is on (addons.email_drip.on)
CREATE OR REPLACE FUNCTION public.firm_email_enroll() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE pr smallint;
BEGIN
  IF NEW.source <> 'signal' OR coalesce(NEW.list_kind, 'firm') = 'candidate' OR nullif(NEW.email, '') IS NULL OR NEW.status IN ('dnc', 'merged') THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM firm_recruiter_settings WHERE client_id = NEW.client_id AND coalesce((addons->'email_drip'->>'on')::boolean, false)) THEN RETURN NEW; END IF;
  pr := CASE WHEN 'cfp_board' = ANY (NEW.origins) THEN 1 WHEN NEW.origins && '{indeed,linkedin}'::text[] THEN 2 ELSE 3 END;
  INSERT INTO firm_email_enrollments (client_id, pool_id, email, lane, origin, priority)
  VALUES (NEW.client_id, NEW.id, lower(NEW.email), NEW.lane, NEW.origins[1], pr)
  ON CONFLICT (client_id, email) DO UPDATE SET priority = least(firm_email_enrollments.priority, excluded.priority);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS firm_email_enroll ON public.firm_lead_pool;
CREATE TRIGGER firm_email_enroll AFTER INSERT OR UPDATE OF email, origins ON public.firm_lead_pool FOR EACH ROW EXECUTE FUNCTION public.firm_email_enroll();

-- cadence: days after enrolling for emails 1–10 (4 in week 1, 3 in week 2, 2 in week 3, 1 in week 4), then every 91 days
CREATE OR REPLACE FUNCTION private.firm_drip_offset(p_step int) RETURNS int LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_step < 10 THEN (ARRAY[0, 1, 3, 5, 7, 9, 11, 14, 17, 21])[p_step + 1] ELSE 21 + 91 * (p_step - 9) END
$$;

-- today's plan: follow-ups first, then new starts (CFP Board → Indeed/LinkedIn → AdvizorPro), up to the daily cap.
-- Leads he's talking to (booked, warm, hot, won) are skipped; dead leads only get the quarterly touch.
CREATE OR REPLACE FUNCTION public.firm_email_plan(p_client_id uuid, p_day date DEFAULT current_date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); cap int; route text; res jsonb;
BEGIN
  IF NOT (coalesce(auth.role(), '') = 'service_role' OR (_uid IS NOT NULL AND (private.is_admin_or_operator(_uid) OR coalesce(private.user_has_client_access(_uid, p_client_id), false)))) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  SELECT coalesce((addons->'email_drip'->>'daily_cap')::int, 800), coalesce(addons->'email_drip'->>'route', 'undecided') INTO cap, route
    FROM firm_recruiter_settings WHERE client_id = p_client_id;
  WITH due AS (
    SELECT e.*, b.dead_at, b.meeting_booked, b.pipeline_stage FROM firm_email_enrollments e
    LEFT JOIN LATERAL (SELECT l.dead_at, l.meeting_booked, l.pipeline_stage FROM firm_nl_bdr_leads l WHERE l.client_id = e.client_id AND lower(l.email) = e.email ORDER BY l.created_at DESC LIMIT 1) b ON true
    WHERE e.client_id = p_client_id AND e.status IN ('active', 'quarterly') AND e.next_due <= coalesce(p_day, current_date)
      AND coalesce(nullif(lower(b.meeting_booked), ''), 'no') IN ('no', 'false') AND coalesce(b.pipeline_stage, 'cold') NOT IN ('warm', 'hot', 'won')
      AND (b.dead_at IS NULL OR e.step >= 10)
  ), ranked AS (
    SELECT *, row_number() OVER (ORDER BY (step = 0), priority, next_due, enrolled_on) rn FROM due
  )
  SELECT jsonb_build_object('route', coalesce(route, 'undecided'), 'sending', false, 'cap', coalesce(cap, 800),
    'follow_ups', count(*) FILTER (WHERE step > 0 AND rn <= coalesce(cap, 800)), 'new_starts', count(*) FILTER (WHERE step = 0 AND rn <= coalesce(cap, 800)),
    'waiting_over_cap', count(*) FILTER (WHERE rn > coalesce(cap, 800)),
    'cfp_first', count(*) FILTER (WHERE priority = 1 AND rn <= coalesce(cap, 800))) INTO res FROM ranked;
  RETURN res;
END $$;
GRANT EXECUTE ON FUNCTION public.firm_email_plan(uuid, date) TO authenticated;

-- for the sender, once connected (service role only): record one sent email and schedule the next
CREATE OR REPLACE FUNCTION public.firm_email_mark_sent(p_enrollment_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  UPDATE firm_email_enrollments SET step = step + 1, last_sent_at = now(),
    next_due = enrolled_on + private.firm_drip_offset(step + 1), status = CASE WHEN step + 1 >= 10 THEN 'quarterly' ELSE status END
  WHERE id = p_enrollment_id AND status IN ('active', 'quarterly')
$$;
REVOKE ALL ON FUNCTION public.firm_email_mark_sent(uuid) FROM PUBLIC, anon, authenticated;


-- New firm tables get the change log and the two-step policy (same loops as 0091).
DO $$
DECLARE t text;
  bulk text[] := ARRAY['firm_nl_bdr_leads','firm_lead_pool','firm_nl_bdr_dial_log','firm_signal_pulls','firm_signal_closures','firm_crm_imports','firm_email_enrollments'];
BEGIN
  FOREACH t IN ARRAY ARRAY['firm_dialing_weeks','firm_searches','firm_email_enrollments'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS zz_firm_change_log ON public.%I', t);
    EXECUTE format('CREATE TRIGGER zz_firm_change_log AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.firm_log_change(%s)',
      t, (SELECT string_agg(quote_literal(x), ',') FROM unnest(bulk) x));
    EXECUTE format('DROP POLICY IF EXISTS "two-step sign-in" ON public.%I', t);
    EXECUTE format('CREATE POLICY "two-step sign-in" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.firm_mfa_ok())) WITH CHECK ((SELECT private.firm_mfa_ok()))', t);
  END LOOP;
END $$;
