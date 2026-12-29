-- Dec 23 2026 (Niko) · Two-step sign-in by email or text code, chosen per firm. Replaces the authenticator-app rule.
-- firm_compliance_settings.two_step_scope: 'none' (default) | 'owner' (sub-account owner only) | 'all' (every employee)
-- firm_compliance_settings.two_step_method: 'email' (default) | 'sms'
-- firm-two-step sends and checks codes (firm_two_step_codes, hashed) and marks the login session verified
-- (firm_two_step_sessions, keyed on the token's session_id, 12 hours). private.firm_mfa_ok now reads that.
-- NewLight staff are never asked. Idempotent.

ALTER TABLE public.firm_compliance_settings ADD COLUMN IF NOT EXISTS two_step_scope text NOT NULL DEFAULT 'none';
ALTER TABLE public.firm_compliance_settings ADD COLUMN IF NOT EXISTS two_step_method text NOT NULL DEFAULT 'email';
DO $$ BEGIN
  ALTER TABLE public.firm_compliance_settings ADD CONSTRAINT firm_two_step_scope_check CHECK (two_step_scope IN ('none','owner','all'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.firm_compliance_settings ADD CONSTRAINT firm_two_step_method_check CHECK (two_step_method IN ('email','sms'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Service role only (no grants, no policies).
CREATE TABLE IF NOT EXISTS public.firm_two_step_codes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  client_id uuid NOT NULL,
  session_id text NOT NULL,
  method text NOT NULL,
  sent_to text,
  code_hash text NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS firm_two_step_codes_user ON public.firm_two_step_codes (user_id, created_at DESC);
ALTER TABLE public.firm_two_step_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.firm_two_step_codes FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.firm_two_step_sessions (
  session_id text PRIMARY KEY,
  user_id uuid NOT NULL,
  verified_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
ALTER TABLE public.firm_two_step_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.firm_two_step_sessions FROM anon, authenticated;

-- Does the firm's setting apply to this person? (owner = client_owner role or the "Owner" position)
CREATE OR REPLACE FUNCTION private.firm_two_step_applies(p_user uuid, p_client uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM firm_compliance_settings s
    LEFT JOIN user_roles r ON r.user_id = p_user AND r.client_id = p_client
    LEFT JOIN firm_team_members m ON m.user_id = p_user AND m.client_id = p_client AND m.status <> 'removed'
    WHERE s.client_id = p_client AND (r.user_id IS NOT NULL OR m.user_id IS NOT NULL)
      AND (s.two_step_scope = 'all' OR (s.two_step_scope = 'owner' AND (r.role::text = 'client_owner' OR m.position ~* '^\s*owner\s*$'))))
$$;

CREATE OR REPLACE FUNCTION private.firm_two_step_verified() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM firm_two_step_sessions v
    WHERE v.session_id = coalesce(auth.jwt()->>'session_id', '-') AND v.user_id = auth.uid() AND v.expires_at > now())
$$;

-- The "two-step sign-in" policies on every firm table call this (unchanged policies, new rule).
CREATE OR REPLACE FUNCTION private.firm_mfa_ok() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(auth.role(), '') = 'service_role'
    OR private.is_admin_or_operator(auth.uid())
    OR NOT EXISTS (
      SELECT 1 FROM user_roles r WHERE r.user_id = auth.uid() AND r.client_id IS NOT NULL AND r.role::text IN ('client_owner','client_team')
        AND private.firm_two_step_applies(auth.uid(), r.client_id))
    OR private.firm_two_step_verified()
$$;

CREATE OR REPLACE FUNCTION public.firm_two_step_status(p_client_id uuid)
RETURNS TABLE(required boolean, method text, verified boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.firm_two_step_applies(auth.uid(), p_client_id) AND NOT private.is_admin_or_operator(auth.uid()),
         (SELECT two_step_method FROM firm_compliance_settings WHERE client_id = p_client_id),
         private.firm_two_step_verified()
$$;
REVOKE ALL ON FUNCTION public.firm_two_step_status(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_two_step_status(uuid) TO authenticated;
