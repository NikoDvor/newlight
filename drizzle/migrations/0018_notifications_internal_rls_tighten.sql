DROP POLICY IF EXISTS "admin_owned_rows" ON public.notifications;
DROP POLICY IF EXISTS "nl_internal_admin_all" ON public.notifications;
DROP POLICY IF EXISTS "nl_internal_staff_insert" ON public.notifications;
DROP POLICY IF EXISTS "nl_internal_staff_own_select" ON public.notifications;
DROP POLICY IF EXISTS "nl_internal_staff_own_update" ON public.notifications;

CREATE POLICY "nl_internal_admin_all" ON public.notifications FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));

CREATE POLICY "nl_internal_staff_insert" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (client_id IS NULL AND private.is_newlight_staff(auth.uid()));

CREATE POLICY "nl_internal_staff_own_select" ON public.notifications FOR SELECT TO authenticated
  USING (client_id IS NULL AND recipient_user_id = auth.uid() AND private.is_newlight_staff(auth.uid()));

CREATE POLICY "nl_internal_staff_own_update" ON public.notifications FOR UPDATE TO authenticated
  USING (client_id IS NULL AND recipient_user_id = auth.uid() AND private.is_newlight_staff(auth.uid()))
  WITH CHECK (client_id IS NULL AND recipient_user_id = auth.uid() AND private.is_newlight_staff(auth.uid()));
