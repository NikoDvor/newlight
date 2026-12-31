-- Fee agreement e-signing + wire tracking for a firm's own clients (Dec 31 2026, Niko: "Form 3 pay and sign" for Mike).
-- The firm sends its agreement for signature from the lead (Step & records) or its Documents; the hiring firm opens
-- /sign/<token>, reads the document, types its name, signs and agrees. Signing ticks the lead's "agreement signed"
-- record and files the agreement in the firm's vault; "Wire received" ticks "payment received". The app never sends
-- the link itself: the firm emails/texts it from its own apps. Only the token's sha256 is stored.
CREATE TABLE IF NOT EXISTS public.firm_sign_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  lead_id uuid,
  title text NOT NULL,
  doc_path text,
  doc_name text,
  doc_url text,
  wire_url text,
  amount_due numeric,
  due_on date,
  signer_name text,
  signer_email text,
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'viewed', 'signed', 'paid', 'void')),
  viewed_at timestamptz,
  signed_at timestamptz,
  signed_name text,
  signature text,
  signer_agent text,
  paid_at timestamptz,
  paid_amount numeric,
  paid_note text,
  receipt_path text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS firm_sign_requests_client_lead ON public.firm_sign_requests (client_id, lead_id);
ALTER TABLE public.firm_sign_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "firm access" ON public.firm_sign_requests;
CREATE POLICY "firm access" ON public.firm_sign_requests FOR ALL TO authenticated
  USING ((SELECT private.firm_all_access()) OR client_id = ANY ((SELECT private.firm_access_ids())::uuid[]))
  WITH CHECK ((SELECT private.firm_all_access()) OR client_id = ANY ((SELECT private.firm_access_ids())::uuid[]));
DROP POLICY IF EXISTS "two-step sign-in" ON public.firm_sign_requests;
CREATE POLICY "two-step sign-in" ON public.firm_sign_requests AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT private.firm_mfa_ok())) WITH CHECK ((SELECT private.firm_mfa_ok()));
-- a signed agreement is a record: the browser can't change the signature or the signed fields
DROP POLICY IF EXISTS "no browser deletes" ON public.firm_sign_requests;
CREATE POLICY "no browser deletes" ON public.firm_sign_requests AS RESTRICTIVE FOR DELETE TO authenticated USING (false);
GRANT SELECT, INSERT, UPDATE ON public.firm_sign_requests TO authenticated;

CREATE OR REPLACE FUNCTION private.firm_sign_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF coalesce(auth.role(), '') IN ('authenticated', 'anon') AND current_setting('nl.sign_rpc', true) IS DISTINCT FROM 'on' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.status := 'sent'; NEW.signed_at := NULL; NEW.signed_name := NULL; NEW.signature := NULL; NEW.viewed_at := NULL;
      NEW.paid_at := NULL; NEW.paid_amount := NULL;
    ELSE
      IF NEW.signature IS DISTINCT FROM OLD.signature OR NEW.signed_at IS DISTINCT FROM OLD.signed_at OR NEW.signed_name IS DISTINCT FROM OLD.signed_name
         OR NEW.client_id IS DISTINCT FROM OLD.client_id OR (NEW.token_hash IS DISTINCT FROM OLD.token_hash AND OLD.signed_at IS NOT NULL) THEN
        RAISE EXCEPTION 'A signature can''t be changed';
      END IF;
      IF OLD.signed_at IS NOT NULL AND (NEW.doc_path IS DISTINCT FROM OLD.doc_path OR NEW.title IS DISTINCT FROM OLD.title OR NEW.amount_due IS DISTINCT FROM OLD.amount_due) THEN
        RAISE EXCEPTION 'This agreement is signed; send a new one instead';
      END IF;
      IF NEW.status NOT IN ('void') AND NEW.status IS DISTINCT FROM OLD.status THEN
        RAISE EXCEPTION 'Use Wire received, or void the request';
      END IF;
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS firm_sign_guard ON public.firm_sign_requests;
CREATE TRIGGER firm_sign_guard BEFORE INSERT OR UPDATE ON public.firm_sign_requests FOR EACH ROW EXECUTE FUNCTION private.firm_sign_guard();
DROP TRIGGER IF EXISTS zz_firm_change_log ON public.firm_sign_requests;
CREATE TRIGGER zz_firm_change_log AFTER INSERT OR UPDATE OR DELETE ON public.firm_sign_requests FOR EACH ROW EXECUTE FUNCTION private.firm_log_change();
DROP TRIGGER IF EXISTS firm_retention_guard ON public.firm_sign_requests;
CREATE TRIGGER firm_retention_guard BEFORE DELETE ON public.firm_sign_requests FOR EACH ROW EXECUTE FUNCTION private.firm_retention_guard();

