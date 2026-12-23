-- 0095 · Pool autopilot from DOL Form 5500 plan sponsors (Dec 23 2026, Niko · sub-account Dialer plan Phase 5). Idempotent.
-- Loader: scripts/load-dol-5500.ts (monthly GitHub Action) → dol5500-ingest edge function → nl_plan_sponsors_upsert.
-- Each opted-in firm (firm_compliance_settings.dialer_settings.autopilot) gets matching sponsors in firm_lead_pool daily.
-- Public-domain DOL data; business contact details only. Rules mirrored in src/lib/dol5500.ts (tested).

CREATE TABLE IF NOT EXISTS public.nl_plan_sponsors (
  plan_key text PRIMARY KEY,                 -- EIN-plan number (or ack id)
  ack_id text, form text, plan_year int,
  sponsor_name text NOT NULL, dba_name text, ein text, plan_num text, plan_name text,
  address text, city text, state text, zip text, phone text, contact_name text,
  participants int, plan_assets numeric, business_code text, plan_type text, admin_name text, filed_at date,
  prev_plan_year int, prev_participants int, prev_plan_assets numeric, change_note text, changed_at timestamptz,
  loaded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS nl_plan_sponsors_state_size ON public.nl_plan_sponsors (state, participants);
CREATE INDEX IF NOT EXISTS nl_plan_sponsors_changed ON public.nl_plan_sponsors (changed_at) WHERE changed_at IS NOT NULL;
ALTER TABLE public.nl_plan_sponsors ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins read" ON public.nl_plan_sponsors;
CREATE POLICY "admins read" ON public.nl_plan_sponsors FOR SELECT TO authenticated USING (private.is_admin_or_operator(auth.uid()));
GRANT SELECT ON public.nl_plan_sponsors TO authenticated;

-- Ingest keys for NewLight-wide loaders (only the sha256 is kept).
CREATE TABLE IF NOT EXISTS public.nl_ingest_keys (name text PRIMARY KEY, key_hash text NOT NULL, set_at timestamptz NOT NULL DEFAULT now(), set_by uuid, last_used_at timestamptz, last_note text);
ALTER TABLE public.nl_ingest_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nl_ingest_keys FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.nl_new_ingest_key(p_name text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE _uid uuid := auth.uid(); k text;
BEGIN
  IF _uid IS NULL OR NOT private.is_admin_or_operator(_uid) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF p_name NOT IN ('dol5500') THEN RAISE EXCEPTION 'Unknown loader'; END IF;
  k := 'nlld_' || encode(extensions.gen_random_bytes(24), 'hex');
  INSERT INTO nl_ingest_keys (name, key_hash, set_at, set_by) VALUES (p_name, encode(extensions.digest(k, 'sha256'), 'hex'), now(), _uid)
  ON CONFLICT (name) DO UPDATE SET key_hash = excluded.key_hash, set_at = now(), set_by = _uid;
  RETURN k;
END $$;
GRANT EXECUTE ON FUNCTION public.nl_new_ingest_key(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.nl_plan_sponsor_feed_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT private.is_admin_or_operator(auth.uid()) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  RETURN jsonb_build_object(
    'sponsors', (SELECT count(*) FROM nl_plan_sponsors), 'latest_year', (SELECT max(plan_year) FROM nl_plan_sponsors),
    'loaded_at', (SELECT max(loaded_at) FROM nl_plan_sponsors),
    'key_set_at', (SELECT set_at FROM nl_ingest_keys WHERE name = 'dol5500'), 'last_used_at', (SELECT last_used_at FROM nl_ingest_keys WHERE name = 'dol5500'),
    'last_note', (SELECT last_note FROM nl_ingest_keys WHERE name = 'dol5500'));
END $$;
GRANT EXECUTE ON FUNCTION public.nl_plan_sponsor_feed_status() TO authenticated;

-- Upsert a batch (service role only). A newer plan year keeps the previous numbers and notes what changed.
CREATE OR REPLACE FUNCTION private.nl_sponsor_change(p_prev_part int, p_prev_assets numeric, p_part int, p_assets numeric)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN cardinality(a) = 0 THEN NULL ELSE 'New filing: ' || array_to_string(a, '; ') END FROM (SELECT array_remove(ARRAY[
    CASE WHEN coalesce(p_prev_part,0) < 100 AND coalesce(p_part,0) >= 100 THEN 'crossed 100 participants (audit now required)' END,
    CASE WHEN p_prev_assets > 0 AND p_assets IS NOT NULL AND abs(p_assets - p_prev_assets) / p_prev_assets >= 0.25
      THEN 'plan assets ' || CASE WHEN p_assets > p_prev_assets THEN 'up' ELSE 'down' END || ' ' || round(abs(p_assets - p_prev_assets) / p_prev_assets * 100) || '%' END,
    CASE WHEN p_prev_part > 0 AND p_part IS NOT NULL AND abs(p_part - p_prev_part)::numeric / p_prev_part >= 0.3
      THEN 'participants ' || CASE WHEN p_part > p_prev_part THEN 'up' ELSE 'down' END || ' to ' || p_part END
  ], NULL) a) x
$$;

CREATE OR REPLACE FUNCTION public.nl_plan_sponsors_upsert(p_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r jsonb; n_new int := 0; n_upd int := 0; n_skip int := 0; old nl_plan_sponsors;
BEGIN
  FOR r IN SELECT * FROM jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) LOOP
    IF coalesce(r->>'plan_key','') = '' OR coalesce(r->>'sponsor_name','') = '' THEN n_skip := n_skip + 1; CONTINUE; END IF;
    SELECT * INTO old FROM nl_plan_sponsors WHERE plan_key = r->>'plan_key';
    IF old.plan_key IS NOT NULL AND coalesce((r->>'plan_year')::int, 0) < coalesce(old.plan_year, 0) THEN n_skip := n_skip + 1; CONTINUE; END IF;
    INSERT INTO nl_plan_sponsors AS s (plan_key, ack_id, form, plan_year, sponsor_name, dba_name, ein, plan_num, plan_name, address, city, state, zip, phone, contact_name,
      participants, plan_assets, business_code, plan_type, admin_name, filed_at, loaded_at)
    VALUES (r->>'plan_key', r->>'ack_id', r->>'form', nullif(r->>'plan_year','')::int, r->>'sponsor_name', r->>'dba_name', r->>'ein', r->>'plan_num', r->>'plan_name',
      r->>'address', r->>'city', upper(r->>'state'), r->>'zip', r->>'phone', r->>'contact_name', nullif(r->>'participants','')::numeric::int, nullif(r->>'plan_assets','')::numeric,
      r->>'business_code', r->>'plan_type', r->>'admin_name', nullif(r->>'filed_at','')::date, now())
    ON CONFLICT (plan_key) DO UPDATE SET
      ack_id = excluded.ack_id, form = excluded.form, sponsor_name = excluded.sponsor_name, dba_name = excluded.dba_name, plan_name = excluded.plan_name,
      address = excluded.address, city = excluded.city, state = excluded.state, zip = excluded.zip, phone = coalesce(excluded.phone, s.phone),
      contact_name = coalesce(excluded.contact_name, s.contact_name), business_code = excluded.business_code, plan_type = excluded.plan_type, admin_name = excluded.admin_name,
      filed_at = excluded.filed_at, loaded_at = now(),
      prev_plan_year = CASE WHEN excluded.plan_year > s.plan_year THEN s.plan_year ELSE s.prev_plan_year END,
      prev_participants = CASE WHEN excluded.plan_year > s.plan_year THEN s.participants ELSE s.prev_participants END,
      prev_plan_assets = CASE WHEN excluded.plan_year > s.plan_year THEN s.plan_assets ELSE s.prev_plan_assets END,
      change_note = CASE WHEN excluded.plan_year > s.plan_year THEN private.nl_sponsor_change(s.participants, s.plan_assets, excluded.participants, excluded.plan_assets) ELSE s.change_note END,
      changed_at = CASE WHEN excluded.plan_year > s.plan_year AND private.nl_sponsor_change(s.participants, s.plan_assets, excluded.participants, excluded.plan_assets) IS NOT NULL THEN now() ELSE s.changed_at END,
      participants = excluded.participants, plan_assets = coalesce(excluded.plan_assets, s.plan_assets), plan_year = excluded.plan_year;
    IF old.plan_key IS NULL THEN n_new := n_new + 1; ELSE n_upd := n_upd + 1; END IF;
  END LOOP;
  RETURN jsonb_build_object('new', n_new, 'updated', n_upd, 'skipped', n_skip);
END $$;
REVOKE ALL ON FUNCTION public.nl_plan_sponsors_upsert(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nl_plan_sponsors_upsert(jsonb) TO service_role;

-- One firm: add new matching sponsors (up to the daily count) and re-alert ones it already has.
CREATE OR REPLACE FUNCTION private.firm_pool_autopilot_one(p_client_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE ap jsonb; st text[]; mn int; mx int; dl int; added int := 0; realert int := 0; ftype text;
BEGIN
  SELECT dialer_settings->'autopilot' INTO ap FROM firm_compliance_settings WHERE client_id = p_client_id;
  SELECT firm_type INTO ftype FROM clients WHERE id = p_client_id;
  IF ap IS NULL OR NOT coalesce((ap->>'on')::boolean, false) OR ftype NOT IN ('ria','advisor','hybrid','insurance') THEN RETURN jsonb_build_object('skipped', true); END IF;
  st := ARRAY(SELECT upper(x) FROM jsonb_array_elements_text(coalesce(ap->'states','[]'::jsonb)) x);
  mn := coalesce((ap->>'min_participants')::int, 10); mx := coalesce((ap->>'max_participants')::int, 500); dl := least(greatest(coalesce((ap->>'daily')::int, 25), 1), 200);
  IF cardinality(st) = 0 THEN RETURN jsonb_build_object('skipped', true, 'reason', 'no states'); END IF;

  -- re-alerts: a newer filing with a real change, for sponsors already in this firm's pool
  WITH ch AS (
    UPDATE firm_lead_pool p SET why_now = s.change_note, last_signal_at = s.changed_at::date,
      signals = coalesce(p.signals,'[]'::jsonb) || jsonb_build_array(jsonb_build_object('at', s.changed_at::date, 'source', 'DOL 5500', 'line', s.change_note)),
      data = coalesce(p.data,'{}'::jsonb) || jsonb_build_object('participants', s.participants, 'plan_assets', s.plan_assets, 'plan_year', s.plan_year), updated_at = now()
    FROM nl_plan_sponsors s
    WHERE p.client_id = p_client_id AND p.source = 'dol5500' AND p.external_id = s.plan_key AND s.changed_at IS NOT NULL
      AND (p.last_signal_at IS NULL OR p.last_signal_at < s.changed_at::date)
    RETURNING p.id, p.phone_normalized, s.change_note)
  , upd AS (
    UPDATE firm_nl_bdr_leads l SET why_now = ch.change_note, intake = coalesce(l.intake,'{}'::jsonb) || jsonb_build_object('trigger', ch.change_note, 'realert_at', now()), updated_at = now()
    FROM ch WHERE l.client_id = p_client_id AND l.released_at IS NULL AND l.phone_normalized IS NOT NULL AND l.phone_normalized = ch.phone_normalized
    RETURNING 1)
  SELECT count(*) INTO realert FROM ch;

  -- new sponsors
  WITH ins AS (
    INSERT INTO firm_lead_pool (client_id, source, external_id, business_name, contact_name, title, phone, phone_normalized, address, city, state, zip, is_business, status, list_kind, data, why_now, last_signal_at, consent_source)
    SELECT p_client_id, 'dol5500', s.plan_key, coalesce(s.dba_name, s.sponsor_name), s.contact_name, 'Plan sponsor', s.phone, s.phone, s.address, s.city, s.state, s.zip, true, 'new', 'plan_sponsor',
      jsonb_build_object('kind','business','participants', s.participants, 'plan_assets', s.plan_assets, 'plan_name', s.plan_name, 'plan_year', s.plan_year, 'recordkeeper', s.admin_name, 'filed_at', s.filed_at, 'business_code', s.business_code),
      trim(both ' ' from concat_ws(', ', CASE WHEN s.participants IS NOT NULL THEN s.participants || ' participants' END,
        CASE WHEN s.plan_assets IS NOT NULL THEN '$' || CASE WHEN s.plan_assets >= 1e6 THEN round(s.plan_assets / 1e6, 1) || 'M' ELSE round(s.plan_assets / 1e3) || 'k' END || ' in the plan' END)
        || CASE WHEN s.plan_year IS NOT NULL THEN ' (' || s.plan_year || ' filing)' ELSE '' END),
      s.filed_at, 'public_record'
    FROM nl_plan_sponsors s
    WHERE s.state = ANY(st) AND s.phone IS NOT NULL AND coalesce(s.participants, 0) BETWEEN mn AND mx
      AND NOT EXISTS (SELECT 1 FROM firm_lead_pool p WHERE p.client_id = p_client_id AND (p.external_id = s.plan_key OR p.phone_normalized = s.phone))
      AND NOT EXISTS (SELECT 1 FROM firm_dnc d WHERE d.client_id = p_client_id AND d.phone_normalized = s.phone)
      AND NOT EXISTS (SELECT 1 FROM firm_nl_bdr_leads l WHERE l.client_id = p_client_id AND l.phone_normalized = s.phone)
    ORDER BY s.filed_at DESC NULLS LAST, s.participants DESC NULLS LAST
    LIMIT dl
    RETURNING 1)
  SELECT count(*) INTO added FROM ins;
  UPDATE firm_compliance_settings SET dialer_settings = jsonb_set(dialer_settings, '{autopilot,last_run}', jsonb_build_object('at', now(), 'added', added, 'realerts', realert)) WHERE client_id = p_client_id;
  RETURN jsonb_build_object('added', added, 'realerts', realert);
END $$;

CREATE OR REPLACE FUNCTION public.firm_pool_autopilot_run()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c uuid; n int := 0;
BEGIN
  FOR c IN SELECT client_id FROM firm_compliance_settings WHERE coalesce((dialer_settings->'autopilot'->>'on')::boolean, false) LOOP
    BEGIN PERFORM private.firm_pool_autopilot_one(c); n := n + 1;
    EXCEPTION WHEN OTHERS THEN RAISE WARNING 'autopilot % failed: %', c, SQLERRM; END;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.firm_pool_autopilot_run() FROM PUBLIC, anon, authenticated;

-- Managers turn it on / change it, and can run it now. Shape: { on, states[], min_participants, max_participants, daily }.
CREATE OR REPLACE FUNCTION public.firm_set_autopilot(p_client_id uuid, p_settings jsonb, p_run_now boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); res jsonb := '{}'::jsonb; keep jsonb;
BEGIN
  IF _uid IS NULL OR NOT (private.is_admin_or_operator(_uid) OR private.firm_can_manage_team(_uid, p_client_id)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  SELECT dialer_settings->'autopilot'->'last_run' INTO keep FROM firm_compliance_settings WHERE client_id = p_client_id;
  INSERT INTO firm_compliance_settings (client_id, dialer_settings, updated_by, updated_at)
  VALUES (p_client_id, jsonb_build_object('autopilot', p_settings), _uid, now())
  ON CONFLICT (client_id) DO UPDATE SET dialer_settings = coalesce(firm_compliance_settings.dialer_settings,'{}'::jsonb) || jsonb_build_object('autopilot', p_settings || CASE WHEN keep IS NOT NULL THEN jsonb_build_object('last_run', keep) ELSE '{}'::jsonb END), updated_by = _uid, updated_at = now();
  IF p_run_now THEN res := private.firm_pool_autopilot_one(p_client_id); END IF;
  RETURN res;
END $$;
GRANT EXECUTE ON FUNCTION public.firm_set_autopilot(uuid, jsonb, boolean) TO authenticated;

-- How many sponsors match, before turning it on.
CREATE OR REPLACE FUNCTION public.firm_autopilot_preview(p_client_id uuid, p_states text[], p_min int, p_max int)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT (private.is_admin_or_operator(auth.uid()) OR private.user_has_client_access(auth.uid(), p_client_id)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  RETURN jsonb_build_object(
    'matching', (SELECT count(*) FROM nl_plan_sponsors s WHERE s.state = ANY(ARRAY(SELECT upper(x) FROM unnest(p_states) x)) AND s.phone IS NOT NULL AND coalesce(s.participants,0) BETWEEN p_min AND p_max),
    'in_pool', (SELECT count(*) FROM firm_lead_pool WHERE client_id = p_client_id AND source = 'dol5500'),
    'waiting', (SELECT count(*) FROM firm_lead_pool WHERE client_id = p_client_id AND source = 'dol5500' AND status = 'new' AND assigned_to IS NULL),
    'feed_year', (SELECT max(plan_year) FROM nl_plan_sponsors));
END $$;
GRANT EXECUTE ON FUNCTION public.firm_autopilot_preview(uuid, text[], int, int) TO authenticated;

-- The pool claim now carries what the pool knows onto the Dialer row (why-now, plan facts, public-record basis).
CREATE OR REPLACE FUNCTION public.firm_claim_leads(p_client_id uuid, p_count integer DEFAULT 25, p_state text DEFAULT NULL::text, p_city text DEFAULT NULL::text, p_rep uuid DEFAULT NULL::uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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
      and coalesce(p.source, '') <> 'signal' -- signal leads move only through firm_claim_signal_leads
      and (p_state is null or upper(p.state) = upper(p_state))
      and (p_city is null or lower(p.city) = lower(p_city))
      and not coalesce(p.medicare_flag, false)
      and (p.phone_normalized is null or not exists (select 1 from public.firm_dnc d where d.client_id = p_client_id and d.phone_normalized = right(p.phone_normalized, 10)))
    order by p.created_at
    limit greatest(1, least(coalesce(p_count, 25), 500))
    for update skip locked
  loop
    insert into public.firm_nl_bdr_leads (client_id, user_id, business_name, owner_name, phone, phone_normalized, email, city, state, street_address, lead_source, list_name, status, notes,
      why_now, intake, contact_basis, vendor, vendor_lead_id, received_at)
    values (p_client_id, _rep, coalesce(nullif(r.business_name, ''), nullif(r.contact_name, ''), 'Lead'), r.contact_name, r.phone,
            case when length(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g')) >= 10 then right(regexp_replace(coalesce(r.phone_normalized, r.phone, ''), '\D', '', 'g'), 10) end,
            r.email, r.city, r.state, r.address, 'pool:' || coalesce(r.source, 'import'), r.source, 'new_lead', r.title,
            r.why_now, coalesce(r.data, '{}'::jsonb) || jsonb_build_object('pipe', 'pool', 'why_now', r.why_now),
            case when r.is_business then 'b2b_public' end, case when r.source = 'dol5500' then 'DOL 5500' else r.source end, r.external_id, now())
    on conflict do nothing;
    if found then
      update public.firm_lead_pool set assigned_to = _rep, status = 'working', updated_at = now() where id = r.id;
      _n := _n + 1;
    end if;
  end loop;
  return _n;
end $function$;

DO $$ BEGIN
  PERFORM cron.unschedule('firm-pool-autopilot-daily') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'firm-pool-autopilot-daily');
  PERFORM cron.schedule('firm-pool-autopilot-daily', '17 11 * * *', 'select public.firm_pool_autopilot_run();');
END $$;
