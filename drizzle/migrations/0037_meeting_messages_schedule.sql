-- Numbers that replied STOP: never texted again.
CREATE TABLE public.nl_sms_optouts (
  phone_normalized text PRIMARY KEY,
  opted_out_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL DEFAULT 'stop_reply',
  detail text
);
GRANT SELECT ON public.nl_sms_optouts TO authenticated;
GRANT ALL ON public.nl_sms_optouts TO service_role;
ALTER TABLE public.nl_sms_optouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read sms optouts" ON public.nl_sms_optouts FOR SELECT TO authenticated USING (private.is_admin_or_operator(auth.uid()));

-- One row per meeting message already handled (per step and channel): the sent marker that keeps sends idempotent.
CREATE TABLE public.nl_meeting_message_marks (
  key text NOT NULL,
  step text NOT NULL,
  channel text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (key, step, channel)
);
GRANT ALL ON public.nl_meeting_message_marks TO service_role;
ALTER TABLE public.nl_meeting_message_marks ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS message_send_log_lead_idx ON public.message_send_log ((metadata->>'lead_id'));
CREATE INDEX IF NOT EXISTS message_send_log_event_idx ON public.message_send_log ((metadata->>'event_id'));
CREATE INDEX IF NOT EXISTS email_send_log_lead_idx ON public.email_send_log ((metadata->>'lead_id'));
CREATE INDEX IF NOT EXISTS email_send_log_event_idx ON public.email_send_log ((metadata->>'event_id'));
CREATE INDEX IF NOT EXISTS message_send_log_sent_phone_idx ON public.message_send_log (public.nl_phone10(recipient)) WHERE status = 'sent';

-- May this number get a meeting text, and is it the first text we ever send it?
CREATE OR REPLACE FUNCTION public.nl_meeting_text_check(_phone text, _lead uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  p text := public.nl_phone10(_phone);
  v_block text;
BEGIN
  IF p IS NULL OR length(regexp_replace(coalesce(_phone,''), '\D', '', 'g')) NOT IN (10, 11) OR left(p, 1) IN ('0', '1') THEN
    RETURN jsonb_build_object('block', 'invalid phone number', 'first', false);
  END IF;
  IF EXISTS (SELECT 1 FROM nl_sms_optouts o WHERE o.phone_normalized = p) THEN
    v_block := 'opted out (replied STOP)';
  ELSIF EXISTS (SELECT 1 FROM nl_dnc_numbers d WHERE d.phone_normalized = p)
     OR EXISTS (SELECT 1 FROM nl_lead_pool_contacts c WHERE c.do_not_call AND (public.nl_phone10(c.mobile_phone) = p OR public.nl_phone10(c.phone) = p))
     OR (_lead IS NOT NULL AND EXISTS (SELECT 1 FROM nl_text_leads t WHERE t.lead_id = _lead AND t.dnc_at IS NOT NULL AND public.nl_phone10(t.phone) = p)) THEN
    v_block := 'do not call list';
  ELSIF EXISTS (SELECT 1 FROM nl_lead_pool_contacts c WHERE public.nl_phone10(c.landline_phone) = p AND public.nl_phone10(c.mobile_phone) IS DISTINCT FROM p)
     OR EXISTS (SELECT 1 FROM nl_text_leads t WHERE t.result = 'landline' AND t.phone IS NOT NULL AND public.nl_phone10(t.phone) = p)
     OR (_lead IS NOT NULL AND EXISTS (SELECT 1 FROM nl_bdr_leads l WHERE l.id = _lead AND lower(coalesce(l.phone_type, '')) = 'landline' AND public.nl_phone10(l.phone) = p)) THEN
    v_block := 'landline';
  END IF;
  RETURN jsonb_build_object('block', v_block,
    'first', NOT EXISTS (SELECT 1 FROM message_send_log m WHERE m.status = 'sent' AND public.nl_phone10(m.recipient) = p));
END $$;
REVOKE ALL ON FUNCTION public.nl_meeting_text_check(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nl_meeting_text_check(text, uuid) TO service_role;

-- "Meeting messages" list: what was sent for a lead or a meeting, from the send logs. Admins, or the salesman who owns it.
CREATE OR REPLACE FUNCTION public.nl_meeting_message_log(_lead uuid DEFAULT NULL, _event uuid DEFAULT NULL)
RETURNS TABLE (sent_at timestamptz, channel text, step text, recipient text, status text, detail text, preview text, event_id text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _lead IS NULL AND _event IS NULL THEN RETURN; END IF;
  IF NOT (private.is_admin_or_operator(auth.uid())
       OR (_lead IS NOT NULL AND EXISTS (SELECT 1 FROM nl_bdr_leads l WHERE l.id = _lead AND l.user_id = auth.uid()))
       OR (_event IS NOT NULL AND EXISTS (SELECT 1 FROM bdr_calendar_events e WHERE e.id = _event AND e.user_id = auth.uid()))) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  RETURN QUERY
    SELECT m.created_at, 'text'::text, m.metadata->>'step', m.recipient, m.status, m.error_message, m.message_body, m.metadata->>'event_id'
      FROM message_send_log m
     WHERE (_lead IS NOT NULL AND m.metadata->>'lead_id' = _lead::text) OR (_event IS NOT NULL AND m.metadata->>'event_id' = _event::text)
    UNION ALL
    SELECT e.created_at, 'email'::text, e.metadata->>'step', e.recipient_email, e.status, e.error_message, e.metadata->>'subject', e.metadata->>'event_id'
      FROM email_send_log e
     WHERE (_lead IS NOT NULL AND e.metadata->>'lead_id' = _lead::text) OR (_event IS NOT NULL AND e.metadata->>'event_id' = _event::text)
    ORDER BY 1 DESC
    LIMIT 300;
END $$;
REVOKE ALL ON FUNCTION public.nl_meeting_message_log(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nl_meeting_message_log(uuid, uuid) TO authenticated, service_role;

-- A logged meeting outcome wakes the same worker as hand-added meetings (no-show / lost / thank-you messages).
ALTER TABLE public.nl_meeting_sync_queue DROP CONSTRAINT nl_meeting_sync_queue_action_check;
ALTER TABLE public.nl_meeting_sync_queue ADD CONSTRAINT nl_meeting_sync_queue_action_check
  CHECK (action = ANY (ARRAY['create'::text, 'update'::text, 'cancel'::text, 'outcome'::text]));

CREATE OR REPLACE FUNCTION public.nl_meeting_outcome_enqueue()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_qid uuid;
BEGIN
  IF NEW.event_id IS NULL OR NEW.lead_id IS NULL THEN RETURN NULL; END IF;
  INSERT INTO public.nl_meeting_sync_queue (event_id, action, snapshot)
  VALUES (NEW.event_id, 'outcome', jsonb_build_object(
    'outcome_id', NEW.id, 'event_id', NEW.event_id, 'lead_id', NEW.lead_id, 'attendance', NEW.attendance,
    'result', NEW.result, 'next_event_id', NEW.next_event_id, 'meeting_kind', NEW.meeting_kind))
  RETURNING id INTO v_qid;
  BEGIN
    PERFORM net.http_post(
      url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/meeting-sync',
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_G1hOe_l80A1OmkL8c0vORA_0smoa2Z5'),
      body := jsonb_build_object('queue_id', v_qid));
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'nl_meeting_outcome_enqueue failed (outcome preserved): %', SQLERRM;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.nl_meeting_outcome_enqueue() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER bdr_outcomes_meeting_messages AFTER INSERT ON public.bdr_meeting_outcomes
  FOR EACH ROW EXECUTE FUNCTION public.nl_meeting_outcome_enqueue();