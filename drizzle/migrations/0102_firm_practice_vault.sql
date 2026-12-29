-- Dec 26 2026 (Niko · Dialer Wave 3): the Practice Vault. Each AI practice round a firm rep does is saved here
-- (transcript, score, tip, audio in the private "practice" bucket). The rep sees their own rounds, the firm's
-- managers see everyone's, and a round a manager marks as a team example is visible to the whole firm.
-- Rows are written only by the practice-bot edge function (service role); browsers read, mark examples, delete.
CREATE TABLE IF NOT EXISTS public.firm_practice_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  rep_name text,
  scenario text NOT NULL,
  niche text,
  transcript jsonb NOT NULL DEFAULT '[]'::jsonb,
  score jsonb NOT NULL DEFAULT '{}'::jsonb,
  total int,
  tip text,
  audio_path text,
  duration_sec int,
  is_example boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS firm_practice_sessions_client_idx ON public.firm_practice_sessions(client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS firm_practice_sessions_user_idx ON public.firm_practice_sessions(user_id, created_at DESC);
ALTER TABLE public.firm_practice_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "practice read" ON public.firm_practice_sessions;
CREATE POLICY "practice read" ON public.firm_practice_sessions FOR SELECT TO authenticated USING (
  (SELECT private.firm_all_access())
  OR user_id = (SELECT auth.uid())
  OR private.firm_can_manage_team((SELECT auth.uid()), client_id)
  OR (is_example AND client_id = ANY ((SELECT private.firm_access_ids())::uuid[]))
);
DROP POLICY IF EXISTS "practice mark example" ON public.firm_practice_sessions;
CREATE POLICY "practice mark example" ON public.firm_practice_sessions FOR UPDATE TO authenticated
  USING ((SELECT private.firm_all_access()) OR private.firm_can_manage_team((SELECT auth.uid()), client_id))
  WITH CHECK ((SELECT private.firm_all_access()) OR private.firm_can_manage_team((SELECT auth.uid()), client_id));
DROP POLICY IF EXISTS "practice delete" ON public.firm_practice_sessions;
CREATE POLICY "practice delete" ON public.firm_practice_sessions FOR DELETE TO authenticated
  USING ((SELECT private.firm_all_access()) OR user_id = (SELECT auth.uid()) OR private.firm_can_manage_team((SELECT auth.uid()), client_id));
DROP POLICY IF EXISTS "two-step sign-in" ON public.firm_practice_sessions;
CREATE POLICY "two-step sign-in" ON public.firm_practice_sessions AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT private.firm_mfa_ok())) WITH CHECK ((SELECT private.firm_mfa_ok()));

REVOKE ALL ON public.firm_practice_sessions FROM anon;
GRANT SELECT, UPDATE (is_example), DELETE ON public.firm_practice_sessions TO authenticated;
GRANT ALL ON public.firm_practice_sessions TO service_role;

-- Private bucket for practice audio; only the practice-bot edge function (service role) reads and writes it.
INSERT INTO storage.buckets (id, name, public) VALUES ('practice', 'practice', false) ON CONFLICT (id) DO NOTHING;
