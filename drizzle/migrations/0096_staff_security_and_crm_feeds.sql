-- Dec 23 2026 (Niko) · Remaining finish-plan items. Idempotent.
-- 1. Replies to firm meeting emails saved on the lead's notes (source 'email_reply'; firm-email-inbound).
-- 2. A firm's own sending domain (firm-sending-domain; Resend).
-- 3. AI-drafted marketing labelled (ai_assisted / ai_tool) for the reviewer and Exam Export.
-- 4. Scheduled CRM import: firm_crm_feeds (a public CSV link read daily by firm-crm-feed-sync) and
--    firm_crm_feed_apply, which updates matches (CRM id, then email, then name) and adds the rest.

-- ── 1 ──
ALTER TABLE public.lead_notes DROP CONSTRAINT IF EXISTS lead_notes_source_check;
ALTER TABLE public.lead_notes ADD CONSTRAINT lead_notes_source_check CHECK (source IN ('manual','ai_call','ai_meeting','voice','loxo','email_reply'));

-- ── 2 ──
ALTER TABLE public.firm_compliance_settings ADD COLUMN IF NOT EXISTS sending_domain text;
ALTER TABLE public.firm_compliance_settings ADD COLUMN IF NOT EXISTS sending_domain_id text;
ALTER TABLE public.firm_compliance_settings ADD COLUMN IF NOT EXISTS sending_domain_status text;
ALTER TABLE public.firm_compliance_settings ADD COLUMN IF NOT EXISTS sending_domain_records jsonb;
ALTER TABLE public.firm_compliance_settings ADD COLUMN IF NOT EXISTS sending_local text;

-- ── 3 ──
ALTER TABLE public.firm_marketing_approvals ADD COLUMN IF NOT EXISTS ai_assisted boolean NOT NULL DEFAULT false;
ALTER TABLE public.firm_marketing_approvals ADD COLUMN IF NOT EXISTS ai_tool text;

-- ── 4 ──
CREATE TABLE IF NOT EXISTS public.firm_crm_feeds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL,
  url text NOT NULL,
  provider text NOT NULL DEFAULT 'csv',
  side text CHECK (side IS NULL OR side IN ('individual','business')),
  mapping jsonb,
  active boolean NOT NULL DEFAULT true,
  last_run_at timestamptz,
  last_status text,
  last_counts jsonb,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS firm_crm_feeds_client ON public.firm_crm_feeds (client_id);
ALTER TABLE public.firm_crm_feeds ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "firm managers manage feeds" ON public.firm_crm_feeds;
CREATE POLICY "firm managers manage feeds" ON public.firm_crm_feeds FOR ALL TO authenticated
  USING ((SELECT private.firm_all_access()) OR (client_id = ANY ((SELECT private.firm_access_ids())::uuid[]) AND private.firm_manager((SELECT auth.uid()), client_id)))
  WITH CHECK ((SELECT private.firm_all_access()) OR (client_id = ANY ((SELECT private.firm_access_ids())::uuid[]) AND private.firm_manager((SELECT auth.uid()), client_id)));
