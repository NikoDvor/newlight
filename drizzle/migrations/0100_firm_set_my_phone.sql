-- Dec 26 2026 (Niko): every firm team member adds their mobile number when they set up their account
-- (ActivateAccount), for two-step sign-in codes by text. Saves it on all of their firm_team_members rows.
CREATE OR REPLACE FUNCTION public.firm_set_my_phone(p_phone text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'); n integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF length(d) = 11 AND left(d, 1) = '1' THEN d := substr(d, 2); END IF;
  IF length(d) <> 10 THEN RAISE EXCEPTION 'Enter a 10-digit mobile number'; END IF;
  UPDATE firm_team_members SET phone = '(' || substr(d, 1, 3) || ') ' || substr(d, 4, 3) || '-' || substr(d, 7, 4)
   WHERE user_id = auth.uid() AND status <> 'removed';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.firm_set_my_phone(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_set_my_phone(text) TO authenticated;
