ALTER TABLE public.employee_profiles
  ADD COLUMN daily_call_target integer NOT NULL DEFAULT 250 CHECK (daily_call_target > 0 AND daily_call_target <= 2000),
  ADD COLUMN avatar_url text,
  ADD COLUMN show_on_sales_board boolean NOT NULL DEFAULT true;

CREATE TABLE public.sales_rep_days_off (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  day date NOT NULL,
  reason text,
  logged_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, day)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sales_rep_days_off TO authenticated;
GRANT ALL ON public.sales_rep_days_off TO service_role;
ALTER TABLE public.sales_rep_days_off ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin_all" ON public.sales_rep_days_off FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()));
CREATE POLICY "own_select" ON public.sales_rep_days_off FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "own_insert" ON public.sales_rep_days_off FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "own_delete" ON public.sales_rep_days_off FOR DELETE TO authenticated
  USING (user_id = auth.uid());
CREATE INDEX sales_rep_days_off_day_idx ON public.sales_rep_days_off (day);

CREATE POLICY "Admins view all objections" ON public.nl_bdr_objections FOR SELECT TO authenticated
  USING (private.is_admin_or_operator(auth.uid()));

CREATE OR REPLACE FUNCTION public.set_my_avatar(_url text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.employee_profiles SET avatar_url = nullif(trim(_url), ''), updated_at = now() WHERE user_id = auth.uid();
$$;
REVOKE EXECUTE ON FUNCTION public.set_my_avatar(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_avatar(text) TO authenticated;

CREATE POLICY "employee_avatars_public_select" ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'employee-avatars');
CREATE POLICY "employee_avatars_authenticated_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'employee-avatars' AND ((storage.foldername(name))[1] = auth.uid()::text OR private.is_admin_or_operator(auth.uid())));
CREATE POLICY "employee_avatars_authenticated_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'employee-avatars' AND ((storage.foldername(name))[1] = auth.uid()::text OR private.is_admin_or_operator(auth.uid())))
  WITH CHECK (bucket_id = 'employee-avatars' AND ((storage.foldername(name))[1] = auth.uid()::text OR private.is_admin_or_operator(auth.uid())));
CREATE POLICY "employee_avatars_authenticated_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'employee-avatars' AND ((storage.foldername(name))[1] = auth.uid()::text OR private.is_admin_or_operator(auth.uid())));