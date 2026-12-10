-- helpers
CREATE OR REPLACE FUNCTION private.owns_nl_deal(_uid uuid, _deal uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select exists (select 1 from public.crm_deals d where d.id = _deal and d.assigned_user = _uid)
      or exists (select 1 from public.nl_bdr_leads l where l.crm_deal_id = _deal and l.user_id = _uid)
$$;
CREATE OR REPLACE FUNCTION private.owns_nl_lead(_uid uuid, _lead uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select exists (select 1 from public.nl_bdr_leads l where l.id = _lead and l.user_id = _uid)
$$;
GRANT EXECUTE ON FUNCTION private.owns_nl_deal(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.owns_nl_lead(uuid, uuid) TO authenticated;

-- A) own-only for salesmen, all for admins
-- crm_deals
DROP POLICY IF EXISTS admin_owned_rows ON public.crm_deals;
DROP POLICY IF EXISTS nl_int_admin ON public.crm_deals;
DROP POLICY IF EXISTS nl_int_staff_own ON public.crm_deals;
CREATE POLICY nl_int_admin ON public.crm_deals FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));
CREATE POLICY nl_int_staff_own ON public.crm_deals FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_newlight_staff(auth.uid()) AND (assigned_user = auth.uid() OR private.owns_nl_deal(auth.uid(), id)))
  WITH CHECK (client_id IS NULL AND private.is_newlight_staff(auth.uid()) AND (assigned_user = auth.uid() OR private.owns_nl_deal(auth.uid(), id)));

-- crm_tasks
DROP POLICY IF EXISTS admin_owned_rows ON public.crm_tasks;
DROP POLICY IF EXISTS nl_int_admin ON public.crm_tasks;
DROP POLICY IF EXISTS nl_int_staff_own ON public.crm_tasks;
CREATE POLICY nl_int_admin ON public.crm_tasks FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));
CREATE POLICY nl_int_staff_own ON public.crm_tasks FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_newlight_staff(auth.uid()) AND (assigned_user = auth.uid() OR created_by = auth.uid() OR (deal_id IS NOT NULL AND private.owns_nl_deal(auth.uid(), deal_id)) OR (related_type IN ('lead','bdr_lead') AND private.owns_nl_lead(auth.uid(), related_id))))
  WITH CHECK (client_id IS NULL AND private.is_newlight_staff(auth.uid()) AND (assigned_user = auth.uid() OR created_by = auth.uid() OR (deal_id IS NOT NULL AND private.owns_nl_deal(auth.uid(), deal_id)) OR (related_type IN ('lead','bdr_lead') AND private.owns_nl_lead(auth.uid(), related_id))));

-- crm_contacts
DROP POLICY IF EXISTS admin_owned_rows ON public.crm_contacts;
DROP POLICY IF EXISTS nl_int_admin ON public.crm_contacts;
DROP POLICY IF EXISTS nl_int_staff_own ON public.crm_contacts;
CREATE POLICY nl_int_admin ON public.crm_contacts FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));
CREATE POLICY nl_int_staff_own ON public.crm_contacts FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_newlight_staff(auth.uid()) AND (contact_owner = auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_newlight_staff(auth.uid()) AND (contact_owner = auth.uid()));

-- crm_companies
DROP POLICY IF EXISTS admin_owned_rows ON public.crm_companies;
DROP POLICY IF EXISTS nl_int_admin ON public.crm_companies;
DROP POLICY IF EXISTS nl_int_staff_own ON public.crm_companies;
CREATE POLICY nl_int_admin ON public.crm_companies FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));
CREATE POLICY nl_int_staff_own ON public.crm_companies FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_newlight_staff(auth.uid()) AND (assigned_salesman_user_id = auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_newlight_staff(auth.uid()) AND (assigned_salesman_user_id = auth.uid()));

-- crm_activities
DROP POLICY IF EXISTS admin_owned_rows ON public.crm_activities;
DROP POLICY IF EXISTS nl_int_admin ON public.crm_activities;
DROP POLICY IF EXISTS nl_int_staff_own ON public.crm_activities;
CREATE POLICY nl_int_admin ON public.crm_activities FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));
CREATE POLICY nl_int_staff_own ON public.crm_activities FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_newlight_staff(auth.uid()) AND (created_by = auth.uid() OR (related_type IN ('lead','bdr_lead') AND private.owns_nl_lead(auth.uid(), related_id)) OR (related_type = 'crm_deal' AND private.owns_nl_deal(auth.uid(), related_id))))
  WITH CHECK (client_id IS NULL AND private.is_newlight_staff(auth.uid()) AND (created_by = auth.uid() OR (related_type IN ('lead','bdr_lead') AND private.owns_nl_lead(auth.uid(), related_id)) OR (related_type = 'crm_deal' AND private.owns_nl_deal(auth.uid(), related_id))));

