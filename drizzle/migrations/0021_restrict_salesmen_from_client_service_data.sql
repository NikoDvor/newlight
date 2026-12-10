DROP POLICY IF EXISTS client_vault_items_staff_select ON public.client_vault_items;
DROP POLICY IF EXISTS client_vault_items_calendar_owner_insert ON public.client_vault_items;
DROP POLICY IF EXISTS client_vault_items_calendar_owner_update ON public.client_vault_items;

DROP POLICY IF EXISTS "client vault staff read" ON storage.objects;
DROP POLICY IF EXISTS "client vault staff upload" ON storage.objects;

DROP POLICY IF EXISTS staff_all ON public.growth_actions;
CREATE POLICY staff_all ON public.growth_actions
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS staff_all ON public.growth_campaigns;
CREATE POLICY staff_all ON public.growth_campaigns
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS staff_all ON public.growth_notes;
CREATE POLICY staff_all ON public.growth_notes
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS staff_all ON public.growth_research;
CREATE POLICY staff_all ON public.growth_research
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS staff_all ON public.growth_strategies;
CREATE POLICY staff_all ON public.growth_strategies
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS staff_all ON public.growth_vault_items;
CREATE POLICY staff_all ON public.growth_vault_items
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS staff_all ON public.website_events;
CREATE POLICY staff_all ON public.website_events
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS staff_all ON public.website_page_reviews;
CREATE POLICY staff_all ON public.website_page_reviews
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS staff_all ON public.website_speed_checks;
CREATE POLICY staff_all ON public.website_speed_checks
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()));