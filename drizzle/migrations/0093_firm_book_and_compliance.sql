-- Dec 23 2026 (Niko) · Phases 4 and 5 of the financial-firm finish plan. Idempotent.
-- Phase 4: insurance conversion deadlines and yearly beneficiary checks on holdings; every monitoring task has an owner.
-- Phase 5: testimonial / endorsement / third-party rating checklist that blocks approval until complete (same keys and
--          wording tests as src/lib/endorsementRules.ts), first/last use and re-review dates on library items, and the
--          firm's SEC CRD number for its Form ADV / CRS links.

-- ── Phase 4 ──
ALTER TABLE public.firm_holdings ADD COLUMN IF NOT EXISTS conversion_by date;
ALTER TABLE public.firm_holdings ADD COLUMN IF NOT EXISTS beneficiary_checked_at date;
ALTER TABLE public.firm_monitor_items ADD COLUMN IF NOT EXISTS assigned_to uuid;
CREATE INDEX IF NOT EXISTS firm_monitor_items_assigned ON public.firm_monitor_items (client_id, assigned_to) WHERE status = 'open';

-- ── Phase 5 ──
ALTER TABLE public.firm_marketing_approvals ADD COLUMN IF NOT EXISTS endorsement_check jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.firm_marketing_approvals ADD COLUMN IF NOT EXISTS first_used_at date;
ALTER TABLE public.firm_marketing_approvals ADD COLUMN IF NOT EXISTS last_used_at date;
ALTER TABLE public.firm_marketing_approvals ADD COLUMN IF NOT EXISTS next_review_at date;
ALTER TABLE public.firm_compliance_settings ADD COLUMN IF NOT EXISTS firm_crd text;

CREATE OR REPLACE FUNCTION private.firm_endorsement_missing(p_kind text, p_content text, p_check jsonb) RETURNS text[]
LANGUAGE sql IMMUTABLE AS $$
  WITH f AS (
    SELECT coalesce(p_content, '') ~* '\m(rated|rating|ranked|ranking|award|best of|top [0-9]+|five[- ]star|5[- ]star|forbes|barron''?s|financial times)\M' AS rating,
           (p_kind = 'review' OR coalesce(p_content, '') ~* '\m(testimonial|endorse|reviews?|reviewed|client story|google review|says|said|recommends? (us|him|her|them)|recommended (us|him|her|them))\M'
             OR coalesce(p_content, '') ~ '["“][^"”]{15,}["”]') AS testi,
           coalesce(p_content, '') ~* 'testimonial|review|endorse' AS named
  ), need AS (
    SELECT unnest(
      CASE WHEN f.testi AND NOT (p_kind <> 'review' AND f.rating AND NOT f.named)
        THEN ARRAY['client_status','compensation','conflicts','written_agreement','not_cherry_picked'] ELSE ARRAY[]::text[] END
      || CASE WHEN f.rating THEN ARRAY['rating_date','rating_provider','rating_paid','rating_fair'] ELSE ARRAY[]::text[] END) AS k
    FROM f
  )
  SELECT coalesce(array_agg(k), ARRAY[]::text[]) FROM need WHERE coalesce((p_check ->> k)::boolean, false) = false
$$;

CREATE OR REPLACE FUNCTION private.firm_endorsement_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE miss text[];
BEGIN
  IF NEW.status NOT IN ('approved','published') OR NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  IF coalesce(auth.role(), '') = 'service_role' THEN RETURN NEW; END IF;
  miss := private.firm_endorsement_missing(NEW.kind, NEW.content, NEW.endorsement_check);
  IF array_length(miss, 1) > 0 THEN
    RAISE EXCEPTION 'Testimonial / rating checklist not complete: %', array_to_string(miss, ', ');
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS firm_endorsement_guard ON public.firm_marketing_approvals;
CREATE TRIGGER firm_endorsement_guard BEFORE UPDATE OF status ON public.firm_marketing_approvals
  FOR EACH ROW EXECUTE FUNCTION private.firm_endorsement_guard();
