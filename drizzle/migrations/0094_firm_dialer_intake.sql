-- 0094 · Firm Dialer + lead intake (Dec 23 2026, Niko). Idempotent.
-- Plan: claude/sub-account-dialer-build-plan-2026-12-23.md · claude/research-3-dialer-plan-by-firm-type-2026-12-23.md (Phase 1–2).

-- Pending from Dec 18 (deal switches): Onboarding Prep (2) terms and the tax part of each charge.
ALTER TABLE public.crm_deals ADD COLUMN IF NOT EXISTS terms jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.nl_billing_schedule ADD COLUMN IF NOT EXISTS tax_amount numeric NOT NULL DEFAULT 0;

-- Form 4 → Dialer settings (src/lib/firmDialerSettings.ts).
ALTER TABLE public.firm_compliance_settings ADD COLUMN IF NOT EXISTS dialer_settings jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Lead facts the Dialer scores and shows (form answers, vendor fields, plan facts, consent evidence).
ALTER TABLE public.nl_bdr_leads ADD COLUMN IF NOT EXISTS intake jsonb;
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS intake jsonb;
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS contact_basis text;      -- consented | inquiry | firm_customer | b2b_public | mail_only
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS received_at timestamptz;
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS vendor text;
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS vendor_lead_id text;

-- Where NewLight's own pool data came from (AdvizorPro data is shown only to licensed users; claude/advizorpro-compliance-build-strategy-2026-12-23.md).
ALTER TABLE public.nl_lead_pool_firms ADD COLUMN IF NOT EXISTS data_source text;
ALTER TABLE public.nl_lead_pool_contacts ADD COLUMN IF NOT EXISTS data_source text;

-- Text opt-outs can be scoped to one firm (null = NewLight / all).
ALTER TABLE public.nl_sms_optouts ADD COLUMN IF NOT EXISTS client_id uuid;

-- Per-firm intake sources: each gets a secret token (only its sha256 is kept) for the webhook URL.
CREATE TABLE IF NOT EXISTS public.firm_intake_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  name text NOT NULL,
  vendor text,
  token_hash text NOT NULL UNIQUE,
  contact_basis text NOT NULL DEFAULT 'inquiry',
  assign_to uuid,
  mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
  active boolean NOT NULL DEFAULT true,
  last_received_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Every lead that arrives (webhook, email, CSV, Zapier), raw payload kept, before and after it becomes a Dialer row.
