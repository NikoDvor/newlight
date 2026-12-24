-- 0099 · Universal CRM hub (Dec 23 2026, Niko). Idempotent.
-- The firm's own records stay the master copy. NewLight keeps, per connected CRM, which local record is which remote
-- record (crm_sync_links), what changed and needs sending (crm_sync_queue) and what happened (crm_sync_log). Firms never
-- see these three tables; they see a status summary through firm_crm_hub_status. Adapters: supabase/functions/_shared/crmHub.ts.

-- More CRMs on the existing connection table (tokens stay service-role only).
ALTER TABLE public.firm_crm_connections DROP CONSTRAINT IF EXISTS firm_crm_connections_provider_check;
ALTER TABLE public.firm_crm_connections ADD CONSTRAINT firm_crm_connections_provider_check CHECK (provider IN ('wealthbox','redtail','hubspot','pipedrive','webhook'));
ALTER TABLE public.firm_crm_connections ADD COLUMN IF NOT EXISTS config jsonb NOT NULL DEFAULT '{}'::jsonb;
-- Sending is opt-in (Wealthbox was connected as read-only); crm-hub turns it on when a CRM is connected there.
ALTER TABLE public.firm_crm_connections ADD COLUMN IF NOT EXISTS push boolean NOT NULL DEFAULT false;
ALTER TABLE public.firm_crm_connections ADD COLUMN IF NOT EXISTS pull boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.crm_sync_links (
  client_id uuid NOT NULL, provider text NOT NULL, local_kind text NOT NULL, local_id uuid NOT NULL,
  remote_id text, hash text, last_pushed_at timestamptz,
  PRIMARY KEY (client_id, provider, local_kind, local_id)
);
CREATE TABLE IF NOT EXISTS public.crm_sync_queue (
  id bigserial PRIMARY KEY, client_id uuid NOT NULL, local_kind text NOT NULL, local_id uuid NOT NULL, event text NOT NULL,
  queued_at timestamptz NOT NULL DEFAULT now(), done_at timestamptz, tries int NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_sync_queue_pending ON public.crm_sync_queue (client_id, local_kind, local_id) WHERE done_at IS NULL;
CREATE TABLE IF NOT EXISTS public.crm_sync_log (
  id bigserial PRIMARY KEY, client_id uuid NOT NULL, provider text NOT NULL, direction text NOT NULL, action text NOT NULL,
  local_id uuid, remote_id text, ok boolean NOT NULL, detail text, at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_sync_log_client_time ON public.crm_sync_log (client_id, at DESC);
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['crm_sync_links','crm_sync_queue','crm_sync_log'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
  END LOOP;
END $$;

-- Queue a record when it changes and the firm has a CRM that receives changes.
CREATE OR REPLACE FUNCTION private.crm_hub_enqueue()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE kind text := CASE WHEN TG_TABLE_NAME = 'firm_households' THEN 'household' ELSE 'lead' END; ev text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM firm_crm_connections c WHERE c.client_id = NEW.client_id AND c.push AND c.provider <> 'redtail') THEN RETURN NULL; END IF;
  IF kind = 'lead' THEN
    ev := CASE WHEN lower(coalesce(NEW.pipeline_stage,'')) = 'won' OR lower(coalesce(NEW.status,'')) = 'won' THEN 'lead.won'
               WHEN NEW.dead_at IS NOT NULL THEN 'lead.lost'
               WHEN lower(coalesce(NEW.pipeline_stage,'')) IN ('warm','hot') THEN 'lead.booked'
               ELSE NULL END;
    IF ev IS NULL THEN RETURN NULL; END IF;  -- only leads that booked, won or were lost go to the CRM
  ELSE
    ev := CASE WHEN TG_OP = 'INSERT' THEN 'household.created' ELSE 'household.updated' END;
  END IF;
  INSERT INTO crm_sync_queue (client_id, local_kind, local_id, event) VALUES (NEW.client_id, kind, NEW.id, ev)
  ON CONFLICT (client_id, local_kind, local_id) WHERE done_at IS NULL DO UPDATE SET event = excluded.event, queued_at = now();
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS zz_crm_hub_enqueue ON public.firm_households;
CREATE TRIGGER zz_crm_hub_enqueue AFTER INSERT OR UPDATE OF name, status, primary_email, primary_phone, city, state, notes, kind ON public.firm_households
  FOR EACH ROW EXECUTE FUNCTION private.crm_hub_enqueue();
DROP TRIGGER IF EXISTS zz_crm_hub_enqueue ON public.firm_nl_bdr_leads;
CREATE TRIGGER zz_crm_hub_enqueue AFTER UPDATE OF status, pipeline_stage, dead_at ON public.firm_nl_bdr_leads
  FOR EACH ROW EXECUTE FUNCTION private.crm_hub_enqueue();

-- What a firm manager sees: each connection (no token), how much is linked and waiting, and recent problems.
CREATE OR REPLACE FUNCTION public.firm_crm_hub_status(p_client_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT (private.firm_all_access() OR private.firm_manager(auth.uid(), p_client_id)) THEN RETURN '[]'::jsonb; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
    'provider', c.provider, 'account_label', c.account_label, 'connected_at', c.connected_at, 'last_sync_at', c.last_sync_at,
    'last_status', c.last_status, 'push', c.push, 'pull', c.pull,
    'linked', (SELECT count(*) FROM crm_sync_links l WHERE l.client_id = c.client_id AND l.provider = c.provider AND l.remote_id IS NOT NULL),
    'waiting', (SELECT count(*) FROM crm_sync_queue q WHERE q.client_id = c.client_id AND q.done_at IS NULL),
    'problems', (SELECT coalesce(jsonb_agg(x ORDER BY x->>'at' DESC), '[]'::jsonb) FROM (SELECT jsonb_build_object('at', g.at, 'action', g.action, 'detail', g.detail) x
                 FROM crm_sync_log g WHERE g.client_id = c.client_id AND g.provider = c.provider AND NOT g.ok ORDER BY g.at DESC LIMIT 5) z)
  ) ORDER BY c.provider) FROM firm_crm_connections c WHERE c.client_id = p_client_id), '[]'::jsonb);
END $$;
GRANT EXECUTE ON FUNCTION public.firm_crm_hub_status(uuid) TO authenticated;

-- Every 15 minutes: send queued changes and read new CRM records (crm-hub, cron secret from the vault like 0096).
DO $$ BEGIN PERFORM cron.unschedule('crm-hub-run'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('crm-hub-run', '*/15 * * * *', $cron$
  SELECT net.http_post(
    url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/crm-hub',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'CRON_SECRET' LIMIT 1)),
    body := '{"action":"run"}'::jsonb);
$cron$);

-- "Send my whole book now" (crm-hub sync full): queue every household once.
CREATE OR REPLACE FUNCTION public.crm_hub_queue_all(p_client_id uuid)
RETURNS int LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH ins AS (
    INSERT INTO crm_sync_queue (client_id, local_kind, local_id, event)
    SELECT client_id, 'household', id, 'household.updated' FROM firm_households WHERE client_id = p_client_id
    ON CONFLICT (client_id, local_kind, local_id) WHERE done_at IS NULL DO NOTHING
    RETURNING 1)
  SELECT count(*)::int FROM ins
$$;
REVOKE ALL ON FUNCTION public.crm_hub_queue_all(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crm_hub_queue_all(uuid) TO service_role;
