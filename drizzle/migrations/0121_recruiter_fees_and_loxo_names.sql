-- Dec 29 2026 (Niko): recruiter fee terms editable in the firm app, and Loxo names for "Already in Loxo". Idempotent.

-- 1. Loxo is a CRM connection (agency slug + API key; key kept service-role only like the others).
ALTER TABLE public.firm_crm_connections DROP CONSTRAINT IF EXISTS firm_crm_connections_provider_check;
ALTER TABLE public.firm_crm_connections ADD CONSTRAINT firm_crm_connections_provider_check
  CHECK (provider IN ('wealthbox', 'redtail', 'hubspot', 'pipedrive', 'webhook', 'loxo'));

-- 2. Names (people and companies) already in the firm's connected CRM, refreshed by the sync. Only what a match needs.
CREATE TABLE IF NOT EXISTS public.firm_crm_names (
  client_id uuid NOT NULL,
  provider text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('person', 'company')),
  external_id text NOT NULL,
  name text,
  name_key text,
  email text,
  phone10 text,
  synced_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (client_id, provider, kind, external_id)
);
CREATE INDEX IF NOT EXISTS firm_crm_names_key ON public.firm_crm_names (client_id, name_key);
CREATE INDEX IF NOT EXISTS firm_crm_names_phone ON public.firm_crm_names (client_id, phone10);
ALTER TABLE public.firm_crm_names ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.firm_crm_names FROM anon, authenticated;
GRANT SELECT ON public.firm_crm_names TO authenticated;
DROP POLICY IF EXISTS "firm access" ON public.firm_crm_names;
CREATE POLICY "firm access" ON public.firm_crm_names FOR SELECT TO authenticated
  USING ((SELECT private.firm_all_access()) OR client_id = ANY ((SELECT private.firm_access_ids())::uuid[]));
DROP POLICY IF EXISTS "two-step sign-in" ON public.firm_crm_names;
CREATE POLICY "two-step sign-in" ON public.firm_crm_names AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.firm_mfa_ok()));

-- 3. Fee terms for the Dialer's estimates, editable by the firm's managers (and NewLight staff).
CREATE OR REPLACE FUNCTION public.firm_set_fees(p_client_id uuid, p_fees jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE f jsonb; n numeric;
  clean_pct text[] := ARRAY['t12_pct', 'revenue_pct', 'salary_pct']; k text;
BEGIN
  IF NOT (private.firm_all_access() OR private.firm_manager(auth.uid(), p_client_id)) THEN
    RAISE EXCEPTION 'Only the owner or a manager can change fees';
  END IF;
  f := '{}'::jsonb;
  FOREACH k IN ARRAY clean_pct LOOP
    n := NULLIF(p_fees->>k, '')::numeric;
    f := f || jsonb_build_object(k, CASE WHEN n IS NULL THEN NULL ELSE least(greatest(n, 0), 100) END);
  END LOOP;
  n := NULLIF(p_fees->>'min_fee', '')::numeric;
  f := f || jsonb_build_object('min_fee', CASE WHEN n IS NULL THEN NULL ELSE least(greatest(n, 0), 10000000) END);
  INSERT INTO firm_recruiter_settings (client_id, addons, updated_by, updated_at)
  VALUES (p_client_id, jsonb_build_object('fees', f), auth.uid(), now())
  ON CONFLICT (client_id) DO UPDATE SET addons = coalesce(firm_recruiter_settings.addons, '{}'::jsonb) || jsonb_build_object('fees', f),
    updated_by = auth.uid(), updated_at = now();
  RETURN f;
END $$;
REVOKE ALL ON FUNCTION public.firm_set_fees(uuid, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_set_fees(uuid, jsonb) TO authenticated;