CREATE TABLE IF NOT EXISTS public.firm_lead_intake (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  source_id uuid REFERENCES public.firm_intake_sources(id) ON DELETE SET NULL,
  pipe text NOT NULL DEFAULT 'webhook',               -- webhook | email | csv | zapier | form
  vendor text,
  vendor_lead_id text,
  raw jsonb,
  normalized jsonb,
  is_test boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'new',                 -- added | duplicate | review | rejected | test
  lead_id uuid,
  note text,
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS firm_lead_intake_vendor_uniq ON public.firm_lead_intake (client_id, vendor, vendor_lead_id) WHERE vendor_lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS firm_lead_intake_client_time ON public.firm_lead_intake (client_id, received_at DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['firm_intake_sources','firm_lead_intake'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "firm access" ON public.%I', t);
    EXECUTE format('CREATE POLICY "firm access" ON public.%I FOR ALL TO authenticated
      USING (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))
      WITH CHECK (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS "two-step sign-in" ON public.%I', t);
    EXECUTE format('CREATE POLICY "two-step sign-in" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.firm_mfa_ok())) WITH CHECK ((SELECT private.firm_mfa_ok()))', t);
  END LOOP;
END $$;

-- One lead in → one Dialer row (or a duplicate / review note). Called by the firm-lead-intake edge function (service role)
-- and the CSV importer. Dedupe: vendor lead id, then phone, then email, within the firm only. DNC numbers go to review.
-- Assignment: the source's assign_to, else round robin across the firm's salespeople (fewest new leads today), else review.
CREATE OR REPLACE FUNCTION public.firm_intake_add(p_client_id uuid, p_source_id uuid, p_pipe text, p_lead jsonb, p_raw jsonb, p_is_test boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  src record; v_vendor text; v_vid text; v_phone text; v_email text; v_owner uuid; v_lead uuid; v_dup uuid; v_intake uuid; v_name text; v_basis text;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT (private.is_admin_or_operator(auth.uid()) OR private.user_has_client_access(auth.uid(), p_client_id)) THEN
    RAISE EXCEPTION 'No access to this account' USING errcode = '42501';
  END IF;
  SELECT * INTO src FROM firm_intake_sources WHERE id = p_source_id AND client_id = p_client_id;
  v_vendor := coalesce(nullif(p_lead->>'vendor',''), src.vendor, src.name, p_pipe);
  v_vid := nullif(p_lead->>'vendor_lead_id','');
  v_phone := nullif(right(regexp_replace(coalesce(p_lead->>'phone',''), '\D', '', 'g'), 10), '');
  v_email := nullif(lower(trim(coalesce(p_lead->>'email',''))), '');
  v_name := coalesce(nullif(p_lead->>'name',''), nullif(trim(coalesce(p_lead->>'first_name','') || ' ' || coalesce(p_lead->>'last_name','')), ''), v_email, v_phone, 'New lead');
  v_basis := coalesce(nullif(p_lead->>'contact_basis',''), src.contact_basis, 'inquiry');

  IF v_vid IS NOT NULL AND EXISTS (SELECT 1 FROM firm_lead_intake WHERE client_id = p_client_id AND vendor = v_vendor AND vendor_lead_id = v_vid) THEN
    RETURN jsonb_build_object('status', 'duplicate', 'reason', 'same vendor lead id');
  END IF;
  INSERT INTO firm_lead_intake (client_id, source_id, pipe, vendor, vendor_lead_id, raw, normalized, is_test, status)
    VALUES (p_client_id, p_source_id, coalesce(p_pipe,'webhook'), v_vendor, v_vid, p_raw, p_lead, coalesce(p_is_test,false), 'new') RETURNING id INTO v_intake;
  IF src.id IS NOT NULL THEN UPDATE firm_intake_sources SET last_received_at = now() WHERE id = src.id; END IF;

  IF coalesce(p_is_test,false) THEN
    UPDATE firm_lead_intake SET status = 'test', note = 'Test lead — never dialed' WHERE id = v_intake;
    RETURN jsonb_build_object('status', 'test', 'intake_id', v_intake);
  END IF;
  IF v_phone IS NULL AND v_email IS NULL THEN
    UPDATE firm_lead_intake SET status = 'review', note = 'No phone or email' WHERE id = v_intake;
    RETURN jsonb_build_object('status', 'review', 'intake_id', v_intake);
  END IF;
  SELECT id INTO v_dup FROM firm_nl_bdr_leads WHERE client_id = p_client_id AND released_at IS NULL
    AND ((v_phone IS NOT NULL AND right(coalesce(phone_normalized,''),10) = v_phone) OR (v_email IS NOT NULL AND lower(email) = v_email)) LIMIT 1;
  IF v_dup IS NOT NULL THEN
    UPDATE firm_nl_bdr_leads SET intake = coalesce(intake,'{}'::jsonb) || jsonb_build_object('sources', coalesce(intake->'sources','[]'::jsonb) || to_jsonb(v_vendor)), updated_at = now() WHERE id = v_dup;
    UPDATE firm_lead_intake SET status = 'duplicate', lead_id = v_dup, note = 'Matched an existing lead' WHERE id = v_intake;
    RETURN jsonb_build_object('status', 'duplicate', 'lead_id', v_dup, 'intake_id', v_intake);
  END IF;
  IF v_phone IS NOT NULL AND EXISTS (SELECT 1 FROM firm_dnc d WHERE d.client_id = p_client_id AND d.phone_normalized = v_phone) THEN
    UPDATE firm_lead_intake SET status = 'review', note = 'Number is on the firm''s Do Not Call list' WHERE id = v_intake;
    RETURN jsonb_build_object('status', 'review', 'reason', 'dnc', 'intake_id', v_intake);
  END IF;

  v_owner := src.assign_to;
  IF v_owner IS NULL THEN
    SELECT m.user_id INTO v_owner FROM firm_team_members m
      WHERE m.client_id = p_client_id AND m.user_id IS NOT NULL AND coalesce(m.status,'') <> 'removed' AND (coalesce(m.sells,false) OR private.firm_is_salesperson(m.user_id, p_client_id))
      ORDER BY (SELECT count(*) FROM firm_nl_bdr_leads l WHERE l.client_id = p_client_id AND l.user_id = m.user_id AND l.created_at > now() - interval '1 day'), m.created_at
      LIMIT 1;
  END IF;
  IF v_owner IS NULL THEN
    SELECT m.user_id INTO v_owner FROM firm_team_members m WHERE m.client_id = p_client_id AND m.user_id IS NOT NULL AND coalesce(m.status,'') <> 'removed' ORDER BY m.created_at LIMIT 1;
  END IF;
  IF v_owner IS NULL THEN
    UPDATE firm_lead_intake SET status = 'review', note = 'No salesperson to assign yet' WHERE id = v_intake;
    RETURN jsonb_build_object('status', 'review', 'reason', 'no owner', 'intake_id', v_intake);
  END IF;

  INSERT INTO firm_nl_bdr_leads (client_id, user_id, business_name, owner_name, phone, phone_normalized, email, city, state, lead_source, source_type, list_name, status, pipeline_stage, customer_notes, intake, contact_basis, received_at, vendor, vendor_lead_id)
  VALUES (p_client_id, v_owner, coalesce(nullif(p_lead->>'company',''), v_name), v_name, p_lead->>'phone', v_phone, v_email, p_lead->>'city', upper(nullif(p_lead->>'state','')), v_vendor, coalesce(p_pipe,'webhook'), coalesce(nullif(p_lead->>'list',''), 'New leads'), 'new', 'cold', nullif(p_lead->>'message',''),
          coalesce(p_lead->'intake','{}'::jsonb) || jsonb_build_object('pipe', coalesce(p_pipe,'webhook'), 'their_words', p_lead->>'message'), v_basis, now(), v_vendor, v_vid)
  RETURNING id INTO v_lead;
  UPDATE firm_lead_intake SET status = 'added', lead_id = v_lead WHERE id = v_intake;
  RETURN jsonb_build_object('status', 'added', 'lead_id', v_lead, 'intake_id', v_intake, 'owner', v_owner);
END $$;
REVOKE ALL ON FUNCTION public.firm_intake_add(uuid, uuid, text, jsonb, jsonb, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_intake_add(uuid, uuid, text, jsonb, jsonb, boolean) TO authenticated, service_role;

-- New firm tables get the change log like the rest (0091 loop; firm_lead_intake counts as bulk: edits and deletes only).
DO $$
DECLARE t text;
BEGIN
  IF to_regproc('private.firm_log_change') IS NOT NULL THEN
    FOREACH t IN ARRAY ARRAY['firm_intake_sources','firm_lead_intake'] LOOP
      EXECUTE format('DROP TRIGGER IF EXISTS zz_firm_change_log ON public.%I', t);
      EXECUTE format('CREATE TRIGGER zz_firm_change_log AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.firm_log_change(%L)', t, 'firm_lead_intake');
    END LOOP;
  END IF;
END $$;

-- Make a lead source and its secret webhook token (shown once; only the sha256 is kept). Managers only.
CREATE OR REPLACE FUNCTION public.firm_intake_new_source(p_client_id uuid, p_name text, p_vendor text DEFAULT NULL, p_basis text DEFAULT 'inquiry', p_assign_to uuid DEFAULT NULL, p_google_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE _uid uuid := auth.uid(); k text; sid uuid;
BEGIN
  IF _uid IS NULL OR NOT (private.is_admin_or_operator(_uid) OR private.firm_can_manage_team(_uid, p_client_id)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF coalesce(trim(p_name),'') = '' THEN RAISE EXCEPTION 'Name the lead source'; END IF;
  k := 'nlin_' || encode(extensions.gen_random_bytes(20), 'hex');
  INSERT INTO firm_intake_sources (client_id, name, vendor, token_hash, contact_basis, assign_to, mapping, created_by)
  VALUES (p_client_id, trim(p_name), nullif(trim(coalesce(p_vendor,'')),''), encode(extensions.digest(k, 'sha256'), 'hex'),
          coalesce(nullif(p_basis,''),'inquiry'), p_assign_to, CASE WHEN coalesce(p_google_key,'') <> '' THEN jsonb_build_object('google_key', p_google_key) ELSE '{}'::jsonb END, _uid)
  RETURNING id INTO sid;
  RETURN jsonb_build_object('id', sid, 'token', k);
END $$;
GRANT EXECUTE ON FUNCTION public.firm_intake_new_source(uuid, text, text, text, uuid, text) TO authenticated;

-- New token for an existing source (the old URL stops working).
CREATE OR REPLACE FUNCTION public.firm_intake_new_token(p_source_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
DECLARE _uid uuid := auth.uid(); k text; cid uuid;
BEGIN
  SELECT client_id INTO cid FROM firm_intake_sources WHERE id = p_source_id;
  IF cid IS NULL OR _uid IS NULL OR NOT (private.is_admin_or_operator(_uid) OR private.firm_can_manage_team(_uid, cid)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  k := 'nlin_' || encode(extensions.gen_random_bytes(20), 'hex');
  UPDATE firm_intake_sources SET token_hash = encode(extensions.digest(k, 'sha256'), 'hex') WHERE id = p_source_id;
  RETURN k;
END $$;
GRANT EXECUTE ON FUNCTION public.firm_intake_new_token(uuid) TO authenticated;
