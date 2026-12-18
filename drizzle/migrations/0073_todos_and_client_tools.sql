ALTER TABLE public.svc_client_plan ADD COLUMN IF NOT EXISTS tools jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE public.nl_todos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 500),
  notes text,
  due_on date NOT NULL DEFAULT current_date,
  done_at timestamptz,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','claude','recurring')),
  recur text CHECK (recur IN ('daily','weekly','monthly')),
  is_template boolean NOT NULL DEFAULT false,
  template_id uuid REFERENCES public.nl_todos(id) ON DELETE SET NULL,
  ended_on date,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.nl_todos TO authenticated;
GRANT ALL ON public.nl_todos TO service_role;

CREATE INDEX nl_todos_user_due_idx ON public.nl_todos (user_id, due_on);
CREATE UNIQUE INDEX nl_todos_template_due_key ON public.nl_todos (template_id, due_on) WHERE template_id IS NOT NULL;

CREATE TRIGGER nl_todos_set_updated_at
  BEFORE UPDATE ON public.nl_todos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.nl_todos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manages own todos" ON public.nl_todos
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "Admins manage all todos" ON public.nl_todos
  FOR ALL TO authenticated
  USING (exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'admin'))
  WITH CHECK (exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'admin'));