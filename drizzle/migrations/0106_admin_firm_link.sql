-- NewLight ↔ firm accounts, both directions (Dec 26 2026, Niko: "everything between NewLight admin and the sub accounts,
-- think our team too"). Idempotent; nothing is removed.
-- 1. firm_change_log.internal: NewLight's own work about a firm (billing, contracts, report drafts, anything not
--    client_visible) is kept in the same permanent log but firm managers no longer read it. Backfilled.
--    The log now also covers the rest of NewLight's work for a firm (Outreach work, services and plans, SEO, social,
--    website blocks, contracts, billing, setup items, check-ins…). NewLight's internal workspace id is never logged.
-- 2. NewLight owner per firm: clients.nl_owner_id (else the firm's service check-in person). Admin alerts about a firm are
--    addressed to that person (admins still see every alert).
-- 3. Firm → NewLight alerts: content approved / changes asked (Content Vault), revenue confirmed or rejected, logo or
--    brand colors changed, team members added.
-- 4. NewLight → firm notifications (the firm's bell): content waiting for approval, content scheduled / live, Outreach
--    work done, help request answered (to the person who asked), report sent. Never from demo firms; never naming NewLight.
-- 5. Realtime on the firm tables so firm screens and NewLight's boards update live.

-- 1. Internal rows in the change log
ALTER TABLE public.firm_change_log ADD COLUMN IF NOT EXISTS internal boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION private.firm_log_change()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  o jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  n jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  cid uuid := coalesce((n->>'client_id')::uuid, (o->>'client_id')::uuid);
  hidden boolean;
BEGIN
  IF cid IS NULL OR cid = '00000000-0000-0000-0000-0000000000ff'::uuid THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND o = n THEN RETURN NULL; END IF;
  -- Bulk-loaded tables: only edits and deletes are logged, not every imported row.
  IF TG_OP = 'INSERT' AND TG_TABLE_NAME = ANY (TG_ARGV) THEN RETURN NULL; END IF;
  hidden := TG_TABLE_NAME IN ('nl_billing_schedule','invoices','subscriptions','document_envelopes','client_agreements','client_reports')
         OR coalesce((n->>'client_visible')::boolean, (o->>'client_visible')::boolean, true) = false;
  INSERT INTO public.firm_change_log (client_id, table_name, row_id, action, changed_by, before, after, internal)
  VALUES (cid, TG_TABLE_NAME, coalesce(n->>'id', o->>'id'), lower(TG_OP), auth.uid(), o, n, hidden);
  RETURN NULL;
END $function$;

UPDATE public.firm_change_log SET internal = true
WHERE NOT internal AND (table_name IN ('nl_billing_schedule','invoices','subscriptions','document_envelopes','client_agreements','client_reports')
   OR coalesce((after->>'client_visible')::boolean, (before->>'client_visible')::boolean, true) = false);

DROP POLICY IF EXISTS "firm managers read" ON public.firm_change_log;
CREATE POLICY "firm managers read" ON public.firm_change_log FOR SELECT TO authenticated
  USING ((SELECT private.firm_all_access())
         OR (NOT internal AND client_id = ANY ((SELECT private.firm_access_ids())::uuid[]) AND private.firm_manager((SELECT auth.uid()), client_id)));

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['svc_work_items','svc_assets','svc_client_services','svc_client_plan','svc_connections','svc_metrics',
    'social_posts','social_accounts','seo_keywords','seo_issues','website_content_blocks','website_publish_snapshots','website_issues',
    'website_page_reviews','document_envelopes','client_agreements','nl_billing_schedule','invoices','subscriptions','client_setup_items',
    'testimonials','review_requests','ai_citation_queries','growth_actions','growth_strategies','growth_opportunities','ad_recommendations',
    'marketing_materials','client_vault_items','bdr_calendar_events'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS zz_firm_change_log ON public.%I', t);
      -- svc_metrics and seo_keywords are bulk (synced numbers): only edits and deletes are logged.
      EXECUTE format('CREATE TRIGGER zz_firm_change_log AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.firm_log_change(%L, %L, %L)',
        t, 'svc_metrics', 'seo_keywords', 'ad_performance_records');
    END IF;
  END LOOP;
END $$;

-- 2. NewLight owner per firm
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS nl_owner_id uuid;
CREATE OR REPLACE FUNCTION private.nl_firm_owner(_client uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(
    (SELECT nl_owner_id FROM public.clients WHERE id = _client),
    (SELECT e.user_id FROM public.bdr_calendar_events e WHERE e.client_id = _client AND e.meeting_kind = 'service' AND e.user_id IS NOT NULL
      ORDER BY e.starts_at DESC LIMIT 1))
$$;
REVOKE ALL ON FUNCTION private.nl_firm_owner(uuid) FROM public, anon;

CREATE OR REPLACE FUNCTION private.nl_alert(_key text, _type text, _title text, _message text, _client uuid, _linked_type text DEFAULT 'client', _linked_id uuid DEFAULT NULL, _recipient uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _key IS NOT NULL THEN
    INSERT INTO public.nl_alert_marks (key) VALUES (_key) ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RETURN; END IF;
  END IF;
  -- A firm's alerts go to its NewLight owner (admins see every alert either way).
  IF _recipient IS NULL AND _client IS NOT NULL THEN _recipient := private.nl_firm_owner(_client); END IF;
  INSERT INTO public.notifications (client_id, recipient_user_id, type, title, message, linked_type, linked_id, is_read)
  VALUES (NULL, _recipient, _type, left(_title, 200), left(coalesce(_message, ''), 1000), _linked_type, coalesce(_linked_id, _client), false);
EXCEPTION WHEN others THEN RETURN; -- an alert never blocks the change that raised it
END $$;
REVOKE ALL ON FUNCTION private.nl_alert(text, text, text, text, uuid, text, uuid, uuid) FROM public, anon, authenticated;

-- Who is acting: NewLight's side (staff, salesmen, the service role, jobs) or the firm's own people.
CREATE OR REPLACE FUNCTION private.nl_actor_is_newlight() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT auth.uid() IS NULL OR private.is_newlight_staff(auth.uid())
$$;
REVOKE ALL ON FUNCTION private.nl_actor_is_newlight() FROM public, anon;

-- 4 (helper). A notification in the firm's own bell. Recipient null = the firm's managers; a user id = that person.
CREATE OR REPLACE FUNCTION private.firm_notify(_client uuid, _recipient uuid, _type text, _title text, _message text, _linked_type text, _linked_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _client IS NULL OR NOT private.nl_is_live_firm(_client) THEN RETURN; END IF;
  INSERT INTO public.notifications (client_id, recipient_user_id, type, title, message, linked_type, linked_id, is_read)
  VALUES (_client, _recipient, _type, left(_title, 200), left(coalesce(_message, ''), 1000), _linked_type, _linked_id, false);
EXCEPTION WHEN others THEN RETURN;
END $$;
REVOKE ALL ON FUNCTION private.firm_notify(uuid, uuid, text, text, text, text, text) FROM public, anon, authenticated;

-- Content Vault both ways (svc_records and svc_assets)
CREATE OR REPLACE FUNCTION private.nl_content_flow() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE title text := coalesce(to_jsonb(NEW)->>'title', to_jsonb(NEW)->>'name', 'An item');
BEGIN
  IF NEW.client_id IS NULL OR NEW.status IS NOT DISTINCT FROM OLD.status OR NOT coalesce(NEW.client_visible, false) THEN RETURN NEW; END IF;
  IF private.nl_actor_is_newlight() THEN
    IF NEW.status = 'in_review' THEN
      PERFORM private.firm_notify(NEW.client_id, NULL, 'approval', 'Waiting for your approval: ' || title,
        'Your marketing team sent this for your review. Approve it or ask for changes.', 'svc_' || TG_ARGV[0], NEW.id::text);
    ELSIF NEW.status IN ('scheduled', 'published', 'live') AND coalesce(OLD.status, '') NOT IN ('scheduled', 'published', 'live') THEN
      PERFORM private.firm_notify(NEW.client_id, NULL, 'success', CASE WHEN NEW.status = 'scheduled' THEN 'Scheduled: ' ELSE 'Live: ' END || title,
        'Approved by you and given the final check.', 'svc_' || TG_ARGV[0], NEW.id::text);
    END IF;
  ELSIF NEW.status IN ('approved', 'changes') AND private.nl_is_live_firm(NEW.client_id) THEN
    PERFORM private.nl_alert(NULL, CASE WHEN NEW.status = 'approved' THEN 'success' ELSE 'warning' END,
      private.nl_firm_name(NEW.client_id) || CASE WHEN NEW.status = 'approved' THEN ' approved: ' ELSE ' asked for changes: ' END || title,
      CASE WHEN NEW.status = 'approved' THEN 'Waiting on the final approval in the Content Vault.'
           ELSE coalesce(nullif(coalesce(to_jsonb(NEW)->'data'->>'review_note', to_jsonb(NEW)->>'note'), ''), 'See their note in the Content Vault.') END,
      NEW.client_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS nl_content_flow ON public.svc_records;
CREATE TRIGGER nl_content_flow AFTER UPDATE OF status ON public.svc_records FOR EACH ROW EXECUTE FUNCTION private.nl_content_flow('record');
DROP TRIGGER IF EXISTS nl_content_flow ON public.svc_assets;
CREATE TRIGGER nl_content_flow AFTER UPDATE OF status ON public.svc_assets FOR EACH ROW EXECUTE FUNCTION private.nl_content_flow('asset');

-- Outreach work finished (work the firm can see)
CREATE OR REPLACE FUNCTION private.nl_work_done() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.client_id IS NOT NULL AND NEW.status = 'done' AND OLD.status IS DISTINCT FROM 'done' AND coalesce(NEW.client_visible, false) THEN
    PERFORM private.firm_notify(NEW.client_id, NULL, 'success', 'Done: ' || coalesce(NEW.title, 'a task'), 'Your marketing team finished this.', 'svc_work_item', NEW.id::text);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS nl_work_done ON public.svc_work_items;
CREATE TRIGGER nl_work_done AFTER UPDATE OF status ON public.svc_work_items FOR EACH ROW EXECUTE FUNCTION private.nl_work_done();

-- Help request answered → the person who asked
CREATE OR REPLACE FUNCTION private.nl_support_reply() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.client_id IS NOT NULL AND coalesce(btrim(NEW.reply), '') <> '' AND NEW.reply IS DISTINCT FROM OLD.reply THEN
    PERFORM private.firm_notify(NEW.client_id, NEW.user_id, 'support', 'Your help request was answered', left(NEW.reply, 300), 'support_request', NEW.id::text);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS nl_support_reply ON public.support_requests;
CREATE TRIGGER nl_support_reply AFTER UPDATE OF reply ON public.support_requests FOR EACH ROW EXECUTE FUNCTION private.nl_support_reply();

-- Report sent
CREATE OR REPLACE FUNCTION private.nl_report_sent() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.client_id IS NOT NULL AND NEW.status = 'sent' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'sent') THEN
    PERFORM private.firm_notify(NEW.client_id, NULL, 'report', 'Your ' || CASE WHEN NEW.report_type ILIKE 'month%' THEN 'monthly' ELSE 'weekly' END || ' report is in your email',
      coalesce(to_char(NEW.period_start, 'Mon FMDD') || ' – ' || to_char(NEW.period_end, 'Mon FMDD'), ''), 'client_report', NEW.id::text);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS nl_report_sent ON public.client_reports;
CREATE TRIGGER nl_report_sent AFTER INSERT OR UPDATE OF status ON public.client_reports FOR EACH ROW EXECUTE FUNCTION private.nl_report_sent();

-- 3. Firm → NewLight
-- Revenue the firm confirms or rejects (it decides commission, so NewLight hears at once)
CREATE OR REPLACE FUNCTION private.nl_alert_revenue() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.client_id IS NULL OR NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.status NOT IN ('confirmed', 'rejected')
     OR private.nl_actor_is_newlight() OR NOT private.nl_is_live_firm(NEW.client_id) THEN RETURN NEW; END IF;
  PERFORM private.nl_alert('rev:' || NEW.id || ':' || NEW.status, CASE WHEN NEW.status = 'confirmed' THEN 'win' ELSE 'warning' END,
    private.nl_firm_name(NEW.client_id) || CASE WHEN NEW.status = 'confirmed' THEN ' confirmed $' ELSE ' rejected $' END || to_char(coalesce(NEW.matched_amount, 0), 'FM999,999,990') || ' of revenue',
    CASE WHEN NEW.status = 'confirmed' THEN 'Counts toward this month''s commission review.' ELSE 'They said this match isn''t theirs.' END, NEW.client_id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS nl_alert_revenue ON public.attribution_revenue_links;
CREATE TRIGGER nl_alert_revenue AFTER UPDATE OF status ON public.attribution_revenue_links FOR EACH ROW EXECUTE FUNCTION private.nl_alert_revenue();

-- Logo or colors changed by the firm (NewLight applies the app look by hand) · once a day per firm
CREATE OR REPLACE FUNCTION private.nl_alert_brand() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.client_id IS NULL OR private.nl_actor_is_newlight() OR NOT private.nl_is_live_firm(NEW.client_id) THEN RETURN NEW; END IF;
  IF NEW.logo_url IS DISTINCT FROM OLD.logo_url OR NEW.primary_color IS DISTINCT FROM OLD.primary_color OR NEW.secondary_color IS DISTINCT FROM OLD.secondary_color
     OR NEW.app_icon_url IS DISTINCT FROM OLD.app_icon_url THEN
    PERFORM private.nl_alert('brand:' || NEW.client_id || ':' || current_date, 'team', private.nl_firm_name(NEW.client_id) || ' changed their logo or colors',
      'Check their app look, emails and booking page still match.', NEW.client_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS nl_alert_brand ON public.client_branding;
CREATE TRIGGER nl_alert_brand AFTER UPDATE ON public.client_branding FOR EACH ROW EXECUTE FUNCTION private.nl_alert_brand();

-- Firm adds people
CREATE OR REPLACE FUNCTION private.nl_alert_member_added() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.client_id IS NULL OR private.nl_actor_is_newlight() OR NOT private.nl_is_live_firm(NEW.client_id) THEN RETURN NEW; END IF;
  PERFORM private.nl_alert('memberadd:' || NEW.id, 'team', private.nl_firm_name(NEW.client_id) || ' added ' || coalesce(NEW.full_name, NEW.email, 'someone'),
    coalesce(NEW.position, ''), NEW.client_id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS nl_alert_member_added ON public.firm_team_members;
CREATE TRIGGER nl_alert_member_added AFTER INSERT ON public.firm_team_members FOR EACH ROW EXECUTE FUNCTION private.nl_alert_member_added();

-- 5. Realtime on the firm tables (row-level security still decides who hears what)
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['firm_nl_bdr_leads','firm_bdr_calendar_events','firm_bdr_meeting_outcomes','firm_nl_bdr_dial_log','firm_crm_deals',
    'firm_crm_tasks','firm_sales_rep_days_off','firm_marketing_approvals','firm_team_members','firm_lead_intake','firm_monitor_items',
    'svc_work_items','svc_records','svc_assets','support_requests'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
      END;
    END IF;
  END LOOP;
END $$;

-- Help requests from demo firms (sales demos) no longer alert NewLight.
CREATE OR REPLACE FUNCTION private.nl_alert_support() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.client_id IS NULL OR NOT private.nl_is_live_firm(NEW.client_id) THEN RETURN NEW; END IF;
  PERFORM private.nl_alert('support:' || NEW.id, 'support', 'Help request from ' || private.nl_firm_name(NEW.client_id),
    left(coalesce(NEW.message, ''), 300), NEW.client_id);
  RETURN NEW;
END $$;

-- Older alert paths (svc_client_decide: a firm approved Outreach work or asked for changes) address NewLight as a
-- whole; send them to the firm's NewLight owner too, like every new alert.
CREATE OR REPLACE FUNCTION private.nl_route_alert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE cid uuid;
BEGIN
  IF NEW.client_id IS NULL AND NEW.recipient_user_id IS NULL AND NEW.linked_type = 'svc_work_item' AND NEW.linked_id ~ '^[0-9a-f-]{36}$' THEN
    SELECT client_id INTO cid FROM public.svc_work_items WHERE id = NEW.linked_id::uuid;
    IF cid IS NOT NULL THEN NEW.recipient_user_id := private.nl_firm_owner(cid); END IF;
  END IF;
  RETURN NEW;
EXCEPTION WHEN others THEN RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS nl_route_alert ON public.notifications;
CREATE TRIGGER nl_route_alert BEFORE INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION private.nl_route_alert();

-- The firm sees who on the marketing team looks after it, and its next check-in (name only, no NewLight details).
CREATE OR REPLACE FUNCTION public.firm_team_contact(p_client_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o uuid; nm text; nxt timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT (p_client_id = ANY (private.firm_access_ids()) OR private.firm_all_access()) THEN RETURN NULL; END IF;
  o := private.nl_firm_owner(p_client_id);
  SELECT full_name INTO nm FROM public.employee_profiles WHERE user_id = o LIMIT 1;
  SELECT min(starts_at) INTO nxt FROM public.bdr_calendar_events
   WHERE client_id = p_client_id AND meeting_kind = 'service' AND starts_at > now() AND coalesce(attendance, '') NOT IN ('cancelled', 'rescheduled');
  RETURN jsonb_build_object('name', nm, 'next_checkin', nxt);
END $$;
REVOKE ALL ON FUNCTION public.firm_team_contact(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_team_contact(uuid) TO authenticated;
