-- One opt-out list per firm across calls, texts and email (Dec 28 2026, Niko · Day 2 of the finish plan). Idempotent.
-- firm_dnc becomes the firm's "do not contact" list: a row can hold a phone, an email or both, and the channel it came
-- from. Asking to stop on any channel stops every channel: when a number or address goes on the list, the same
-- person's other numbers and addresses inside that firm (Dialer leads, lead pool, client book) go on it too.
-- A STOP reply to a firm's text and an email unsubscribe both land here (twilio-sms-inbound, firm-unsubscribe).

ALTER TABLE public.firm_dnc ALTER COLUMN phone_normalized DROP NOT NULL;
ALTER TABLE public.firm_dnc ADD COLUMN IF NOT EXISTS email_normalized text;
ALTER TABLE public.firm_dnc ADD COLUMN IF NOT EXISTS channel text;
DO $$ BEGIN
  ALTER TABLE public.firm_dnc ADD CONSTRAINT firm_dnc_has_contact CHECK (phone_normalized IS NOT NULL OR email_normalized IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS firm_dnc_client_email_uq ON public.firm_dnc (client_id, email_normalized) WHERE email_normalized IS NOT NULL;

CREATE OR REPLACE FUNCTION private.nl_phone10(p text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT nullif(right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10), '')
$$;

-- Same person, other contact points, inside one firm.
CREATE OR REPLACE FUNCTION private.firm_dnc_spread() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE ph text := NEW.phone_normalized; em text := lower(nullif(trim(NEW.email_normalized), ''));
  why text := 'Same person: ' || coalesce(NEW.reason, 'opted out');
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
  WITH people AS (
    SELECT private.nl_phone10(l.phone) p1, private.nl_phone10(l.owner_direct_phone) p2, private.nl_phone10(l.front_desk_phone) p3, lower(l.email) e
      FROM firm_nl_bdr_leads l WHERE l.client_id = NEW.client_id
       AND ((ph IS NOT NULL AND ph IN (private.nl_phone10(l.phone), private.nl_phone10(l.owner_direct_phone))) OR (em IS NOT NULL AND lower(l.email) = em))
    UNION ALL
    SELECT private.nl_phone10(p.phone), NULL, NULL, lower(p.email) FROM firm_lead_pool p WHERE p.client_id = NEW.client_id
       AND ((ph IS NOT NULL AND private.nl_phone10(p.phone) = ph) OR (em IS NOT NULL AND lower(p.email) = em))
    UNION ALL
    SELECT private.nl_phone10(h.primary_phone), NULL, NULL, lower(h.primary_email) FROM firm_households h WHERE h.client_id = NEW.client_id
       AND ((ph IS NOT NULL AND private.nl_phone10(h.primary_phone) = ph) OR (em IS NOT NULL AND lower(h.primary_email) = em))
  ), phones AS (
    SELECT DISTINCT x FROM people, LATERAL (VALUES (p1), (p2)) v(x) WHERE length(x) = 10 AND x IS DISTINCT FROM ph
  ), emails AS (
    SELECT DISTINCT e FROM people WHERE e LIKE '%@%' AND e IS DISTINCT FROM em
  ), add_p AS (
    INSERT INTO firm_dnc (client_id, phone_normalized, reason, channel, added_by)
    SELECT NEW.client_id, x, why, NEW.channel, NEW.added_by FROM phones
    ON CONFLICT (client_id, phone_normalized) DO NOTHING RETURNING 1
  )
  INSERT INTO firm_dnc (client_id, email_normalized, reason, channel, added_by)
  SELECT NEW.client_id, e, why, NEW.channel, NEW.added_by FROM emails
   WHERE NOT EXISTS (SELECT 1 FROM firm_dnc d WHERE d.client_id = NEW.client_id AND d.email_normalized = emails.e);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS firm_dnc_spread ON public.firm_dnc;
CREATE TRIGGER firm_dnc_spread AFTER INSERT ON public.firm_dnc FOR EACH ROW EXECUTE FUNCTION private.firm_dnc_spread();

-- Why a firm may not contact this person (null = fine). Used by every firm send (deliverEmail / deliverSms).
CREATE OR REPLACE FUNCTION public.firm_contact_block(p_client_id uuid, p_phone text, p_email text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(d.reason, 'On the firm''s do-not-contact list') FROM firm_dnc d
   WHERE d.client_id = p_client_id
     AND ((private.nl_phone10(p_phone) IS NOT NULL AND d.phone_normalized = private.nl_phone10(p_phone))
       OR (nullif(trim(p_email), '') IS NOT NULL AND d.email_normalized = lower(trim(p_email))))
   ORDER BY d.created_at LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.firm_contact_block(uuid, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.firm_contact_block(uuid, text, text) TO service_role;

-- A STOP reply: every firm that texted this number in the last 90 days puts it on its list.
CREATE OR REPLACE FUNCTION public.firm_optout_from_stop(p_phone text) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n int := 0; c uuid; ph text := private.nl_phone10(p_phone);
BEGIN
  IF ph IS NULL OR length(ph) <> 10 THEN RETURN 0; END IF;
  FOR c IN SELECT DISTINCT m.client_id FROM message_send_log m
            WHERE m.client_id IS NOT NULL AND m.channel = 'sms' AND m.created_at > now() - interval '90 days'
              AND private.nl_phone10(m.recipient) = ph LOOP
    INSERT INTO firm_dnc (client_id, phone_normalized, reason, channel) VALUES (c, ph, 'Replied STOP to a text', 'text')
    ON CONFLICT (client_id, phone_normalized) DO NOTHING;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.firm_optout_from_stop(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.firm_optout_from_stop(text) TO service_role;

-- An email unsubscribe (firm-unsubscribe, after its signed link is checked).
CREATE OR REPLACE FUNCTION public.firm_optout_email(p_client_id uuid, p_email text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE em text := lower(trim(coalesce(p_email, '')));
BEGIN
  IF em NOT LIKE '%@%' OR NOT EXISTS (SELECT 1 FROM clients WHERE id = p_client_id) THEN RETURN false; END IF;
  IF NOT EXISTS (SELECT 1 FROM firm_dnc WHERE client_id = p_client_id AND email_normalized = em) THEN
    INSERT INTO firm_dnc (client_id, email_normalized, reason, channel) VALUES (p_client_id, em, 'Unsubscribed from email', 'email');
  END IF;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.firm_optout_email(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.firm_optout_email(uuid, text) TO service_role;
