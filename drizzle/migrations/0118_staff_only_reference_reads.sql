-- 0118 · NewLight's own reference content is for NewLight staff only (Dec 29 2026, Niko: "he ONLY has access to his
-- sub account system and nothing else"). A firm login could read NewLight's sales training, package defaults, global
-- sales forms and templates straight from the API (the firm app never showed them; accountScope stubs these tables).
-- Staff = any role other than client_owner / client_team, or a NewLight employee profile (no client). Idempotent.
CREATE OR REPLACE FUNCTION private.is_nl_staff(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT exists (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role::text NOT IN ('client_owner', 'client_team'))
      OR exists (SELECT 1 FROM public.employee_profiles WHERE user_id = _uid AND client_id IS NULL)
$$;
REVOKE ALL ON FUNCTION private.is_nl_staff(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION private.is_nl_staff(uuid) TO authenticated;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('nl_training_chapters', 'Members read'),
    ('nl_training_flashcards', 'Members read'),
    ('nl_training_glossary_terms', 'Members read'),
    ('nl_training_modules', 'Members read'),
    ('nl_training_tracks', 'Members read'),
    ('nl_training_questions', 'Training questions readable by members'),
    ('recommendation_package_links', 'Members read'),
    ('nl_package_defaults', 'package defaults read'),
    ('form_templates', 'Members read form templates'),
    ('marketing_content_templates', 'Authenticated can read active templates'),
    ('forms', 'Authenticated read global forms')
  ) v(t, p) LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.p, r.t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'NewLight staff read', r.t);
    IF r.t = 'forms' THEN
      EXECUTE 'CREATE POLICY "NewLight staff read" ON public.forms FOR SELECT TO authenticated USING (is_global = true AND private.is_nl_staff(auth.uid()))';
    ELSE
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (private.is_nl_staff(auth.uid()))', 'NewLight staff read', r.t);
    END IF;
  END LOOP;
END $$;

-- Background scans run only from cron (as the database owner). Signed-in users could call them directly and get back
-- household / contact / webinar ids across every account and trigger reminder emails early.
REVOKE EXECUTE ON FUNCTION public.run_household_review_scan(integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.run_life_event_milestone_scan(integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.run_setup_item_auto_reminder_scan(integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.run_webinar_followup_scan() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.run_webinar_reminder_scan() FROM PUBLIC, anon, authenticated;
