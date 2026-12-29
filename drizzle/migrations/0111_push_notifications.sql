-- Phone push notifications (Dec 28 2026, Niko · Day 4). Idempotent.
-- A person turns on notifications on their phone or computer (installed app or browser); every new bell item
-- (public.notifications) is pushed to them right away by the push-send edge function. The app's push key pair is made
-- by push-send on first use and kept in nl_push_config (no grants: never readable from the browser).

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_ok_at timestamptz,
  failures int NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user ON public.push_subscriptions (user_id);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "own push subscriptions" ON public.push_subscriptions FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;

CREATE TABLE IF NOT EXISTS public.nl_push_config (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  public_key text NOT NULL,
  private_jwk jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.nl_push_config ENABLE ROW LEVEL SECURITY; -- no policies, no grants
REVOKE ALL ON public.nl_push_config FROM anon, authenticated;

-- Who a bell item is for: its recipient; else NewLight's admins (client_id null); else the firm's managers.
CREATE OR REPLACE FUNCTION public.push_targets(p_notification uuid)
RETURNS TABLE(user_id uuid, endpoint text, p256dh text, auth text, title text, message text, url text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH n AS (SELECT * FROM notifications WHERE id = p_notification),
  who AS (
    SELECT n.recipient_user_id u FROM n WHERE n.recipient_user_id IS NOT NULL
    UNION SELECT r.user_id FROM n, user_roles r WHERE n.recipient_user_id IS NULL AND n.client_id IS NULL AND r.role::text = 'admin'
    UNION SELECT m.user_id FROM n, firm_team_members m WHERE n.recipient_user_id IS NULL AND n.client_id IS NOT NULL
      AND m.client_id = n.client_id AND m.user_id IS NOT NULL AND coalesce(m.status, 'active') NOT IN ('removed', 'paused')
      AND private.firm_can_manage_team(m.user_id, n.client_id)
  )
  SELECT s.user_id, s.endpoint, s.p256dh, s.auth, n.title, n.message,
    -- Same targets as the bells (src/lib/firmNotes.ts firmNoteLink; admin: the Client Overview or the bell page).
    CASE
      WHEN n.client_id IS NULL AND n.linked_type = 'client' AND n.linked_id IS NOT NULL THEN '/admin/client-overview/' || n.linked_id
      WHEN n.client_id IS NULL THEN '/admin/notifications'
      WHEN n.linked_type IN ('svc_record', 'svc_asset') THEN '/firm/growth/compliance'
      WHEN n.linked_type = 'svc_work_item' THEN '/firm/growth'
      WHEN n.linked_type = 'client_report' THEN '/firm/growth/reports'
      WHEN n.linked_type IN ('firm_nl_bdr_lead', 'nl_bdr_lead') AND n.linked_id IS NOT NULL THEN '/firm/lead-organization?lead=' || n.linked_id
      ELSE '/firm' END
  FROM who JOIN push_subscriptions s ON s.user_id = who.u, n
  WHERE s.failures < 5
$$;
REVOKE ALL ON FUNCTION public.push_targets(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_targets(uuid) TO service_role;

-- Demo firms never push (same rule as alerts).
CREATE OR REPLACE FUNCTION private.push_on_notification() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.client_id IS NOT NULL AND NOT private.nl_is_live_firm(NEW.client_id) THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM push_subscriptions LIMIT 1) THEN RETURN NEW; END IF;
  PERFORM net.http_post(
    url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/push-send',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'CRON_SECRET' LIMIT 1)),
    body := jsonb_build_object('action', 'send', 'notification_id', NEW.id));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN RETURN NEW; -- a push can never stop a bell item
END $$;
DROP TRIGGER IF EXISTS push_on_notification ON public.notifications;
CREATE TRIGGER push_on_notification AFTER INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION private.push_on_notification();

CREATE OR REPLACE FUNCTION public.push_subscription_failed(p_endpoint text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  UPDATE push_subscriptions SET failures = failures + 1 WHERE endpoint = p_endpoint
$$;
REVOKE ALL ON FUNCTION public.push_subscription_failed(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_subscription_failed(text) TO service_role;
