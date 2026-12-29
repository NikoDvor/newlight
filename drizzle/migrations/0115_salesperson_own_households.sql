-- Dec 29 2026 (Niko): a firm's salespeople see only the households they own. firm_households already had the
-- restrictive "salesperson own rows" policy; the household's members, accounts and documents did not, so a salesperson
-- could still read another advisor's household details by its id. Owners, compliance and NewLight staff are unaffected.
CREATE OR REPLACE FUNCTION private.firm_household_visible(p_household uuid, p_client uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT NOT (p_client = ANY (private.firm_salesperson_ids()))
      OR p_household IS NULL
      OR EXISTS (SELECT 1 FROM public.firm_households h WHERE h.id = p_household
                 AND (h.advisor_user_id = auth.uid() OR h.created_by = auth.uid()));
$$;
REVOKE ALL ON FUNCTION private.firm_household_visible(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION private.firm_household_visible(uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "salesperson own households" ON public.firm_household_members;
CREATE POLICY "salesperson own households" ON public.firm_household_members AS RESTRICTIVE FOR ALL TO authenticated
  USING (private.firm_household_visible(household_id, client_id)) WITH CHECK (private.firm_household_visible(household_id, client_id));
DROP POLICY IF EXISTS "salesperson own households" ON public.firm_holdings;
CREATE POLICY "salesperson own households" ON public.firm_holdings AS RESTRICTIVE FOR ALL TO authenticated
  USING (private.firm_household_visible(household_id, client_id)) WITH CHECK (private.firm_household_visible(household_id, client_id));
DROP POLICY IF EXISTS "salesperson own households" ON public.firm_vault_items;
CREATE POLICY "salesperson own households" ON public.firm_vault_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (private.firm_household_visible(household_id, client_id)) WITH CHECK (private.firm_household_visible(household_id, client_id));
