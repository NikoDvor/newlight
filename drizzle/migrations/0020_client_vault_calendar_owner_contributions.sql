DROP POLICY IF EXISTS "client_vault_items_calendar_owner_insert" ON public.client_vault_items;
CREATE POLICY "client_vault_items_calendar_owner_insert"
ON public.client_vault_items
FOR INSERT
TO authenticated
WITH CHECK (
  event_id IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM public.bdr_calendar_events e
    WHERE e.id = client_vault_items.event_id
      AND e.user_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS "client_vault_items_calendar_owner_update" ON public.client_vault_items;
CREATE POLICY "client_vault_items_calendar_owner_update"
ON public.client_vault_items
FOR UPDATE
TO authenticated
USING (
  created_by = (SELECT auth.uid())
  AND event_id IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM public.bdr_calendar_events e
    WHERE e.id = client_vault_items.event_id
      AND e.user_id = (SELECT auth.uid())
  )
)
WITH CHECK (
  created_by = (SELECT auth.uid())
  AND event_id IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM public.bdr_calendar_events e
    WHERE e.id = client_vault_items.event_id
      AND e.user_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS "client vault staff upload" ON storage.objects;
CREATE POLICY "client vault staff upload"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'client-vault'
  AND EXISTS (
    SELECT 1
    FROM public.employee_profiles e
    WHERE e.user_id = (SELECT auth.uid())
      AND COALESCE(e.status, 'active') = 'active'
  )
);