-- Public: what the signer sees (and the first open is noted).
CREATE OR REPLACE FUNCTION public.get_firm_sign(p_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r firm_sign_requests; b record; firm text;
BEGIN
  SELECT * INTO r FROM firm_sign_requests WHERE token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  IF NOT FOUND OR r.status = 'void' THEN RETURN jsonb_build_object('error', 'This link isn''t active. Ask the sender for a new one.'); END IF;
  IF r.viewed_at IS NULL THEN
    PERFORM set_config('nl.sign_rpc', 'on', true);
    UPDATE firm_sign_requests SET viewed_at = now(), status = CASE WHEN status = 'sent' THEN 'viewed' ELSE status END WHERE id = r.id;
  END IF;
  SELECT business_name INTO firm FROM clients WHERE id = r.client_id;
  SELECT coalesce(calendar_logo_url, logo_url) AS logo_url, coalesce(calendar_primary_color, primary_color) AS color INTO b FROM client_branding WHERE client_id = r.client_id;
  RETURN jsonb_build_object('firm', firm, 'logo', b.logo_url, 'color', b.color, 'title', r.title, 'doc_name', r.doc_name, 'doc_url', r.doc_url,
    'wire_url', r.wire_url, 'amount_due', r.amount_due, 'due_on', r.due_on, 'signer_name', r.signer_name,
    'status', CASE WHEN r.status IN ('signed', 'paid') THEN 'signed' ELSE 'open' END, 'signed_at', r.signed_at, 'signed_name', r.signed_name);
END $$;

-- Public: sign it.
CREATE OR REPLACE FUNCTION public.firm_sign_submit(p_token text, p_name text, p_signature text, p_agree boolean, p_agent text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r firm_sign_requests; rec jsonb; nm text := btrim(coalesce(p_name, ''));
BEGIN
  SELECT * INTO r FROM firm_sign_requests WHERE token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') FOR UPDATE;
  IF NOT FOUND OR r.status = 'void' THEN RAISE EXCEPTION 'This link isn''t active'; END IF;
  IF r.signed_at IS NOT NULL THEN RETURN jsonb_build_object('ok', true, 'already', true, 'signed_at', r.signed_at); END IF;
  IF NOT coalesce(p_agree, false) THEN RAISE EXCEPTION 'Tick the box to agree'; END IF;
  IF length(nm) < 2 OR length(nm) > 120 THEN RAISE EXCEPTION 'Type your full name'; END IF;
  IF p_signature IS NULL OR p_signature NOT LIKE 'data:image/png;base64,%' OR length(p_signature) > 400000 OR length(p_signature) < 200 THEN
    RAISE EXCEPTION 'Sign in the box';
  END IF;
  PERFORM set_config('nl.sign_rpc', 'on', true);
  UPDATE firm_sign_requests SET signed_at = now(), signed_name = nm, signature = p_signature, signer_agent = left(p_agent, 300), status = 'signed',
    viewed_at = coalesce(viewed_at, now()) WHERE id = r.id;
  IF r.lead_id IS NOT NULL THEN
    SELECT coalesce(close_record, '{}'::jsonb) INTO rec FROM firm_nl_bdr_leads WHERE id = r.lead_id AND client_id = r.client_id;
    IF rec IS NOT NULL THEN
      UPDATE firm_nl_bdr_leads SET close_record = rec || jsonb_build_object('agreement_signed', jsonb_build_object('at', now(), 'by', r.created_by, 'note', 'E-signed by ' || nm || ' · ' || r.title)), updated_at = now()
       WHERE id = r.lead_id;
    END IF;
  END IF;
  IF r.doc_path IS NOT NULL THEN
    INSERT INTO firm_vault_items (client_id, title, category, storage_path, uploaded_by)
    VALUES (r.client_id, 'Signed · ' || r.title || ' · ' || nm || ' · ' || to_char(now() AT TIME ZONE 'America/Los_Angeles', 'Mon DD YYYY'), 'agreement', r.doc_path, r.created_by);
  END IF;
  IF r.created_by IS NOT NULL THEN
    INSERT INTO notifications (client_id, recipient_user_id, type, title, message, linked_type, linked_id)
    VALUES (r.client_id, r.created_by, 'firm_sign_signed', 'Agreement signed', nm || ' signed "' || r.title || '".' || CASE WHEN r.amount_due IS NOT NULL THEN ' Watch for the wire.' ELSE '' END, 'firm_sign', r.id::text);
  END IF;
  RETURN jsonb_build_object('ok', true, 'signed_at', now());
END $$;

-- The firm: wire received (ticks "payment received" and files the receipt, if any).
CREATE OR REPLACE FUNCTION public.firm_sign_mark_paid(p_id uuid, p_amount numeric, p_paid_on date, p_note text DEFAULT NULL, p_receipt_path text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r firm_sign_requests; rec jsonb; at timestamptz := coalesce(p_paid_on, current_date)::timestamptz + interval '12 hours';
BEGIN
  SELECT * INTO r FROM firm_sign_requests WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not found'; END IF;
  IF NOT (private.firm_all_access() OR r.client_id = ANY (private.firm_access_ids()::uuid[])) THEN RAISE EXCEPTION 'No access'; END IF;
  IF r.signed_at IS NULL THEN RAISE EXCEPTION 'It isn''t signed yet'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Enter the amount received'; END IF;
  IF r.amount_due IS NOT NULL AND p_amount <> r.amount_due AND btrim(coalesce(p_note, '')) = '' THEN RAISE EXCEPTION 'The amount is different from what was due: add a note'; END IF;
  PERFORM set_config('nl.sign_rpc', 'on', true);
  UPDATE firm_sign_requests SET status = 'paid', paid_at = at, paid_amount = p_amount, paid_note = nullif(btrim(coalesce(p_note, '')), ''), receipt_path = p_receipt_path WHERE id = r.id;
  IF r.lead_id IS NOT NULL THEN
    SELECT coalesce(close_record, '{}'::jsonb) INTO rec FROM firm_nl_bdr_leads WHERE id = r.lead_id AND client_id = r.client_id;
    IF rec IS NOT NULL THEN
      UPDATE firm_nl_bdr_leads SET close_record = rec || jsonb_build_object('payment_received', jsonb_build_object('at', at, 'by', auth.uid(), 'note', 'Wire received: $' || to_char(p_amount, 'FM999,999,990.00') || coalesce(' · ' || nullif(btrim(p_note), ''), ''))), updated_at = now()
       WHERE id = r.lead_id;
    END IF;
  END IF;
  IF p_receipt_path IS NOT NULL THEN
    INSERT INTO firm_vault_items (client_id, title, category, storage_path, uploaded_by)
    VALUES (r.client_id, 'Wire received · ' || r.title || ' · $' || to_char(p_amount, 'FM999,999,990.00'), 'statement', p_receipt_path, auth.uid());
  END IF;
  RETURN jsonb_build_object('ok', true);
END $$;

GRANT EXECUTE ON FUNCTION public.get_firm_sign(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.firm_sign_submit(text, text, text, boolean, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.firm_sign_mark_paid(uuid, numeric, date, text, text) TO authenticated;

-- Phone push opens Documents for an e-signed agreement (keep in step with firmNoteLink).
DO $$ DECLARE d text; BEGIN
  SELECT pg_get_functiondef('public.push_targets(uuid)'::regprocedure) INTO d;
  IF position('firm_sign' in d) = 0 THEN
    d := replace(d, $q$WHEN n.linked_type = 'firm_calendar_event' THEN '/firm/my/calendar'$q$, $q$WHEN n.linked_type = 'firm_calendar_event' THEN '/firm/my/calendar'
      WHEN n.linked_type = 'firm_sign' THEN '/firm/clients/documents'$q$);
    EXECUTE d;
  END IF;
END $$;