DROP POLICY IF EXISTS "two-step sign-in" ON public.firm_crm_feeds;
CREATE POLICY "two-step sign-in" ON public.firm_crm_feeds AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.firm_mfa_ok())) WITH CHECK ((SELECT private.firm_mfa_ok()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.firm_crm_feeds TO authenticated;
DROP TRIGGER IF EXISTS zz_firm_change_log ON public.firm_crm_feeds;
CREATE TRIGGER zz_firm_change_log AFTER INSERT OR UPDATE OR DELETE ON public.firm_crm_feeds FOR EACH ROW EXECUTE FUNCTION private.firm_log_change();

-- Used by the edge function (service role) for "run now" by a firm manager.
CREATE OR REPLACE FUNCTION public.firm_user_manages(p_user_id uuid, p_client_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT private.firm_manager(p_user_id, p_client_id) $$;
REVOKE ALL ON FUNCTION public.firm_user_manages(uuid, uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.firm_crm_feed_apply(p_client_id uuid, p_source text, p_rows jsonb, p_kind text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb; hid uuid; added int := 0; updated int := 0;
BEGIN
  FOR r IN SELECT * FROM jsonb_array_elements(p_rows) LOOP
    hid := NULL;
    IF coalesce(r->>'external_id', '') <> '' THEN
      SELECT id INTO hid FROM firm_households WHERE client_id = p_client_id AND external_source = p_source AND external_id = r->>'external_id' LIMIT 1;
    END IF;
    IF hid IS NULL AND coalesce(r->>'email', '') <> '' THEN
      SELECT id INTO hid FROM firm_households WHERE client_id = p_client_id AND lower(primary_email) = lower(r->>'email') LIMIT 1;
    END IF;
    IF hid IS NULL THEN
      SELECT id INTO hid FROM firm_households WHERE client_id = p_client_id AND lower(name) = lower(r->>'name') LIMIT 1;
    END IF;
    IF hid IS NULL THEN
      INSERT INTO firm_households (client_id, name, status, primary_email, primary_phone, city, state, value_amount, external_source, external_id, notes)
      VALUES (p_client_id, r->>'name', coalesce(r->>'status', 'prospect'), r->>'email', r->>'phone', r->>'city', r->>'state',
              nullif(r->>'value_amount', '')::numeric, p_source, nullif(r->>'external_id', ''), r->>'notes')
      RETURNING id INTO hid;
      IF p_kind IS NOT NULL THEN UPDATE firm_households SET kind = p_kind WHERE id = hid; END IF;
      added := added + 1;
    ELSE
      UPDATE firm_households SET
        name = r->>'name', status = coalesce(r->>'status', status),
        primary_email = coalesce(nullif(r->>'email', ''), primary_email), primary_phone = coalesce(nullif(r->>'phone', ''), primary_phone),
        city = coalesce(nullif(r->>'city', ''), city), state = coalesce(nullif(r->>'state', ''), state),
        value_amount = coalesce(nullif(r->>'value_amount', '')::numeric, value_amount),
        external_source = coalesce(external_source, p_source), external_id = coalesce(external_id, nullif(r->>'external_id', '')),
        updated_at = now()
      WHERE id = hid;
      updated := updated + 1;
    END IF;
  END LOOP;
  INSERT INTO firm_crm_imports (client_id, provider, file_name, rows_total, rows_imported, rows_skipped, mapping)
  VALUES (p_client_id, p_source, 'scheduled feed', jsonb_array_length(p_rows), added + updated, 0, jsonb_build_object('added', added, 'updated', updated));
  RETURN jsonb_build_object('added', added, 'updated', updated);
END $$;
REVOKE ALL ON FUNCTION public.firm_crm_feed_apply(uuid, text, jsonb, text) FROM public, anon, authenticated;

-- Daily at 11:10 UTC (3:10 AM Pacific).
DO $$ BEGIN PERFORM cron.unschedule('firm-crm-feed-sync-daily'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('firm-crm-feed-sync-daily', '10 11 * * *', $cron$
  SELECT net.http_post(
    url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/firm-crm-feed-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'CRON_SECRET' LIMIT 1)),
    body := '{}'::jsonb);
$cron$);

-- ── 5. CRM connections (Wealthbox personal API token). Service role only: no grants, no policies. ──
CREATE TABLE IF NOT EXISTS public.firm_crm_connections (
  client_id uuid NOT NULL,
  provider text NOT NULL CHECK (provider IN ('wealthbox','redtail')),
  token text NOT NULL,
  account_label text,
  connected_by uuid,
  connected_at timestamptz NOT NULL DEFAULT now(),
  last_sync_at timestamptz,
  last_status text,
  last_counts jsonb,
  PRIMARY KEY (client_id, provider)
);
ALTER TABLE public.firm_crm_connections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.firm_crm_connections FROM anon, authenticated;

-- What the browser may see: everything but the token.
CREATE OR REPLACE FUNCTION public.firm_crm_connection_status(p_client_id uuid)
RETURNS TABLE(provider text, account_label text, connected_at timestamptz, last_sync_at timestamptz, last_status text, last_counts jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (private.firm_all_access() OR private.firm_manager(auth.uid(), p_client_id)) THEN RETURN; END IF;
  RETURN QUERY SELECT c.provider, c.account_label, c.connected_at, c.last_sync_at, c.last_status, c.last_counts
    FROM firm_crm_connections c WHERE c.client_id = p_client_id;
END $$;
REVOKE ALL ON FUNCTION public.firm_crm_connection_status(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_crm_connection_status(uuid) TO authenticated;

-- ── 6. Forms filled by the salesperson (never sent to prospects): who filled it, how the person agreed, the recording. ──
ALTER TABLE public.firm_form_submissions ADD COLUMN IF NOT EXISTS lead_id uuid;
ALTER TABLE public.firm_form_submissions ADD COLUMN IF NOT EXISTS filled_by uuid;
ALTER TABLE public.firm_form_submissions ADD COLUMN IF NOT EXISTS fill_method text;
ALTER TABLE public.firm_form_submissions ADD COLUMN IF NOT EXISTS recording_ref text;
ALTER TABLE public.firm_form_submissions ADD COLUMN IF NOT EXISTS agreed_at timestamptz;
CREATE INDEX IF NOT EXISTS firm_form_submissions_lead ON public.firm_form_submissions (lead_id) WHERE lead_id IS NOT NULL;
