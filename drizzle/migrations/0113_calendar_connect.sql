-- Connect Calendar: live Google / Microsoft sync (Dec 28 2026, Niko). Idempotent.
-- calendar_connections holds each person's tokens (no grants: service role only). calendar-oauth starts and finishes
-- the sign-in; calendar-busy-sync (every 15 minutes) writes their app meetings into that calendar and reads its busy
-- times back into calendar_busy (source 'google' / 'microsoft', start/end only).

CREATE TABLE IF NOT EXISTS public.calendar_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google', 'microsoft')),
  account_email text,
  refresh_token text NOT NULL,
  access_token text,
  access_expires_at timestamptz,
  status text NOT NULL DEFAULT 'active',
  last_error text,
  last_sync_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider)
);
ALTER TABLE public.calendar_connections ENABLE ROW LEVEL SECURITY; -- no policies
REVOKE ALL ON public.calendar_connections FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.calendar_oauth_states (
  state_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  return_to text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.calendar_oauth_states ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.calendar_oauth_states FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.calendar_event_pushes (
  event_id uuid NOT NULL,
  provider text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  external_id text,
  pushed_hash text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, provider)
);
ALTER TABLE public.calendar_event_pushes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.calendar_event_pushes FROM anon, authenticated;

ALTER TABLE public.calendar_busy ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'ics';

-- The pasted-link refresh only replaces its own rows now.
CREATE OR REPLACE FUNCTION public.calendar_busy_replace(p_user uuid, p_blocks jsonb, p_error text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF p_error IS NOT NULL THEN
    UPDATE calendar_links SET busy_error = left(p_error, 300), busy_synced_at = now() WHERE user_id = p_user; RETURN;
  END IF;
  DELETE FROM calendar_busy WHERE user_id = p_user AND source = 'ics';
  INSERT INTO calendar_busy (user_id, starts_at, ends_at, source)
  SELECT p_user, (b->>'s')::timestamptz, (b->>'e')::timestamptz, 'ics' FROM jsonb_array_elements(coalesce(p_blocks, '[]')) b
   WHERE (b->>'e')::timestamptz > (b->>'s')::timestamptz LIMIT 3000;
  UPDATE calendar_links SET busy_error = NULL, busy_synced_at = now(),
    busy_count = (SELECT count(*) FROM calendar_busy WHERE user_id = p_user AND source = 'ics') WHERE user_id = p_user;
END $$;

CREATE OR REPLACE FUNCTION public.calendar_busy_replace_source(p_user uuid, p_source text, p_blocks jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  DELETE FROM calendar_busy WHERE user_id = p_user AND source = p_source;
  INSERT INTO calendar_busy (user_id, starts_at, ends_at, source)
  SELECT p_user, (b->>'s')::timestamptz, (b->>'e')::timestamptz, p_source FROM jsonb_array_elements(coalesce(p_blocks, '[]')) b
   WHERE (b->>'e')::timestamptz > (b->>'s')::timestamptz LIMIT 3000;
END $$;
REVOKE ALL ON FUNCTION public.calendar_busy_replace_source(uuid, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_busy_replace_source(uuid, text, jsonb) TO service_role;

-- What the person sees (never tokens).
CREATE OR REPLACE FUNCTION public.my_calendar_connections() RETURNS TABLE(provider text, account_email text, status text, last_error text, last_sync_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT provider, account_email, status, last_error, last_sync_at FROM calendar_connections WHERE user_id = auth.uid() ORDER BY provider
$$;
REVOKE ALL ON FUNCTION public.my_calendar_connections() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_calendar_connections() TO authenticated;

CREATE OR REPLACE FUNCTION public.calendar_disconnect(p_provider text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  DELETE FROM calendar_busy WHERE user_id = auth.uid() AND source = p_provider;
  DELETE FROM calendar_event_pushes WHERE user_id = auth.uid() AND provider = p_provider;
  DELETE FROM calendar_connections WHERE user_id = auth.uid() AND provider = p_provider;
$$;
REVOKE ALL ON FUNCTION public.calendar_disconnect(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.calendar_disconnect(text) TO authenticated;

-- A person's meetings to push (both NewLight and firm calendars), including recently cancelled ones.
CREATE OR REPLACE FUNCTION public.calendar_push_events(p_user uuid)
RETURNS TABLE(id uuid, title text, starts_at timestamptz, ends_at timestamptz, join_url text, cancelled boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT e.id, e.title, e.starts_at, e.ends_at, e.zoom_join_url, coalesce(e.attendance, '') IN ('rescheduled', 'cancelled')
    FROM bdr_calendar_events e WHERE e.user_id = p_user AND e.starts_at > now() - interval '1 day' AND e.starts_at < now() + interval '90 days'
  UNION ALL
  SELECT e.id, e.title, e.starts_at, e.ends_at, e.zoom_join_url, coalesce(e.attendance, '') IN ('rescheduled', 'cancelled')
    FROM firm_bdr_calendar_events e WHERE e.user_id = p_user AND e.starts_at > now() - interval '1 day' AND e.starts_at < now() + interval '90 days'
$$;
REVOKE ALL ON FUNCTION public.calendar_push_events(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_push_events(uuid) TO service_role;

-- Busy times now refresh every 15 minutes (pasted links and connected calendars).
DO $$ BEGIN PERFORM cron.unschedule('calendar-busy-sync'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('calendar-busy-sync', '*/15 * * * *', $cron$
  SELECT net.http_post(
    url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/calendar-busy-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'CRON_SECRET' LIMIT 1)),
    body := '{"action":"run"}'::jsonb);
$cron$);
