CREATE TABLE public.growth_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  module text NOT NULL DEFAULT 'general' CHECK (module IN ('website','seo','ads','social','ai_visibility','tracking','general')),
  kind text NOT NULL DEFAULT 'note' CHECK (kind IN ('note','meeting')),
  meeting_date date,
  title text,
  body text NOT NULL DEFAULT '',
  is_private boolean NOT NULL DEFAULT false,
  author_user_id uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.growth_notes TO authenticated;
GRANT ALL ON public.growth_notes TO service_role;
ALTER TABLE public.growth_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all" ON public.growth_notes
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()));
CREATE POLICY "client_read_public" ON public.growth_notes
  FOR SELECT TO authenticated
  USING (private.user_has_client_access(auth.uid(), client_id) AND is_private = false);
CREATE INDEX growth_notes_client_module_created_at_idx
  ON public.growth_notes (client_id, module, created_at DESC);
CREATE TRIGGER growth_notes_updated_at
  BEFORE UPDATE ON public.growth_notes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.growth_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  module text NOT NULL CHECK (module IN ('website','seo','ads','social','ai_visibility','tracking','general')),
  title text NOT NULL,
  why text,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','rule','meeting')),
  rule_key text,
  note_id uuid REFERENCES public.growth_notes(id) ON DELETE SET NULL,
  owner_user_id uuid,
  due_date date,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('high','medium','low')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','dismissed')),
  done_at timestamptz,
  is_private boolean NOT NULL DEFAULT false,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.growth_actions TO authenticated;
GRANT ALL ON public.growth_actions TO service_role;
ALTER TABLE public.growth_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all" ON public.growth_actions
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()));
CREATE POLICY "client_read_public" ON public.growth_actions
  FOR SELECT TO authenticated
  USING (private.user_has_client_access(auth.uid(), client_id) AND is_private = false);
CREATE UNIQUE INDEX growth_actions_client_rule_key_uidx
  ON public.growth_actions (client_id, rule_key) WHERE rule_key IS NOT NULL;
CREATE INDEX growth_actions_client_module_status_idx
  ON public.growth_actions (client_id, module, status);
CREATE TRIGGER growth_actions_updated_at
  BEFORE UPDATE ON public.growth_actions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();