-- Dec 31 2026 (Niko): each firm has an assigned NewLight employee (clients.nl_owner_id: gets the firm's alerts,
-- change requests and to-dos) and a point of contact (clients.nl_poc_id: the person the firm sees as its contact).
-- No point of contact picked = the assigned employee (or the weekly check-in host), as before.
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS nl_poc_id uuid;

CREATE OR REPLACE FUNCTION public.firm_team_contact(p_client_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o uuid; nm text; em text; nxt timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT (p_client_id = ANY (private.firm_access_ids()) OR private.firm_all_access()) THEN RETURN NULL; END IF;
  SELECT nl_poc_id INTO o FROM public.clients WHERE id = p_client_id;
  o := coalesce(o, private.nl_firm_owner(p_client_id));
  SELECT full_name, email INTO nm, em FROM public.employee_profiles WHERE user_id = o LIMIT 1;
  SELECT min(starts_at) INTO nxt FROM public.bdr_calendar_events
   WHERE client_id = p_client_id AND meeting_kind = 'service' AND starts_at > now() AND coalesce(attendance, '') NOT IN ('cancelled', 'rescheduled');
  RETURN jsonb_build_object('name', nm, 'email', em, 'next_checkin', nxt);
END $$;
REVOKE ALL ON FUNCTION public.firm_team_contact(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_team_contact(uuid) TO authenticated;
