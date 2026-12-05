-- 1) growth_strategies
CREATE TABLE public.growth_strategies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('client_acquisition','engagement','viewership')),
  name text NOT NULL,
  description text,
  playbook text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.growth_strategies TO authenticated;
GRANT ALL ON public.growth_strategies TO service_role;
ALTER TABLE public.growth_strategies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all" ON public.growth_strategies
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()));
CREATE POLICY "client_read" ON public.growth_strategies
  FOR SELECT TO authenticated
  USING (client_id IS NULL OR private.user_has_client_access(auth.uid(), client_id));
CREATE TRIGGER growth_strategies_updated_at
  BEFORE UPDATE ON public.growth_strategies
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2) growth_research
CREATE TABLE public.growth_research (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  title text NOT NULL,
  audience text,
  competitors text,
  angle text,
  hypothesis text,
  sources text,
  notes text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved')),
  approved_by uuid,
  approved_at timestamptz,
  is_private boolean NOT NULL DEFAULT false,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.growth_research TO authenticated;
GRANT ALL ON public.growth_research TO service_role;
ALTER TABLE public.growth_research ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all" ON public.growth_research
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()));
CREATE POLICY "client_read_public" ON public.growth_research
  FOR SELECT TO authenticated
  USING (private.user_has_client_access(auth.uid(), client_id) AND is_private = false);
CREATE TRIGGER growth_research_updated_at
  BEFORE UPDATE ON public.growth_research
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3) growth_vault_items
CREATE TABLE public.growth_vault_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('ad_creative','landing_page')),
  platform text,
  title text NOT NULL,
  copy text,
  media_path text,
  drive_url text,
  landing_url text,
  strategy_id uuid REFERENCES public.growth_strategies(id) ON DELETE SET NULL,
  research_id uuid REFERENCES public.growth_research(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.ad_campaigns(id) ON DELETE SET NULL,
  source_post_id uuid REFERENCES public.social_posts(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'idea' CHECK (status IN ('idea','testing','winner','retired')),
  compliance_status text NOT NULL DEFAULT 'not_submitted' CHECK (compliance_status IN ('not_submitted','pending','approved','changes_requested')),
  compliance_approved_by text,
  compliance_approved_at timestamptz,
  impressions int,
  clicks int,
  spend numeric,
  leads int,
  conversions int,
  visits int,
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.growth_vault_items TO authenticated;
GRANT ALL ON public.growth_vault_items TO service_role;
ALTER TABLE public.growth_vault_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all" ON public.growth_vault_items
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()));
CREATE POLICY "client_read" ON public.growth_vault_items
  FOR SELECT TO authenticated
  USING (private.user_has_client_access(auth.uid(), client_id));
CREATE INDEX growth_vault_items_client_kind_status_idx
  ON public.growth_vault_items (client_id, kind, status);
CREATE TRIGGER growth_vault_items_updated_at
  BEFORE UPDATE ON public.growth_vault_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4) social_posts
ALTER TABLE public.social_posts
  ADD COLUMN IF NOT EXISTS strategy_id uuid REFERENCES public.growth_strategies(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES public.social_accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS impressions int,
  ADD COLUMN IF NOT EXISTS saves int,
  ADD COLUMN IF NOT EXISTS profile_views int,
  ADD COLUMN IF NOT EXISTS dms int,
  ADD COLUMN IF NOT EXISTS bookings int,
  ADD COLUMN IF NOT EXISTS compliance_approved_by text,
  ADD COLUMN IF NOT EXISTS compliance_approved_at timestamptz;

-- 5) ad_campaigns
ALTER TABLE public.ad_campaigns
  ADD COLUMN IF NOT EXISTS research_id uuid REFERENCES public.growth_research(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.ad_campaigns_require_research()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'active' AND NOT EXISTS (
    SELECT 1 FROM public.growth_research r
    WHERE r.id = NEW.research_id AND r.status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Market research must be approved before a campaign can go live';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.ad_campaigns_require_research() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER ad_campaigns_require_research
  BEFORE INSERT OR UPDATE ON public.ad_campaigns
  FOR EACH ROW EXECUTE FUNCTION public.ad_campaigns_require_research();

-- 6) storage policies for bucket growth-media
CREATE POLICY "growth_media_staff_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'growth-media' AND (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid())));
CREATE POLICY "growth_media_staff_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'growth-media' AND (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid())));
CREATE POLICY "growth_media_staff_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'growth-media' AND (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid())))
  WITH CHECK (bucket_id = 'growth-media' AND (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid())));
CREATE POLICY "growth_media_staff_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'growth-media' AND (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid())));
CREATE POLICY "growth_media_client_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'growth-media' AND private.user_has_client_access(auth.uid(), ((storage.foldername(name))[1])::uuid));