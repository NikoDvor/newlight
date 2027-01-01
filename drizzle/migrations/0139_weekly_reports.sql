-- Weekly meeting report (Dec 31 2026, Niko): one row per firm per report week. NewLight staff add notes per section and
-- agenda items before the weekly meeting; "Save to vault" freezes the numbers (snapshot), files the branded report in
-- the firm's Documents (firm_vault_items, category 'report') and keeps it here. The firm's people read it.
CREATE TABLE IF NOT EXISTS public.firm_weekly_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  period_end timestamptz NOT NULL,
  period_label text,
  title text,
  notes jsonb NOT NULL DEFAULT '{}'::jsonb,
  agenda jsonb NOT NULL DEFAULT '[]'::jsonb,
  snapshot jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'saved')),
  saved_at timestamptz,
  saved_by uuid,
  vault_item_id uuid,
  updated_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, period_end)
);
ALTER TABLE public.firm_weekly_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "firm read" ON public.firm_weekly_reports;
CREATE POLICY "firm read" ON public.firm_weekly_reports FOR SELECT TO authenticated
  USING ((SELECT private.firm_all_access()) OR client_id = ANY ((SELECT private.firm_access_ids())::uuid[]));
DROP POLICY IF EXISTS "staff write" ON public.firm_weekly_reports;
CREATE POLICY "staff write" ON public.firm_weekly_reports FOR ALL TO authenticated
  USING ((SELECT private.is_nl_staff(auth.uid()))) WITH CHECK ((SELECT private.is_nl_staff(auth.uid())));
DROP POLICY IF EXISTS "two-step sign-in" ON public.firm_weekly_reports;
CREATE POLICY "two-step sign-in" ON public.firm_weekly_reports AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT private.firm_mfa_ok())) WITH CHECK ((SELECT private.firm_mfa_ok()));
GRANT SELECT, INSERT, UPDATE ON public.firm_weekly_reports TO authenticated;
DROP TRIGGER IF EXISTS zz_firm_change_log ON public.firm_weekly_reports;
CREATE TRIGGER zz_firm_change_log AFTER INSERT OR UPDATE OR DELETE ON public.firm_weekly_reports FOR EACH ROW EXECUTE FUNCTION private.firm_log_change();

-- Is the signed-in person NewLight staff? (weekly report editing inside a firm)
create or replace function public.is_nl_staff_me() returns boolean language sql stable security definer set search_path = public as $$ select coalesce(private.is_nl_staff(auth.uid()), false) $$;
revoke all on function public.is_nl_staff_me() from public, anon;
grant execute on function public.is_nl_staff_me() to authenticated;
