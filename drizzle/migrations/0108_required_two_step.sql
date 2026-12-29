-- Two-step sign-in required for owners, managers and NewLight staff (Dec 28 2026, Niko: "yes"). Idempotent.
-- Before: off unless a firm turned it on. Now a firm's owner (client_owner role or Owner position) and anyone who
-- manages its team always need the emailed/texted code; the firm's setting only decides whether everyone else does
-- ("all"). NewLight staff (admins, Head of Ops, salesmen, support) get an emailed code before their portal opens
-- (firm-two-step { staff: true }); one verified login session lasts 12 hours, same as firms.

CREATE OR REPLACE FUNCTION private.firm_two_step_applies(p_user uuid, p_client uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM (SELECT 1) one
    LEFT JOIN firm_compliance_settings s ON s.client_id = p_client
    LEFT JOIN user_roles r ON r.user_id = p_user AND r.client_id = p_client
    LEFT JOIN firm_team_members m ON m.user_id = p_user AND m.client_id = p_client AND m.status <> 'removed'
    WHERE (r.user_id IS NOT NULL OR m.user_id IS NOT NULL)
      AND (r.role::text = 'client_owner' OR m.position ~* '^\s*owner\s*$' OR private.firm_can_manage_team(p_user, p_client)
           OR s.two_step_scope = 'all'))
$function$;

-- The edge function asks this with the service key (private.* isn't reachable over the API).
CREATE OR REPLACE FUNCTION public.is_newlight_staff_user(p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$ SELECT private.is_newlight_staff(p_user) $$;
REVOKE ALL ON FUNCTION public.is_newlight_staff_user(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_newlight_staff_user(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.staff_two_step_status() RETURNS TABLE(required boolean, verified boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT auth.uid() IS NOT NULL AND private.is_newlight_staff(auth.uid()), private.firm_two_step_verified()
$$;
REVOKE ALL ON FUNCTION public.staff_two_step_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.staff_two_step_status() TO authenticated;

-- Firms that had it off now default to "owners and managers".
UPDATE public.firm_compliance_settings SET two_step_scope = 'owner' WHERE two_step_scope IS NULL OR two_step_scope = 'none';
