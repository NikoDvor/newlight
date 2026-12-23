-- Dec 23 2026 (Niko) · Phase 1 of the financial-firm finish plan: security and records. Idempotent.
-- 1. firm_change_log: who changed what, when, before and after, on every firm table. Deleted rows stay readable here.
-- 2. Retention: regulated records (approvals, form answers, calls, meetings, documents) can't be deleted for 6 years
--    (covers SEC 204-2's 5 years, FINRA/17a-4's 6, CMS 6-year recordings). Demo firms and the service role are exempt.
-- 3. Firm id + full body on every email and text the app sends (Exam Export reads them per firm).
-- 4. firm_login_log + firm_log_login(): sign-ins with their assurance level, shown in Team & Access and Exam Export.
-- 5. Two-step sign-in enforced in the database: firm users of real firms need an aal2 session to read or write firm data.
-- 6. firm_reset_mfa(): NewLight admins, or the firm's managers for their own people, clear a lost authenticator.

-- ── 1. Change log ──
CREATE TABLE IF NOT EXISTS public.firm_change_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  client_id uuid NOT NULL,
  table_name text NOT NULL,
  row_id text,
  action text NOT NULL CHECK (action IN ('insert','update','delete','mfa_reset')),
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now(),
  before jsonb,
  after jsonb
);
CREATE INDEX IF NOT EXISTS firm_change_log_client_at ON public.firm_change_log (client_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS firm_change_log_row ON public.firm_change_log (table_name, row_id);
ALTER TABLE public.firm_change_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "firm managers read" ON public.firm_change_log;
CREATE POLICY "firm managers read" ON public.firm_change_log FOR SELECT TO authenticated
  USING ((SELECT private.firm_all_access()) OR (client_id = ANY ((SELECT private.firm_access_ids())::uuid[]) AND private.firm_manager((SELECT auth.uid()), client_id)));
GRANT SELECT ON public.firm_change_log TO authenticated;

-- The log itself can never be edited or deleted, by anyone but the service role.
CREATE OR REPLACE FUNCTION private.firm_change_log_locked() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF coalesce(auth.role(), '') = 'service_role' THEN RETURN coalesce(NEW, OLD); END IF;
  RAISE EXCEPTION 'The change log is permanent';
END $$;
DROP TRIGGER IF EXISTS firm_change_log_locked ON public.firm_change_log;
CREATE TRIGGER firm_change_log_locked BEFORE UPDATE OR DELETE ON public.firm_change_log
  FOR EACH ROW EXECUTE FUNCTION private.firm_change_log_locked();

CREATE OR REPLACE FUNCTION private.firm_log_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  n jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  cid uuid := coalesce((n->>'client_id')::uuid, (o->>'client_id')::uuid);
BEGIN
  IF cid IS NULL THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND o = n THEN RETURN NULL; END IF;
  -- Bulk-loaded tables: only edits and deletes are logged, not every imported row.
  IF TG_OP = 'INSERT' AND TG_TABLE_NAME = ANY (TG_ARGV) THEN RETURN NULL; END IF;
  INSERT INTO public.firm_change_log (client_id, table_name, row_id, action, changed_by, before, after)
  VALUES (cid, TG_TABLE_NAME, coalesce(n->>'id', o->>'id'), lower(TG_OP), auth.uid(), o, n);
  RETURN NULL;
END $$;

-- ── 2. Retention ──
CREATE OR REPLACE FUNCTION private.firm_retention_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  made timestamptz := coalesce((to_jsonb(OLD)->>'created_at')::timestamptz, (to_jsonb(OLD)->>'submitted_at')::timestamptz,
                               (to_jsonb(OLD)->>'logged_at')::timestamptz, (to_jsonb(OLD)->>'starts_at')::timestamptz, now());
  keep_until timestamptz := made + interval '6 years';
BEGIN
  IF coalesce(auth.role(), '') = 'service_role' THEN RETURN OLD; END IF;
  IF EXISTS (SELECT 1 FROM clients k WHERE k.id = OLD.client_id AND coalesce(k.is_demo, false)) THEN RETURN OLD; END IF;
  IF to_jsonb(OLD) ? 'retain_until' AND (to_jsonb(OLD)->>'retain_until') IS NOT NULL THEN
    keep_until := greatest(keep_until, (to_jsonb(OLD)->>'retain_until')::timestamptz);
  END IF;
  IF coalesce((to_jsonb(OLD)->>'legal_hold')::boolean, false) OR keep_until > now() THEN
    RAISE EXCEPTION 'This record must be kept until % (books-and-records rules). It can be archived, not deleted.', to_char(keep_until, 'Mon DD YYYY');
  END IF;
  RETURN OLD;
END $$;

-- Attach the log to every firm table, and the retention guard to the regulated ones.
DO $$
DECLARE t text;
  bulk text[] := ARRAY['firm_nl_bdr_leads','firm_lead_pool','firm_nl_bdr_dial_log','firm_signal_pulls','firm_signal_closures','firm_crm_imports'];
  kept text[] := ARRAY['firm_marketing_approvals','firm_form_submissions','firm_bdr_call_outcomes','firm_bdr_meeting_outcomes','firm_calls','firm_meetings','firm_vault_items'];
BEGIN
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables x ON x.table_schema = c.table_schema AND x.table_name = c.table_name AND x.table_type = 'BASE TABLE'
    WHERE c.table_schema = 'public' AND c.column_name = 'client_id'
      AND (c.table_name LIKE 'firm\_%' OR c.table_name = 'lead_notes') AND c.table_name NOT IN ('firm_change_log','firm_login_log')
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS zz_firm_change_log ON public.%I', t);
    EXECUTE format('CREATE TRIGGER zz_firm_change_log AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.firm_log_change(%s)',
      t, (SELECT string_agg(quote_literal(b), ',') FROM unnest(bulk) b));
    IF t = ANY (kept) THEN
      EXECUTE format('DROP TRIGGER IF EXISTS firm_retention_guard ON public.%I', t);
      EXECUTE format('CREATE TRIGGER firm_retention_guard BEFORE DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.firm_retention_guard()', t);
    END IF;
  END LOOP;
END $$;

-- ── 3. Firm id and body on sent messages ──
ALTER TABLE public.email_send_log ADD COLUMN IF NOT EXISTS client_id uuid;
ALTER TABLE public.email_send_log ADD COLUMN IF NOT EXISTS subject text;
ALTER TABLE public.email_send_log ADD COLUMN IF NOT EXISTS body text;
ALTER TABLE public.message_send_log ADD COLUMN IF NOT EXISTS client_id uuid;
CREATE INDEX IF NOT EXISTS email_send_log_client ON public.email_send_log (client_id, created_at) WHERE client_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS message_send_log_client ON public.message_send_log (client_id, created_at) WHERE client_id IS NOT NULL;
UPDATE public.email_send_log SET client_id = (metadata->>'client_id')::uuid
  WHERE client_id IS NULL AND metadata->>'client_id' ~ '^[0-9a-f-]{36}$';
UPDATE public.message_send_log SET client_id = (metadata->>'client_id')::uuid
  WHERE client_id IS NULL AND metadata->>'client_id' ~ '^[0-9a-f-]{36}$';

-- Firm managers read their own firm's sent messages (Exam Export); everything else stays as it was.
CREATE OR REPLACE FUNCTION public.firm_sent_messages(p_client_id uuid, p_from timestamptz, p_to timestamptz)
RETURNS TABLE(sent_at timestamptz, channel text, template text, recipient text, status text, subject text, body text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (private.firm_all_access() OR private.firm_manager(auth.uid(), p_client_id)) THEN RAISE EXCEPTION 'Managers only'; END IF;
  RETURN QUERY
    SELECT e.created_at, 'email'::text, e.template_name, e.recipient_email, e.status, coalesce(e.subject, e.metadata->>'subject'), e.body
      FROM email_send_log e WHERE e.client_id = p_client_id AND e.created_at BETWEEN p_from AND p_to
    UNION ALL
    SELECT m.created_at, m.channel, m.template_name, m.recipient, m.status, NULL, m.message_body
      FROM message_send_log m WHERE m.client_id = p_client_id AND m.created_at BETWEEN p_from AND p_to
    ORDER BY 1;
END $$;
REVOKE ALL ON FUNCTION public.firm_sent_messages(uuid, timestamptz, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_sent_messages(uuid, timestamptz, timestamptz) TO authenticated;

-- ── 4. Login history ──
CREATE TABLE IF NOT EXISTS public.firm_login_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  client_id uuid NOT NULL,
  user_id uuid NOT NULL,
  signed_in_at timestamptz NOT NULL DEFAULT now(),
  aal text,
  user_agent text
);
CREATE INDEX IF NOT EXISTS firm_login_log_client_at ON public.firm_login_log (client_id, signed_in_at DESC);
ALTER TABLE public.firm_login_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "firm managers read" ON public.firm_login_log;
CREATE POLICY "firm managers read" ON public.firm_login_log FOR SELECT TO authenticated
  USING ((SELECT private.firm_all_access()) OR user_id = (SELECT auth.uid())
    OR (client_id = ANY ((SELECT private.firm_access_ids())::uuid[]) AND private.firm_manager((SELECT auth.uid()), client_id)));
GRANT SELECT ON public.firm_login_log TO authenticated;

-- One row per sign-in session (the app calls it once after the two-step check); repeats within 10 minutes are skipped.
CREATE OR REPLACE FUNCTION public.firm_log_login(p_client_id uuid, p_user_agent text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT (p_client_id = ANY (private.firm_access_ids()) OR private.firm_all_access()) THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM firm_login_log WHERE user_id = auth.uid() AND client_id = p_client_id AND signed_in_at > now() - interval '10 minutes') THEN RETURN; END IF;
  INSERT INTO firm_login_log (client_id, user_id, aal, user_agent)
  VALUES (p_client_id, auth.uid(), coalesce(auth.jwt()->>'aal', 'aal1'), left(p_user_agent, 300));
END $$;
REVOKE ALL ON FUNCTION public.firm_log_login(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_log_login(uuid, text) TO authenticated;

-- ── 5. Two-step sign-in in the database ──
-- True for NewLight staff, for people who aren't firm users, for firm users who belong only to demo firms,
-- and for firm users whose session passed the authenticator step (aal2).
CREATE OR REPLACE FUNCTION private.firm_mfa_ok() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
    OR coalesce(auth.role(), '') = 'service_role'
    OR private.is_admin_or_operator(auth.uid())
    OR NOT EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = auth.uid() AND r.role::text IN ('client_owner','client_team'))
    OR NOT EXISTS (
      SELECT 1 FROM user_roles r JOIN clients k ON k.id = r.client_id
      WHERE r.user_id = auth.uid() AND r.role::text IN ('client_owner','client_team') AND NOT coalesce(k.is_demo, false))
$$;
DO $$
DECLARE t text;
BEGIN
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables x ON x.table_schema = c.table_schema AND x.table_name = c.table_name AND x.table_type = 'BASE TABLE'
    WHERE c.table_schema = 'public' AND c.column_name = 'client_id' AND (c.table_name LIKE 'firm\_%' OR c.table_name = 'lead_notes')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "two-step sign-in" ON public.%I', t);
    EXECUTE format('CREATE POLICY "two-step sign-in" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.firm_mfa_ok())) WITH CHECK ((SELECT private.firm_mfa_ok()))', t);
  END LOOP;
END $$;

-- ── 6. Reset a lost authenticator ──
CREATE OR REPLACE FUNCTION public.firm_reset_mfa(p_client_id uuid, p_user_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE n integer;
BEGIN
  IF NOT (private.is_admin_or_operator(auth.uid()) OR private.firm_manager(auth.uid(), p_client_id)) THEN RAISE EXCEPTION 'Managers only'; END IF;
  IF NOT EXISTS (SELECT 1 FROM firm_team_members m WHERE m.client_id = p_client_id AND m.user_id = p_user_id) THEN
    RAISE EXCEPTION 'That person is not on this firm''s team';
  END IF;
  IF p_user_id = auth.uid() AND NOT private.is_admin_or_operator(auth.uid()) THEN RAISE EXCEPTION 'Ask another manager or NewLight to reset your own'; END IF;
  DELETE FROM auth.mfa_factors WHERE user_id = p_user_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO firm_change_log (client_id, table_name, row_id, action, changed_by, after)
  VALUES (p_client_id, 'auth.mfa_factors', p_user_id::text, 'mfa_reset', auth.uid(), jsonb_build_object('factors_removed', n));
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.firm_reset_mfa(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_reset_mfa(uuid, uuid) TO authenticated;
