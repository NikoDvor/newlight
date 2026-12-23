-- Dec 23 2026 (Niko): daily signal leads for recruiter accounts (Mike / Squarely Financial first).
-- The pull runs in the account's own Claude (AdvizorPro connector) and posts to the signal-import edge function with the
-- account's import key. Leads land in the firm's own lead pool (firm_lead_pool, source 'signal') as one row per firm or
-- person, signals stacked; the strongest tier first moves into the dialer up to the daily cap on dialing days; the rest
-- wait for "Pull more now". A nightly 9 PM (account time zone) clean-up closes leads whose reason is gone, or flags
-- "signal closed" on leads he's actively working. Rules (tiers, why-now) in supabase/functions/_shared/signalRules.ts.
-- Idempotent.

-- pool: one row per firm or person
ALTER TABLE public.firm_lead_pool ADD COLUMN IF NOT EXISTS list_kind text;           -- 'firm' | 'candidate'
ALTER TABLE public.firm_lead_pool ADD COLUMN IF NOT EXISTS crd text;
ALTER TABLE public.firm_lead_pool ADD COLUMN IF NOT EXISTS tier text;                -- A | B | C | best_fit | match | rested
ALTER TABLE public.firm_lead_pool ADD COLUMN IF NOT EXISTS tier_rank smallint;
ALTER TABLE public.firm_lead_pool ADD COLUMN IF NOT EXISTS signals jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.firm_lead_pool ADD COLUMN IF NOT EXISTS why_now text;
ALTER TABLE public.firm_lead_pool ADD COLUMN IF NOT EXISTS fit_score numeric;
ALTER TABLE public.firm_lead_pool ADD COLUMN IF NOT EXISTS last_signal_at date;
ALTER TABLE public.firm_lead_pool ADD COLUMN IF NOT EXISTS closed_at timestamptz;
ALTER TABLE public.firm_lead_pool ADD COLUMN IF NOT EXISTS closed_reason text;
CREATE INDEX IF NOT EXISTS firm_lead_pool_signal_idx ON public.firm_lead_pool (client_id, status, tier_rank, last_signal_at DESC) WHERE source = 'signal';
CREATE INDEX IF NOT EXISTS firm_lead_pool_crd_idx ON public.firm_lead_pool (client_id, crd) WHERE crd IS NOT NULL;

-- leads in the dialer carry the tier and why-now (both tables, so shared screens can select the same columns)
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['nl_bdr_leads', 'firm_nl_bdr_leads'] LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS signal_tier text', t);
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS signal_list text', t);
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS why_now text', t);
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS signal_pool_id uuid', t);
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS signal_closed_at timestamptz', t);
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS signal_closed_reason text', t);
  END LOOP;
END $$;

-- settings: the import key (hash only) and when the clean-up last ran
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS import_key_hash text;
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS import_key_set_at timestamptz;
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS last_cleanup_on date;
ALTER TABLE public.firm_recruiter_settings ADD COLUMN IF NOT EXISTS lead_owner uuid;  -- who signal leads are assigned to (default: the owner)
CREATE UNIQUE INDEX IF NOT EXISTS firm_recruiter_settings_key_idx ON public.firm_recruiter_settings (import_key_hash) WHERE import_key_hash IS NOT NULL;

-- every pull that arrives
CREATE TABLE IF NOT EXISTS public.firm_signal_pulls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  source text NOT NULL DEFAULT 'claude_task',
  received integer NOT NULL DEFAULT 0, added integer NOT NULL DEFAULT 0, stacked integer NOT NULL DEFAULT 0,
  skipped jsonb NOT NULL DEFAULT '{}'::jsonb, moved_to_dialer integer NOT NULL DEFAULT 0, closures integer NOT NULL DEFAULT 0,
  shortfall_reason text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS firm_signal_pulls_client_idx ON public.firm_signal_pulls (client_id, created_at DESC);

