-- 0098 · In-app calling (Dec 23 2026, Niko). Idempotent.
-- Browser softphone (Twilio Voice JS SDK) for NewLight's own Dialer and firm Dialers. Every call starts with voice-call
-- "prepare" (server-side DNC / opt-out / hours / attempts check → one-time ticket), then Twilio fetches TwiML from
-- voice-twiml, which only dials a ticket that is unused and fresh. Twilio key material lives only in nl_voice_config
-- (no grants to signed-in roles, like nl_zoom_connections). Rules: supabase/functions/_shared/voiceRules.ts, voiceToken.ts.

CREATE TABLE IF NOT EXISTS public.nl_voice_config (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  account_sid text, api_key_sid text, api_key_secret text, twiml_app_sid text,
  set_by uuid, set_at timestamptz DEFAULT now()
);
ALTER TABLE public.nl_voice_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nl_voice_config FROM anon, authenticated;

-- Caller-ID numbers: client_id null = NewLight's own Dialer, else that firm's.
CREATE TABLE IF NOT EXISTS public.voice_numbers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL UNIQUE,            -- +1XXXXXXXXXX
  twilio_sid text,
  client_id uuid REFERENCES public.clients(id) ON DELETE CASCADE,
  label text,
  is_default boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.voice_numbers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read numbers" ON public.voice_numbers;
CREATE POLICY "read numbers" ON public.voice_numbers FOR SELECT TO authenticated
  USING (private.is_admin_or_operator(auth.uid()) OR (client_id IS NOT NULL AND private.user_has_client_access(auth.uid(), client_id)));
GRANT SELECT ON public.voice_numbers TO authenticated;

CREATE TABLE IF NOT EXISTS public.voice_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid REFERENCES public.clients(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  lead_id uuid,
  to_number text NOT NULL,
  from_number text NOT NULL,
  ticket_hash text NOT NULL UNIQUE,
  status_key text NOT NULL,
  ticket_expires_at timestamptz NOT NULL,
  used_at timestamptz,
  call_sid text,
  status text NOT NULL DEFAULT 'prepared',  -- prepared | dialing | completed | no-answer | busy | failed | canceled | expired
  record boolean NOT NULL DEFAULT false,
  consent_need text,
  warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  duration_sec int,
  recording_sid text,
  recording_duration int,
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE INDEX IF NOT EXISTS voice_calls_to_recent ON public.voice_calls (to_number, created_at DESC);
CREATE INDEX IF NOT EXISTS voice_calls_client_time ON public.voice_calls (client_id, created_at DESC);
ALTER TABLE public.voice_calls ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read calls" ON public.voice_calls;
CREATE POLICY "read calls" ON public.voice_calls FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.is_admin_or_operator(auth.uid()) OR (client_id IS NOT NULL AND private.firm_can_manage_team(auth.uid(), client_id)));
GRANT SELECT ON public.voice_calls TO authenticated;

-- Is in-app calling ready for this account? (Dialer uses it to pick the softphone over the phone's own dialer.)
CREATE OR REPLACE FUNCTION public.voice_status_for_me(p_client_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE cfg boolean; num text; on_ boolean; rec boolean;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ready', false); END IF;
  IF p_client_id IS NOT NULL AND NOT (private.is_admin_or_operator(auth.uid()) OR private.user_has_client_access(auth.uid(), p_client_id)) THEN RETURN jsonb_build_object('ready', false); END IF;
  SELECT (api_key_secret IS NOT NULL AND twiml_app_sid IS NOT NULL) INTO cfg FROM nl_voice_config WHERE id = 1;
  SELECT phone INTO num FROM voice_numbers WHERE client_id IS NOT DISTINCT FROM p_client_id ORDER BY is_default DESC, created_at LIMIT 1;
  IF p_client_id IS NULL THEN on_ := true; rec := false;
  ELSE
    SELECT coalesce((dialer_settings->>'in_app_calling')::boolean, false), coalesce((dialer_settings->>'record_calls')::boolean, false) INTO on_, rec FROM firm_compliance_settings WHERE client_id = p_client_id;
  END IF;
  RETURN jsonb_build_object('ready', coalesce(cfg, false) AND num IS NOT NULL AND coalesce(on_, false), 'configured', coalesce(cfg, false), 'caller_id', num, 'enabled', coalesce(on_, false), 'record', coalesce(rec, false));
END $$;
GRANT EXECUTE ON FUNCTION public.voice_status_for_me(uuid) TO authenticated;

-- voice-call (service role) asks whether a person manages the firm's team (may call a teammate's lead).
CREATE OR REPLACE FUNCTION public.voice_can_manage(p_user uuid, p_client uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$ SELECT private.firm_can_manage_team(p_user, p_client) $$;
REVOKE ALL ON FUNCTION public.voice_can_manage(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.voice_can_manage(uuid, uuid) TO service_role;
