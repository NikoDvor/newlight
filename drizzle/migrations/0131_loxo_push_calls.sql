-- Dec 31 2026 (Niko): calls logged in the app go to Loxo as activities — only for leads already filed in Loxo
-- (a crm_sync_links row for provider 'loxo'), and only when the firm's Loxo connection has sending on.
CREATE OR REPLACE FUNCTION private.crm_hub_enqueue_call()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.client_id IS NULL OR NEW.lead_id IS NULL THEN RETURN NULL; END IF;
  IF NOT EXISTS (SELECT 1 FROM firm_crm_connections c WHERE c.client_id = NEW.client_id AND c.provider = 'loxo' AND c.push) THEN RETURN NULL; END IF;
  IF NOT EXISTS (SELECT 1 FROM crm_sync_links l WHERE l.client_id = NEW.client_id AND l.provider = 'loxo' AND l.local_kind = 'lead' AND l.local_id = NEW.lead_id) THEN RETURN NULL; END IF;
  INSERT INTO crm_sync_queue (client_id, local_kind, local_id, event) VALUES (NEW.client_id, 'call', NEW.id, 'call.logged')
  ON CONFLICT (client_id, local_kind, local_id) WHERE done_at IS NULL DO NOTHING;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS zz_crm_hub_enqueue_call ON public.firm_bdr_call_outcomes;
CREATE TRIGGER zz_crm_hub_enqueue_call AFTER INSERT ON public.firm_bdr_call_outcomes
  FOR EACH ROW EXECUTE FUNCTION private.crm_hub_enqueue_call();