-- nl_sourced_leads
DROP POLICY IF EXISTS admin_owned_rows ON public.nl_sourced_leads;
DROP POLICY IF EXISTS nl_int_admin ON public.nl_sourced_leads;
DROP POLICY IF EXISTS nl_int_staff_own ON public.nl_sourced_leads;
CREATE POLICY nl_int_admin ON public.nl_sourced_leads FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));
CREATE POLICY nl_int_staff_own ON public.nl_sourced_leads FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_newlight_staff(auth.uid()) AND (user_id = auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_newlight_staff(auth.uid()) AND (user_id = auth.uid()));

-- B) document_envelopes
DROP POLICY IF EXISTS admin_owned_staff_read ON public.document_envelopes;
DROP POLICY IF EXISTS nl_int_admin_read ON public.document_envelopes;
DROP POLICY IF EXISTS nl_int_staff_own_read ON public.document_envelopes;
CREATE POLICY nl_int_admin_read ON public.document_envelopes FOR SELECT TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));
CREATE POLICY nl_int_staff_own_read ON public.document_envelopes FOR SELECT TO authenticated
  USING (client_id IS NULL AND private.is_newlight_staff(auth.uid()) AND (created_by = auth.uid() OR (related_type = 'crm_deal' AND private.owns_nl_deal(auth.uid(), related_id))));

-- C) admin-only
DROP POLICY IF EXISTS admin_owned_rows ON public.calendars;
DROP POLICY IF EXISTS nl_int_admin ON public.calendars;
CREATE POLICY nl_int_admin ON public.calendars FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS admin_owned_rows ON public.calendar_events;
DROP POLICY IF EXISTS nl_int_admin ON public.calendar_events;
CREATE POLICY nl_int_admin ON public.calendar_events FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS admin_owned_rows ON public.calendar_availability;
DROP POLICY IF EXISTS nl_int_admin ON public.calendar_availability;
CREATE POLICY nl_int_admin ON public.calendar_availability FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS admin_owned_rows ON public.calendar_appointment_types;
DROP POLICY IF EXISTS nl_int_admin ON public.calendar_appointment_types;
CREATE POLICY nl_int_admin ON public.calendar_appointment_types FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS admin_owned_rows ON public.forms;
DROP POLICY IF EXISTS nl_int_admin ON public.forms;
CREATE POLICY nl_int_admin ON public.forms FOR ALL TO authenticated
  USING (client_id IS NULL AND COALESCE(is_global,false) = false AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND COALESCE(is_global,false) = false AND private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS admin_owned_rows ON public.form_fields;
DROP POLICY IF EXISTS nl_int_admin ON public.form_fields;
CREATE POLICY nl_int_admin ON public.form_fields FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS admin_owned_rows ON public.form_submissions;
DROP POLICY IF EXISTS nl_int_admin ON public.form_submissions;
CREATE POLICY nl_int_admin ON public.form_submissions FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));

-- D) read for staff, write for admins only
DROP POLICY IF EXISTS admin_owned_rows ON public.client_branding;
DROP POLICY IF EXISTS nl_int_admin ON public.client_branding;
DROP POLICY IF EXISTS nl_int_staff_read ON public.client_branding;
CREATE POLICY nl_int_admin ON public.client_branding FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));
CREATE POLICY nl_int_staff_read ON public.client_branding FOR SELECT TO authenticated
  USING (client_id IS NULL AND private.is_newlight_staff(auth.uid()));

DROP POLICY IF EXISTS admin_owned_rows ON public.client_forms;
DROP POLICY IF EXISTS nl_int_admin ON public.client_forms;
DROP POLICY IF EXISTS nl_int_staff_read ON public.client_forms;
CREATE POLICY nl_int_admin ON public.client_forms FOR ALL TO authenticated
  USING (client_id IS NULL AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (client_id IS NULL AND private.is_admin_or_operator(auth.uid()));
CREATE POLICY nl_int_staff_read ON public.client_forms FOR SELECT TO authenticated
  USING (client_id IS NULL AND private.is_newlight_staff(auth.uid()));