-- Dec 23 2026 (Niko) · Phases 2 and 3 of the financial-firm finish plan. Idempotent.
-- Phase 2: each person's fixed video room, the firm's sender name, reply-to and archive (Smarsh, Global Relay…) address.
-- Phase 3: the firm's own pipeline step and the close records each firm type must keep before a sale is won, checked
--          here by private.firm_close_missing (same lists as src/lib/firmCloseSteps.ts), and the Medicare Scope of
--          Appointment form kind.

-- ── Phase 2 ──
ALTER TABLE public.firm_team_members ADD COLUMN IF NOT EXISTS meeting_room_url text;
ALTER TABLE public.firm_compliance_settings ADD COLUMN IF NOT EXISTS sender_name text;
ALTER TABLE public.firm_compliance_settings ADD COLUMN IF NOT EXISTS reply_to_email text;
ALTER TABLE public.firm_compliance_settings ADD COLUMN IF NOT EXISTS archive_email text;

-- A salesperson sets their own room link (managers edit anyone's through the table's own policies).
CREATE OR REPLACE FUNCTION public.firm_set_my_room(p_client_id uuid, p_url text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_url IS NOT NULL AND p_url !~* '^https://([a-z0-9-]+\.)*(zoom\.us|teams\.microsoft\.com|teams\.live\.com|meet\.google\.com|webex\.com)/' THEN
    RAISE EXCEPTION 'Use a Zoom, Teams, Google Meet or Webex link';
  END IF;
  UPDATE firm_team_members SET meeting_room_url = p_url
   WHERE client_id = p_client_id AND user_id = auth.uid() AND status <> 'removed';
  IF NOT FOUND THEN RAISE EXCEPTION 'You are not on this firm''s team'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.firm_set_my_room(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_set_my_room(uuid, text) TO authenticated;

-- ── Phase 3 ──
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS firm_step text;
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS close_record jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS close_product text;
DO $$ BEGIN
  ALTER TABLE public.firm_nl_bdr_leads ADD CONSTRAINT firm_close_product_check CHECK (close_product IS NULL OR close_product IN ('medicare','annuity'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.firm_forms DROP CONSTRAINT IF EXISTS firm_forms_kind_check;
ALTER TABLE public.firm_forms ADD CONSTRAINT firm_forms_kind_check CHECK (kind IN ('booking','discovery','onboarding','soa'));

-- The records still missing for this firm type and product (empty = may be won).
CREATE OR REPLACE FUNCTION private.firm_close_missing(p_type text, p_rec jsonb, p_product text) RETURNS text[]
LANGUAGE sql IMMUTABLE AS $$
  WITH need AS (
    SELECT unnest(CASE p_type
      WHEN 'ria' THEN ARRAY['crs_delivered','adv_delivered','agreement_signed','accounts_transferred']
      WHEN 'advisor' THEN ARRAY['crs_delivered','regbi_record','trusted_contact','account_opened','funded']
      WHEN 'hybrid' THEN ARRAY['crs_delivered','capacity_disclosed','agreement_signed','regbi_record','trusted_contact','account_opened','funded']
      WHEN 'insurance' THEN ARRAY['quote','application','underwriting','issued','delivered']
      ELSE ARRAY[]::text[] END
      || CASE
        WHEN p_type IN ('insurance','hybrid') AND p_product = 'medicare' THEN ARRAY['soa_signed','tpmo_disclaimer']
        WHEN p_type IN ('insurance','hybrid','advisor') AND p_product = 'annuity' THEN ARRAY['best_interest_record']
        ELSE ARRAY[]::text[] END) AS k
  )
  SELECT coalesce(array_agg(k), ARRAY[]::text[]) FROM need WHERE coalesce(p_rec -> k ->> 'at', '') = ''
$$;

CREATE OR REPLACE FUNCTION private.firm_close_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t text; miss text[];
BEGIN
  IF NEW.pipeline_stage IS DISTINCT FROM 'won' OR OLD.pipeline_stage = 'won' THEN RETURN NEW; END IF;
  IF coalesce(auth.role(), '') = 'service_role' THEN RETURN NEW; END IF;
  SELECT k.firm_type INTO t FROM clients k WHERE k.id = NEW.client_id;
  miss := private.firm_close_missing(t, NEW.close_record, NEW.close_product);
  IF array_length(miss, 1) > 0 THEN
    RAISE EXCEPTION 'Close records missing before won: %', array_to_string(miss, ', ');
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS firm_close_guard ON public.firm_nl_bdr_leads;
CREATE TRIGGER firm_close_guard BEFORE UPDATE OF pipeline_stage ON public.firm_nl_bdr_leads
  FOR EACH ROW EXECUTE FUNCTION private.firm_close_guard();