-- reasons a lead is gone (position filled, candidate moved, firm gone, job post removed), applied at 9 PM
CREATE TABLE IF NOT EXISTS public.firm_signal_closures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  crd text, email text, phone text,
  kind text NOT NULL CHECK (kind IN ('position_filled', 'candidate_moved', 'firm_gone', 'job_removed')),
  detail text, event_date date, source text,
  applied_at timestamptz, result text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS firm_signal_closures_pending_idx ON public.firm_signal_closures (client_id) WHERE applied_at IS NULL;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['firm_signal_pulls', 'firm_signal_closures'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "firm read" ON public.%I', t);
    EXECUTE format('CREATE POLICY "firm read" ON public.%I FOR SELECT USING ((SELECT private.firm_all_access()) OR client_id = ANY ((SELECT private.firm_access_ids())::uuid[]))', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
  END LOOP;
END $$;

-- who signal leads go to: the chosen owner, else the firm owner with a login, else the first calendar's owner
CREATE OR REPLACE FUNCTION private.firm_signal_owner(p_client_id uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(
    (SELECT lead_owner FROM firm_recruiter_settings WHERE client_id = p_client_id),
    (SELECT user_id FROM firm_team_members WHERE client_id = p_client_id AND user_id IS NOT NULL AND coalesce(status, 'active') = 'active' AND position ~* 'owner|principal' ORDER BY created_at LIMIT 1),
    (SELECT user_id FROM firm_bdr_calendars WHERE client_id = p_client_id AND coalesce(is_template, false) = false ORDER BY created_at LIMIT 1))
$$;

-- move the next n ranked signal leads from the pool into the dialer (strongest tier, newest signal first)
CREATE OR REPLACE FUNCTION private.firm_signal_claim(p_client_id uuid, p_count integer, p_rep uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; n int := 0; lid uuid;
BEGIN
  IF p_rep IS NULL THEN RETURN 0; END IF;
  FOR r IN
    SELECT p.* FROM firm_lead_pool p
    WHERE p.client_id = p_client_id AND p.source = 'signal' AND p.status = 'new' AND p.assigned_to IS NULL
      AND (p.phone_normalized IS NULL OR NOT EXISTS (SELECT 1 FROM firm_dnc d WHERE d.client_id = p_client_id AND d.phone_normalized = right(p.phone_normalized, 10)))
    ORDER BY p.tier_rank NULLS LAST, p.last_signal_at DESC NULLS LAST, p.fit_score DESC NULLS LAST, p.created_at
    LIMIT greatest(0, least(coalesce(p_count, 25), 500))
    FOR UPDATE SKIP LOCKED
  LOOP
    INSERT INTO firm_nl_bdr_leads (client_id, user_id, business_name, owner_name, phone, phone_normalized, email, city, state, crd,
      lead_source, source_type, list_name, status, pipeline_stage, notes, signal_tier, signal_list, why_now, signal_pool_id)
    VALUES (p_client_id, p_rep, coalesce(nullif(r.business_name, ''), nullif(r.contact_name, ''), 'Lead'), r.contact_name, r.phone,
      CASE WHEN length(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g')) >= 10 THEN right(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g'), 10) END,
      r.email, r.city, r.state, r.crd, 'signal', 'signal', CASE WHEN r.list_kind = 'candidate' THEN 'Candidate signals' ELSE 'Hiring signals' END,
      'new_lead', 'cold', r.why_now, r.tier, r.list_kind, r.why_now, r.id)
    RETURNING id INTO lid;
    UPDATE firm_lead_pool SET assigned_to = p_rep, status = 'working', updated_at = now() WHERE id = r.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- "Pull more now": the signed-in user moves the next 25 or 50 into their dialer
CREATE OR REPLACE FUNCTION public.firm_claim_signal_leads(p_client_id uuid, p_count integer DEFAULT 25)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT (private.is_admin_or_operator(_uid) OR private.user_has_client_access(_uid, p_client_id)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  RETURN private.firm_signal_claim(p_client_id, least(greatest(coalesce(p_count, 25), 1), 100),
    CASE WHEN private.is_admin_or_operator(_uid) THEN coalesce(private.firm_signal_owner(p_client_id), _uid) ELSE _uid END);
END $$;
GRANT EXECUTE ON FUNCTION public.firm_claim_signal_leads(uuid, integer) TO authenticated;

-- waiting counts by tier, and the last pull (for the Get Leads panel)
CREATE OR REPLACE FUNCTION public.firm_signal_summary(p_client_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); out jsonb;
BEGIN
  IF _uid IS NULL OR NOT (private.is_admin_or_operator(_uid) OR private.user_has_client_access(_uid, p_client_id)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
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
END $$;
GRANT EXECUTE ON FUNCTION public.firm_signal_summary(uuid) TO authenticated;

-- a new import key for the account's Claude task: shown once, only its hash is kept (admins and the firm's managers)
CREATE OR REPLACE FUNCTION public.firm_signal_new_key(p_client_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE _uid uuid := auth.uid(); k text;
BEGIN
  IF _uid IS NULL OR NOT (private.is_admin_or_operator(_uid) OR private.firm_can_manage_team(_uid, p_client_id)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  k := 'nlsig_' || encode(extensions.gen_random_bytes(24), 'hex');
  INSERT INTO firm_recruiter_settings (client_id, import_key_hash, import_key_set_at, updated_by, updated_at)
  VALUES (p_client_id, encode(extensions.digest(k, 'sha256'), 'hex'), now(), _uid, now())
  ON CONFLICT (client_id) DO UPDATE SET import_key_hash = excluded.import_key_hash, import_key_set_at = now(), updated_by = _uid, updated_at = now();
  RETURN k;
END $$;
GRANT EXECUTE ON FUNCTION public.firm_signal_new_key(uuid) TO authenticated;

-- the import itself (service role only; called by the signal-import edge function with leads already normalized)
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
        signal_closed_at = NULL, signal_closed_reason = NULL, updated_at = now() WHERE id = bid AND (why_now IS NULL OR position(l->>'why_now' in why_now) = 0);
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
        data = p.data || coalesce(l->'columns', '{}'::jsonb), updated_at = now()
      WHERE p.id = pid;
      UPDATE firm_lead_pool p SET why_now = (SELECT string_agg(x->>'line', E'\n' ORDER BY (x->>'rank')::int, x->>'date' DESC) FROM jsonb_array_elements(p.signals) x) WHERE p.id = pid;
      stacked := stacked + 1; CONTINUE;
    END IF;
    INSERT INTO firm_lead_pool (client_id, source, external_id, business_name, contact_name, title, phone, phone_normalized, email, city, state,
      is_business, data, status, list_kind, crd, tier, tier_rank, signals, why_now, fit_score, last_signal_at)
    VALUES (p_client_id, 'signal', coalesce(crd_, em, ph, l->>'name'), l->>'name', nullif(l->>'contact_name', ''), nullif(l->>'title', ''), nullif(l->>'phone', ''), ph, em,
      nullif(l->>'city', ''), nullif(upper(l->>'state'), ''), l->>'list' = 'firm', coalesce(l->'columns', '{}'::jsonb), 'new', l->>'list', crd_, l->>'tier', (l->>'tier_rank')::int,
      coalesce(l->'signals', '[]'::jsonb), l->>'why_now', nullif(l->>'fit_score', '')::numeric, nullif(l->>'last_signal_at', '')::date);
    added := added + 1;
  END LOOP;

  FOR l IN SELECT * FROM jsonb_array_elements(coalesce(p_closures, '[]'::jsonb)) LOOP
    INSERT INTO firm_signal_closures (client_id, crd, email, phone, kind, detail, event_date, source)
    VALUES (p_client_id, nullif(l->>'crd', ''), nullif(lower(l->>'email'), ''), nullif(l->>'phone10', ''), l->>'kind', l->>'detail', nullif(l->>'date', '')::date, l->>'source');
    nclos := nclos + 1;
  END LOOP;

  -- on a dialing day, fill the dialer up to the daily cap (signals first by tier)
  IF s.client_id IS NOT NULL AND extract(dow FROM now() AT TIME ZONE tz)::smallint = ANY (s.dialing_days) THEN
    SELECT count(*) INTO today_n FROM firm_nl_bdr_leads WHERE client_id = p_client_id AND lead_source = 'signal'
      AND (created_at AT TIME ZONE tz)::date = (now() AT TIME ZONE tz)::date;
    room := greatest(0, s.daily_max - today_n);
    IF room > 0 THEN moved := private.firm_signal_claim(p_client_id, room, private.firm_signal_owner(p_client_id)); END IF;
  END IF;

  INSERT INTO firm_signal_pulls (client_id, source, received, added, stacked, skipped, moved_to_dialer, closures, shortfall_reason)
  VALUES (p_client_id, coalesce(p_source, 'claude_task'), jsonb_array_length(coalesce(p_leads, '[]'::jsonb)), added, stacked,
    jsonb_build_object('do_not_contact', dnc, 'already_working', working, 'invalid', bad), moved, nclos,
    CASE WHEN s.client_id IS NOT NULL AND (today_n + moved) < s.daily_min AND extract(dow FROM now() AT TIME ZONE tz)::smallint = ANY (s.dialing_days)
         THEN format('Only %s of the %s-lead floor today; the next pull makes up the gap.', today_n + moved, s.daily_min) END);
  RETURN jsonb_build_object('added', added, 'stacked', stacked, 'already_working', working, 'do_not_contact', dnc, 'invalid', bad, 'moved_to_dialer', moved, 'closures', nclos);
END $$;
REVOKE ALL ON FUNCTION public.firm_signal_ingest(uuid, jsonb, jsonb, text) FROM PUBLIC, anon, authenticated;

-- 9 PM clean-up for one account: apply pending closures
CREATE OR REPLACE FUNCTION public.firm_signal_cleanup(p_client_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c record; b record; n int := 0; why text; res text;
BEGIN
  FOR c IN SELECT * FROM firm_signal_closures WHERE client_id = p_client_id AND applied_at IS NULL ORDER BY created_at LOOP
    why := CASE c.kind WHEN 'position_filled' THEN 'Position filled' WHEN 'candidate_moved' THEN 'Candidate moved' WHEN 'firm_gone' THEN 'Firm gone' ELSE 'Job post removed' END
      || coalesce(': ' || c.detail, '') || coalesce(' (' || to_char(c.event_date, 'Mon FMDD') || ')', '') || coalesce('. Source: ' || c.source, '');
    res := 'no match';
    UPDATE firm_lead_pool p SET status = 'closed', closed_at = now(), closed_reason = why, updated_at = now()
      WHERE p.client_id = p_client_id AND p.source = 'signal' AND p.status = 'new'
        AND ((c.crd IS NOT NULL AND p.crd = c.crd) OR (c.phone IS NOT NULL AND p.phone_normalized = c.phone) OR (c.email IS NOT NULL AND lower(p.email) = c.email));
    IF FOUND THEN res := 'waiting lead closed'; END IF;
    FOR b IN SELECT * FROM firm_nl_bdr_leads x WHERE x.client_id = p_client_id AND x.released_at IS NULL AND x.closed_out_at IS NULL
        AND coalesce(x.pipeline_stage, '') <> 'won' AND x.lead_source = 'signal'
        AND ((c.crd IS NOT NULL AND x.crd = c.crd) OR (c.phone IS NOT NULL AND x.phone_normalized = c.phone) OR (c.email IS NOT NULL AND lower(x.email) = c.email)) LOOP
      IF coalesce(b.pipeline_stage, 'cold') IN ('warm', 'hot') OR (b.callback_at IS NOT NULL AND b.callback_at > now())
         OR EXISTS (SELECT 1 FROM firm_bdr_calendar_events e WHERE e.lead_id = b.id AND e.starts_at > now() AND coalesce(e.attendance, 'pending') NOT IN ('cancelled', 'rescheduled')) THEN
        UPDATE firm_nl_bdr_leads SET signal_closed_at = now(), signal_closed_reason = why WHERE id = b.id;  -- he's working it: flag, he decides
        res := 'flagged signal closed';
      ELSE
        UPDATE firm_nl_bdr_leads SET closed_out_at = now(), closed_out_reason = why WHERE id = b.id;  -- goes dead (stage kept by nl_lead_stamp_dead)
        res := 'lead closed';
      END IF;
    END LOOP;
    UPDATE firm_signal_closures SET applied_at = now(), result = res WHERE id = c.id;
    n := n + 1;
  END LOOP;
  UPDATE firm_recruiter_settings SET last_cleanup_on = (now() AT TIME ZONE coalesce((SELECT timezone FROM clients WHERE id = p_client_id), 'America/Los_Angeles'))::date WHERE client_id = p_client_id;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.firm_signal_cleanup(uuid) FROM PUBLIC, anon, authenticated;

-- hourly: run the clean-up for every recruiter account where it's 9 PM (or later, if missed) and it hasn't run today
CREATE OR REPLACE FUNCTION public.firm_signal_cleanup_due()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; n int := 0;
BEGIN
  FOR r IN SELECT s.client_id, coalesce(c.timezone, 'America/Los_Angeles') tz, s.last_cleanup_on FROM firm_recruiter_settings s JOIN clients c ON c.id = s.client_id LOOP
    IF extract(hour FROM now() AT TIME ZONE r.tz) >= 21 AND coalesce(r.last_cleanup_on, '2000-01-01') < (now() AT TIME ZONE r.tz)::date THEN
      PERFORM public.firm_signal_cleanup(r.client_id); n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.firm_signal_cleanup_due() FROM PUBLIC, anon, authenticated;

DO $$ BEGIN
  PERFORM cron.unschedule('firm-signal-cleanup-hourly') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'firm-signal-cleanup-hourly');
  PERFORM cron.schedule('firm-signal-cleanup-hourly', '3 * * * *', 'select public.firm_signal_cleanup_due();');
END $$;

-- the regular pool claim leaves signal leads alone (they move only through firm_claim_signal_leads, in tier order)
CREATE OR REPLACE FUNCTION public.firm_claim_leads(p_client_id uuid, p_count integer DEFAULT 25, p_state text DEFAULT NULL::text, p_city text DEFAULT NULL::text, p_rep uuid DEFAULT NULL::uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare
  _uid uuid := auth.uid();
  _rep uuid := coalesce(p_rep, auth.uid());
  _n int := 0;
  r record;
begin
  if _uid is null then raise exception 'Not signed in'; end if;
  if not (private.is_admin_or_operator(_uid) or private.user_has_client_access(_uid, p_client_id)) then raise exception 'Not allowed'; end if;
  if _rep <> _uid and not (private.is_admin_or_operator(_uid) or private.firm_can_manage_team(_uid, p_client_id)) then raise exception 'Not allowed'; end if;
  for r in
    select p.* from public.firm_lead_pool p
    where p.client_id = p_client_id and p.assigned_to is null and p.status = 'new'
      and coalesce(p.source, '') <> 'signal'
      and (p_state is null or upper(p.state) = upper(p_state))
      and (p_city is null or lower(p.city) = lower(p_city))
      and not coalesce(p.medicare_flag, false)
      and (p.phone_normalized is null or not exists (select 1 from public.firm_dnc d where d.client_id = p_client_id and d.phone_normalized = right(p.phone_normalized, 10)))
    order by p.created_at
    limit greatest(1, least(coalesce(p_count, 25), 500))
    for update skip locked
  loop
    insert into public.firm_nl_bdr_leads (client_id, user_id, business_name, owner_name, phone, phone_normalized, email, city, state, street_address, lead_source, list_name, status, notes)
    values (p_client_id, _rep, coalesce(nullif(r.business_name, ''), nullif(r.contact_name, ''), 'Lead'), r.contact_name, r.phone,
            case when length(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g')) >= 10 then right(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g'), 10) end,
            r.email, r.city, r.state, r.address, 'pool:' || coalesce(r.source, 'import'), r.source, 'new_lead', r.title)
    on conflict do nothing;
    if found then
      update public.firm_lead_pool set assigned_to = _rep, status = 'working', updated_at = now() where id = r.id;
      _n := _n + 1;
    end if;
  end loop;
  return _n;
end $function$;
