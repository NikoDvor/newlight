# Architecture rules

- Keep Pipeline Guide as one read-only page shared by employee and admin training routes, using a shared entry card; this keeps the training content consistent without changing pipeline behavior.
- Lead-pool sources (AdvizorPro, SEC roster) only insert new CRDs into nl_lead_pool_firms and then call nl_territory_sync_pool; they never update existing pool rows, and city queueing stays in that one SQL function. Why: claimed/owned firms and each salesman's city order must not be disturbed by a reload.
- Edge functions create, change or delete Zoom meetings only through the *ForHost helpers in supabase/functions/_shared/zoom.ts, passing the calendar owner's user id; the host-or-company decision lives in _shared/zoomHostLogic.ts (pure, tested in src/test/zoomHost.test.ts). Why: the owner's own Zoom is tried first and the company Zoom must stay the fallback so a booking never fails.
- nl_zoom_connections has no RLS policies and no grants to signed-in roles; browser code reads only my_zoom_connection() / admin_zoom_connections(). Why: Zoom tokens must stay service-role only.
