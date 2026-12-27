-- Client overview, live alerts and ad spend (Dec 26 2026, Niko). Idempotent; nothing is removed.
-- 1. Every edit to a client's website, content, ads, ad accounts, reports, branding, campaigns, revenue matches and help
--    requests goes into the same permanent firm_change_log (zz_firm_change_log), so Client Overview shows the full history.
-- 2. ad_performance_records gets source ('manual' typed by NewLight, 'google' / 'meta' from a connected ad account) and
--    platform; when a connected account's numbers exist for a campaign-day they replace the typed ones (src/lib/adSpend.ts).
-- 3. Live alerts to NewLight's bell (notifications, client_id null, linked to the firm), each sent once (nl_alert_marks):
--    firm wins, help requests, CRM sync errors, people paused/removed, marketing blocked by the compliance check,
--    strong AdvizorPro signal leads, candidates who moved, a recruiter's daily AdvizorPro pull missing.
-- 4. NewLight's own lead pool: nl_pool_signals (advisor joined/left, new office, filing updated) from AdvizorPro, added by
--    nl_pool_signal_add (staff / service only); the firm's owner rep gets an alert, it shows as "why now" on the firm.

-- 1. History for client-facing work
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['svc_records','website_sites','website_pages','ad_campaigns','ad_account_connections','client_reports',
                           'client_branding','growth_campaigns','attribution_revenue_links','support_requests','ad_performance_records'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS zz_firm_change_log ON public.%I', t);
      -- ad_performance_records is bulk (daily rows): only edits and deletes are logged.
      EXECUTE format('CREATE TRIGGER zz_firm_change_log AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.firm_log_change(%L)', t, 'ad_performance_records');
    END IF;
  END LOOP;
END $$;

-- 2. Ad spend source
ALTER TABLE public.ad_performance_records ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';
ALTER TABLE public.ad_performance_records ADD COLUMN IF NOT EXISTS platform text;
CREATE INDEX IF NOT EXISTS ad_performance_records_client_day ON public.ad_performance_records (client_id, metric_date);

-- 3. Alerts
CREATE TABLE IF NOT EXISTS public.nl_alert_marks (key text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.nl_alert_marks ENABLE ROW LEVEL SECURITY; -- service / definer functions only

CREATE OR REPLACE FUNCTION private.nl_alert(_key text, _type text, _title text, _message text, _client uuid, _linked_type text DEFAULT 'client', _linked_id uuid DEFAULT NULL, _recipient uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _key IS NOT NULL THEN
    INSERT INTO public.nl_alert_marks (key) VALUES (_key) ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RETURN; END IF;
  END IF;
  INSERT INTO public.notifications (client_id, recipient_user_id, type, title, message, linked_type, linked_id, is_read)
  VALUES (NULL, _recipient, _type, left(_title, 200), left(coalesce(_message, ''), 1000), _linked_type, coalesce(_linked_id, _client), false);
EXCEPTION WHEN others THEN RETURN; -- an alert never blocks the change that raised it
END $$;
REVOKE ALL ON FUNCTION private.nl_alert(text, text, text, text, uuid, text, uuid, uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION private.nl_firm_name(_client uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(business_name, 'A firm') FROM public.clients WHERE id = _client
$$;
CREATE OR REPLACE FUNCTION private.nl_is_live_firm(_client uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.clients WHERE id = _client AND coalesce(is_demo, false) = false AND firm_type IS NOT NULL AND firm_type <> 'agency')
$$;

-- Firm wins
CREATE OR REPLACE FUNCTION private.nl_alert_firm_win() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.client_id IS NULL OR NOT private.nl_is_live_firm(NEW.client_id) THEN RETURN NEW; END IF;
  IF coalesce(NEW.pipeline_stage, '') = 'won' AND coalesce(OLD.pipeline_stage, '') <> 'won' THEN
    PERFORM private.nl_alert('win:' || NEW.id, 'win', private.nl_firm_name(NEW.client_id) || ' won ' || coalesce(NEW.business_name, NEW.owner_name, 'a client'),
      'A new client for the firm. See it in Client Overview.', NEW.client_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS nl_alert_firm_win ON public.firm_nl_bdr_leads;
CREATE TRIGGER nl_alert_firm_win AFTER UPDATE OF pipeline_stage ON public.firm_nl_bdr_leads FOR EACH ROW EXECUTE FUNCTION private.nl_alert_firm_win();

-- Help requests from a firm
CREATE OR REPLACE FUNCTION private.nl_alert_support() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.client_id IS NULL THEN RETURN NEW; END IF;
  PERFORM private.nl_alert('support:' || NEW.id, 'support', 'Help request from ' || private.nl_firm_name(NEW.client_id),
    left(coalesce(NEW.message, ''), 300), NEW.client_id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS nl_alert_support ON public.support_requests;
CREATE TRIGGER nl_alert_support AFTER INSERT ON public.support_requests FOR EACH ROW EXECUTE FUNCTION private.nl_alert_support();

-- CRM sync errors (once a day per firm)
CREATE OR REPLACE FUNCTION private.nl_alert_crm() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.ok IS DISTINCT FROM false OR NEW.client_id IS NULL OR NOT private.nl_is_live_firm(NEW.client_id) THEN RETURN NEW; END IF;
  PERFORM private.nl_alert('crm:' || NEW.client_id || ':' || current_date, 'integration', 'CRM sync failing for ' || private.nl_firm_name(NEW.client_id),
    coalesce(NEW.provider, 'CRM') || ': ' || left(coalesce(NEW.detail::text, 'error'), 300), NEW.client_id);
  RETURN NEW;
END $$;
DO $$ BEGIN
  IF to_regclass('public.crm_sync_log') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS nl_alert_crm ON public.crm_sync_log;
    CREATE TRIGGER nl_alert_crm AFTER INSERT ON public.crm_sync_log FOR EACH ROW EXECUTE FUNCTION private.nl_alert_crm();
  END IF;
END $$;

-- People paused or removed
CREATE OR REPLACE FUNCTION private.nl_alert_member() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.status IN ('paused','removed') AND OLD.status IS DISTINCT FROM NEW.status AND private.nl_is_live_firm(NEW.client_id) THEN
    PERFORM private.nl_alert('member:' || NEW.id || ':' || NEW.status || ':' || current_date, 'team',
      private.nl_firm_name(NEW.client_id) || ': ' || coalesce(NEW.full_name, NEW.email) || (CASE WHEN NEW.status = 'paused' THEN ' paused' ELSE ' removed' END),
      coalesce(NEW.position, ''), NEW.client_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS nl_alert_member ON public.firm_team_members;
CREATE TRIGGER nl_alert_member AFTER UPDATE OF status ON public.firm_team_members FOR EACH ROW EXECUTE FUNCTION private.nl_alert_member();

-- Marketing blocked by the compliance check
CREATE OR REPLACE FUNCTION private.nl_alert_blocked() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.compliance_verdict = 'blocked' AND OLD.compliance_verdict IS DISTINCT FROM 'blocked' AND private.nl_is_live_firm(NEW.client_id) THEN
    PERFORM private.nl_alert('blocked:' || NEW.id, 'compliance', 'Blocked by the compliance check at ' || private.nl_firm_name(NEW.client_id),
      coalesce(NEW.title, 'A marketing item'), NEW.client_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS nl_alert_blocked ON public.firm_marketing_approvals;
CREATE TRIGGER nl_alert_blocked AFTER UPDATE OF compliance_verdict ON public.firm_marketing_approvals FOR EACH ROW EXECUTE FUNCTION private.nl_alert_blocked();

-- Recruiter AdvizorPro signals: strong leads (one alert a day per firm) and candidates who moved
CREATE OR REPLACE FUNCTION private.nl_alert_signal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.source <> 'signal' OR NOT private.nl_is_live_firm(NEW.client_id) THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' AND upper(coalesce(NEW.tier, '')) = 'A' THEN
    PERFORM private.nl_alert('signalA:' || NEW.client_id || ':' || current_date, 'advizorpro',
      'AdvizorPro: strong signal leads for ' || private.nl_firm_name(NEW.client_id),
      coalesce(NEW.business_name, NEW.contact_name, 'A lead') || coalesce(' · ' || NEW.why_now, ''), NEW.client_id);
  ELSIF TG_OP = 'UPDATE' AND NEW.closed_reason IS DISTINCT FROM OLD.closed_reason AND NEW.closed_reason ~* 'moved' THEN
    PERFORM private.nl_alert('moved:' || NEW.id, 'advizorpro', 'AdvizorPro: candidate moved firms (' || private.nl_firm_name(NEW.client_id) || ')',
      coalesce(NEW.contact_name, NEW.business_name, 'A candidate') || ' · ' || NEW.closed_reason, NEW.client_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS nl_alert_signal ON public.firm_lead_pool;
CREATE TRIGGER nl_alert_signal AFTER INSERT OR UPDATE OF closed_reason ON public.firm_lead_pool FOR EACH ROW EXECUTE FUNCTION private.nl_alert_signal();

-- A recruiter's daily AdvizorPro pull: nothing came in on a dialing day (checked every evening).
CREATE OR REPLACE FUNCTION public.nl_recruiter_pull_watch() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; n int := 0; dow text;
BEGIN
  FOR r IN
    SELECT s.client_id, s.dialing_days, coalesce(c.timezone, 'America/Los_Angeles') tz
    FROM public.firm_recruiter_settings s JOIN public.clients c ON c.id = s.client_id
    WHERE coalesce(s.claude_pull_enabled, false) AND private.nl_is_live_firm(s.client_id)
  LOOP
    dow := lower(to_char(now() AT TIME ZONE r.tz, 'Dy'));
    IF r.dialing_days IS NOT NULL AND jsonb_typeof(to_jsonb(r.dialing_days)) = 'array' AND NOT (to_jsonb(r.dialing_days) ? dow) THEN CONTINUE; END IF;
    -- Nothing pulled = no pull logged in 20 hours, or the last one received nothing, and no signal rows touched either.
    IF NOT EXISTS (SELECT 1 FROM public.firm_signal_pulls sp WHERE sp.client_id = r.client_id AND sp.created_at > now() - interval '20 hours' AND coalesce(sp.received, 0) > 0)
       AND NOT EXISTS (SELECT 1 FROM public.firm_lead_pool p WHERE p.client_id = r.client_id AND p.source = 'signal' AND p.created_at > now() - interval '20 hours') THEN
      PERFORM private.nl_alert('pull:' || r.client_id || ':' || current_date, 'advizorpro', 'AdvizorPro pull brought nothing today: ' || private.nl_firm_name(r.client_id),
        'No signal leads arrived today. Check that their daily Claude pull ran and their AdvizorPro is connected.', r.client_id);
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.nl_recruiter_pull_watch() FROM public, anon, authenticated;
DO $$ BEGIN PERFORM cron.unschedule('nl-recruiter-pull-watch'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('nl-recruiter-pull-watch', '0 2 * * *', $cron$ SELECT public.nl_recruiter_pull_watch(); $cron$); -- 6 PM Pacific

-- 4. NewLight's lead pool: AdvizorPro changes at firms we're calling
CREATE TABLE IF NOT EXISTS public.nl_pool_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crd text NOT NULL,
  pool_firm_id uuid,
  kind text NOT NULL CHECK (kind IN ('advisor_joined','advisor_left','new_office','filing_updated','aum_change','other')),
  detail text NOT NULL,
  signal_date date NOT NULL DEFAULT current_date,
  source text NOT NULL DEFAULT 'advizorpro',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (crd, kind, detail, signal_date)
);
ALTER TABLE public.nl_pool_signals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "staff read pool signals" ON public.nl_pool_signals;
CREATE POLICY "staff read pool signals" ON public.nl_pool_signals FOR SELECT TO authenticated
  USING (private.is_admin_or_operator((SELECT auth.uid()))
         OR EXISTS (SELECT 1 FROM public.nl_lead_pool_firms f WHERE f.id = pool_firm_id AND f.owner_rep_id = (SELECT auth.uid())));
GRANT SELECT ON public.nl_pool_signals TO authenticated;

CREATE OR REPLACE FUNCTION public.nl_pool_signal_add(p_rows jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r jsonb; f record; added int := 0; skipped int := 0; _id uuid; _kind text; _lead uuid;
BEGIN
  IF NOT (coalesce(auth.role(), '') = 'service_role' OR private.is_admin_or_operator(auth.uid()) OR auth.uid() IS NULL) THEN
    RAISE EXCEPTION 'Only NewLight staff can add pool signals';
  END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) LOOP
    _kind := CASE WHEN r->>'kind' IN ('advisor_joined','advisor_left','new_office','filing_updated','aum_change') THEN r->>'kind' ELSE 'other' END;
    SELECT id, name, owner_rep_id INTO f FROM public.nl_lead_pool_firms WHERE crd = r->>'crd' LIMIT 1;
    IF f.id IS NULL OR coalesce(btrim(r->>'detail'), '') = '' THEN skipped := skipped + 1; CONTINUE; END IF;
    INSERT INTO public.nl_pool_signals (crd, pool_firm_id, kind, detail, signal_date)
    VALUES (r->>'crd', f.id, _kind, left(btrim(r->>'detail'), 300), coalesce((r->>'date')::date, current_date))
    ON CONFLICT DO NOTHING RETURNING id INTO _id;
    IF _id IS NULL THEN skipped := skipped + 1; CONTINUE; END IF;
    added := added + 1;
    IF f.owner_rep_id IS NOT NULL THEN
      SELECT l.id INTO _lead FROM public.nl_bdr_leads l WHERE l.pool_firm_id = f.id AND l.released_at IS NULL ORDER BY l.created_at DESC LIMIT 1;
      -- Linked to the rep's lead when there is one, so the bell opens it in Lead Organization.
      PERFORM private.nl_alert('pool:' || _id, 'advizorpro', 'Good time to call ' || f.name, left(btrim(r->>'detail'), 300), NULL,
        CASE WHEN _lead IS NULL THEN 'pool_firm' ELSE 'nl_bdr_lead' END, coalesce(_lead, f.id), f.owner_rep_id);
      _lead := NULL;
    END IF;
    _id := NULL;
  END LOOP;
  IF added > 0 THEN
    PERFORM private.nl_alert('poolday:' || current_date, 'advizorpro', 'AdvizorPro: ' || added || ' firms in the lead pool changed', 'Advisors joined or left, new offices or filings updated. Their owners were told.', NULL, 'pool', NULL);
  END IF;
  RETURN jsonb_build_object('added', added, 'skipped', skipped);
END $$;
REVOKE ALL ON FUNCTION public.nl_pool_signal_add(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.nl_pool_signal_add(jsonb) TO authenticated;

-- 8. Client Overview's live feed: realtime on the change log (row-level security still decides who hears what).
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.firm_change_log;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;
