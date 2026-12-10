CREATE TABLE IF NOT EXISTS public.client_vault_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  event_id uuid NULL REFERENCES public.bdr_calendar_events(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('file','note','issue','homework')),
  title text NOT NULL,
  body text NULL,
  file_path text NULL,
  file_name text NULL,
  mime_type text NULL,
  size_bytes bigint NULL,
  assigned_to text NULL CHECK (assigned_to IN ('client','newlight')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','done')),
  due_on date NULL,
  done_at timestamptz NULL,
  created_by uuid NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS client_vault_items_client_created_idx
  ON public.client_vault_items (client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS client_vault_items_event_idx
  ON public.client_vault_items (event_id);

DROP TRIGGER IF EXISTS update_client_vault_items_updated_at ON public.client_vault_items;
CREATE TRIGGER update_client_vault_items_updated_at
  BEFORE UPDATE ON public.client_vault_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.client_vault_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "client_vault_items_admin" ON public.client_vault_items;
CREATE POLICY "client_vault_items_admin" ON public.client_vault_items
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS "client_vault_items_staff_select" ON public.client_vault_items;
CREATE POLICY "client_vault_items_staff_select" ON public.client_vault_items
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.employee_profiles e
    WHERE e.user_id = auth.uid() AND coalesce(e.status, 'active') = 'active'
  ));

-- Storage: private bucket 'client-vault'
DROP POLICY IF EXISTS "client vault admin read" ON storage.objects;
CREATE POLICY "client vault admin read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'client-vault' AND private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS "client vault admin upload" ON storage.objects;
CREATE POLICY "client vault admin upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'client-vault' AND private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS "client vault admin update" ON storage.objects;
CREATE POLICY "client vault admin update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'client-vault' AND private.is_admin_or_operator(auth.uid()))
  WITH CHECK (bucket_id = 'client-vault' AND private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS "client vault admin delete" ON storage.objects;
CREATE POLICY "client vault admin delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'client-vault' AND private.is_admin_or_operator(auth.uid()));

DROP POLICY IF EXISTS "client vault staff read" ON storage.objects;
CREATE POLICY "client vault staff read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'client-vault' AND EXISTS (
    SELECT 1 FROM public.employee_profiles e
    WHERE e.user_id = auth.uid() AND coalesce(e.status, 'active') = 'active'
  ));