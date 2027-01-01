-- Weekly LinkedIn post ideas (Jan 1 2027, Niko): typed into the weekly report in the Monday meeting; a scheduled
-- Claude task turns them into post drafts (svc_records, status in_review) for the owner to approve. Idempotent.
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS post_ideas_on boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.firm_post_ideas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  ideas text NOT NULL,
  submitted_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  drafted_at timestamptz,
  drafted_count integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS firm_post_ideas_client_week ON public.firm_post_ideas (client_id, week_start);
ALTER TABLE public.firm_post_ideas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "firm reads own post ideas" ON public.firm_post_ideas;
CREATE POLICY "firm reads own post ideas" ON public.firm_post_ideas FOR SELECT TO authenticated
  USING (private.is_nl_staff(auth.uid()) OR EXISTS (SELECT 1 FROM public.firm_team_members t WHERE t.client_id = firm_post_ideas.client_id AND t.user_id = auth.uid() AND t.left_at IS NULL));
DROP POLICY IF EXISTS "staff write post ideas" ON public.firm_post_ideas;
CREATE POLICY "staff write post ideas" ON public.firm_post_ideas FOR ALL TO authenticated
  USING (private.is_nl_staff(auth.uid())) WITH CHECK (private.is_nl_staff(auth.uid()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.firm_post_ideas TO authenticated;

-- Jan 1 2027 (Niko): ideas are typed into the weekly report during the Monday meeting by NewLight staff,
-- not sent from the owner's to-do list. One row per firm per week; editing it again resets drafted_at.
CREATE UNIQUE INDEX IF NOT EXISTS firm_post_ideas_one_per_week ON public.firm_post_ideas (client_id, week_start);
DO $$ BEGIN PERFORM cron.unschedule('firm-post-idea-todos') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'firm-post-idea-todos'); END $$;
DROP FUNCTION IF EXISTS public.firm_post_idea_todos();
DROP FUNCTION IF EXISTS public.firm_submit_post_ideas(uuid, text);
CREATE OR REPLACE FUNCTION public.firm_submit_post_ideas(p_client_id uuid, p_ideas text, p_week_start date DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE tz text; wk date; t text := left(btrim(coalesce(p_ideas, '')), 8000);
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_nl_staff(auth.uid()) THEN RAISE EXCEPTION 'Not allowed' USING errcode = '42501'; END IF;
  SELECT coalesce(timezone, 'America/Los_Angeles') INTO tz FROM clients WHERE id = p_client_id;
  wk := coalesce(p_week_start, (date_trunc('week', (now() AT TIME ZONE tz)) + interval '7 days')::date);
  IF t = '' THEN
    DELETE FROM firm_post_ideas WHERE client_id = p_client_id AND week_start = wk AND drafted_at IS NULL;
    RETURN jsonb_build_object('week_start', wk, 'cleared', true);
  END IF;
  INSERT INTO firm_post_ideas (client_id, week_start, ideas, submitted_by) VALUES (p_client_id, wk, t, auth.uid())
  ON CONFLICT (client_id, week_start) DO UPDATE SET ideas = EXCLUDED.ideas, submitted_by = EXCLUDED.submitted_by,
    drafted_at = CASE WHEN firm_post_ideas.ideas = EXCLUDED.ideas THEN firm_post_ideas.drafted_at ELSE NULL END;
  RETURN jsonb_build_object('week_start', wk);
END $$;
REVOKE ALL ON FUNCTION public.firm_submit_post_ideas(uuid, text, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_submit_post_ideas(uuid, text, date) TO authenticated;

DROP TRIGGER IF EXISTS zz_firm_change_log ON public.firm_post_ideas;
CREATE TRIGGER zz_firm_change_log AFTER INSERT OR DELETE OR UPDATE ON public.firm_post_ideas FOR EACH ROW EXECUTE FUNCTION private.firm_log_change();
