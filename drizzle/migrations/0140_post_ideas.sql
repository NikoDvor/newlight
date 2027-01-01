-- Weekly LinkedIn post ideas (Dec 31 2026, Niko): the firm owner sends next week's ideas from a to-do
-- (Wednesdays from 9 AM firm time); a scheduled Claude task turns them into post drafts (svc_records,
-- status in_review) on Thursday night; the Sunday "Review your LinkedIn posts" to-do follows. Idempotent.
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

-- The owner (or anyone on the firm team, or NewLight managing the account) sends the ideas.
CREATE OR REPLACE FUNCTION public.firm_submit_post_ideas(p_client_id uuid, p_ideas text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE tz text; wk date; t text := btrim(coalesce(p_ideas, ''));
BEGIN
  IF auth.uid() IS NULL OR NOT (private.is_nl_staff(auth.uid()) OR EXISTS (SELECT 1 FROM firm_team_members m WHERE m.client_id = p_client_id AND m.user_id = auth.uid() AND m.left_at IS NULL)) THEN
    RAISE EXCEPTION 'Not allowed' USING errcode = '42501';
  END IF;
  IF length(t) < 3 THEN RAISE EXCEPTION 'Type at least one idea'; END IF;
  IF length(t) > 8000 THEN t := left(t, 8000); END IF;
  SELECT coalesce(timezone, 'America/Los_Angeles') INTO tz FROM clients WHERE id = p_client_id;
  wk := (date_trunc('week', (now() AT TIME ZONE tz)) + interval '7 days')::date;
  INSERT INTO firm_post_ideas (client_id, week_start, ideas, submitted_by) VALUES (p_client_id, wk, t, auth.uid());
  UPDATE nl_todos SET done_at = now() WHERE notes LIKE 'guide:postideas%' AND done_at IS NULL
    AND user_id IN (SELECT user_id FROM firm_team_members WHERE client_id = p_client_id AND user_id IS NOT NULL);
  RETURN jsonb_build_object('week_start', wk);
END $$;
REVOKE ALL ON FUNCTION public.firm_submit_post_ideas(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_submit_post_ideas(uuid, text) TO authenticated;

-- Wednesdays from 9 AM firm time: one "Send next week's LinkedIn post ideas" to-do per firm owner/manager,
-- unless next week's ideas are already in.
CREATE OR REPLACE FUNCTION public.firm_post_idea_todos()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; m record; loc timestamp; wk date; n int := 0;
BEGIN
  FOR r IN SELECT c.id, coalesce(c.timezone, 'America/Los_Angeles') tz FROM clients c
           WHERE c.post_ideas_on AND NOT coalesce(c.is_demo, false) AND coalesce(c.status, '') = 'active' LOOP
    loc := now() AT TIME ZONE r.tz;
    IF extract(isodow FROM loc) <> 3 OR extract(hour FROM loc) < 9 THEN CONTINUE; END IF;
    wk := (date_trunc('week', loc) + interval '7 days')::date;
    IF EXISTS (SELECT 1 FROM firm_post_ideas WHERE client_id = r.id AND week_start = wk) THEN CONTINUE; END IF;
    FOR m IN SELECT DISTINCT t.user_id FROM firm_team_members t
             WHERE t.client_id = r.id AND t.user_id IS NOT NULL AND t.left_at IS NULL AND coalesce(t.status, '') <> 'removed'
               AND coalesce(private.firm_can_manage_team(t.user_id, r.id), false) LOOP
      IF EXISTS (SELECT 1 FROM nl_todos WHERE user_id = m.user_id AND notes = 'guide:postideas:' || wk) THEN CONTINUE; END IF;
      INSERT INTO nl_todos (user_id, list, title, notes, due_on, source, urgent, created_by)
      VALUES (m.user_id, 'sales', 'Send next week''s LinkedIn post ideas', 'guide:postideas:' || wk, loc::date, 'claude', false, NULL);
      n := n + 1;
    END LOOP;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.firm_post_idea_todos() FROM public, anon, authenticated;

DO $$ BEGIN
  PERFORM cron.unschedule('firm-post-idea-todos') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'firm-post-idea-todos');
  PERFORM cron.schedule('firm-post-idea-todos', '17 * * * 3,4', 'select public.firm_post_idea_todos()');
END $$;

DROP TRIGGER IF EXISTS zz_firm_change_log ON public.firm_post_ideas;
CREATE TRIGGER zz_firm_change_log AFTER INSERT OR DELETE OR UPDATE ON public.firm_post_ideas FOR EACH ROW EXECUTE FUNCTION private.firm_log_change();
