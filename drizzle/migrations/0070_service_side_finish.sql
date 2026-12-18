-- 1. Deliverable targets on the client plan
ALTER TABLE public.svc_client_plan ADD COLUMN IF NOT EXISTS deliverables jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 2. Publish gate
CREATE OR REPLACE FUNCTION private.svc_records_publish_gate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.status IN ('scheduled', 'published', 'live')
     AND NEW.kind IN ('post', 'article', 'page', 'caption', 'ad_copy', 'campaign', 'landing_page', 'lp_form',
                      'automation', 'booking_form', 'change', 'ai_gap')
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status)
     AND coalesce(NEW.data->>'final_approved_at', '') = '' THEN
    RAISE EXCEPTION 'Not approved yet: it needs NewLight''s final approval in the Content Vault before it can be scheduled or published';
  END IF;

  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS svc_records_publish_gate ON public.svc_records;
CREATE TRIGGER svc_records_publish_gate
  BEFORE INSERT OR UPDATE ON public.svc_records
  FOR EACH ROW EXECUTE FUNCTION private.svc_records_publish_gate();

-- 3. Guarantee clock starts at the Activation Meeting
CREATE OR REPLACE FUNCTION private.crm_deals_guarantee_at_activation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF OLD.fully_activated_at IS NULL AND NEW.fully_activated_at IS NOT NULL
     AND NEW.package = 'growth' AND NEW.guarantee_started_at IS NULL THEN
    NEW.has_guarantee := true;
    NEW.guarantee_started_at := NEW.fully_activated_at;
    NEW.guarantee_ends_at := NEW.fully_activated_at + interval '90 days';
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS crm_deals_guarantee_at_activation ON public.crm_deals;
CREATE TRIGGER crm_deals_guarantee_at_activation
  BEFORE UPDATE OF fully_activated_at ON public.crm_deals
  FOR EACH ROW EXECUTE FUNCTION private.crm_deals_guarantee_at_activation();

-- 4. Client check-ins in the meeting sync (existing branches unchanged)
CREATE OR REPLACE FUNCTION public.nl_meeting_sync_enqueue()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_action text;
  v_row public.bdr_calendar_events;
  v_snap jsonb;
  v_qid uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- A meeting a salesman added by hand with a prospect (lead or attendee email), in the future, no Zoom yet.
    -- Rescheduled copies (reschedule_count > 0) are handled by meeting-reschedule-notice.
    IF NEW.client_id IS NULL AND NEW.source = 'manual' AND NEW.zoom_meeting_id IS NULL
       AND coalesce(NEW.reschedule_count, 0) = 0
       AND NEW.starts_at > now() AND NOT coalesce(NEW.is_external, false)
       AND NEW.recurrence_series_id IS NULL
       -- A public meeting-link booking (/sales/meet) is confirmed by the booking flow itself (Zoom + emails).
       AND coalesce(NEW.metadata->>'via', '') <> 'meeting_link'
       AND coalesce(NEW.attendance, 'pending') NOT IN ('cancelled', 'rescheduled')
       AND (NEW.lead_id IS NOT NULL OR nullif(trim(NEW.metadata->>'email'), '') IS NOT NULL) THEN
      v_action := 'create'; v_row := NEW;
    -- A client check-in (service meeting), in the future, no Zoom yet.
    ELSIF NEW.client_id IS NOT NULL AND NEW.meeting_kind = 'service' AND NEW.zoom_meeting_id IS NULL
       AND NEW.starts_at > now() AND NOT coalesce(NEW.is_external, false)
       AND coalesce(NEW.attendance, 'pending') NOT IN ('cancelled', 'rescheduled') THEN
      v_action := 'create'; v_row := NEW;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.client_id IS NULL AND NEW.attendance = 'cancelled' AND OLD.attendance IS DISTINCT FROM 'cancelled'
       AND OLD.starts_at > now() AND (OLD.zoom_meeting_id IS NOT NULL OR OLD.metadata ? 'ics_uid') THEN
      v_action := 'cancel'; v_row := OLD;
    ELSIF NEW.client_id IS NULL AND (NEW.starts_at IS DISTINCT FROM OLD.starts_at OR NEW.ends_at IS DISTINCT FROM OLD.ends_at)
       AND NEW.starts_at > now() AND coalesce(NEW.attendance, 'pending') NOT IN ('cancelled', 'rescheduled')
       AND (NEW.zoom_meeting_id IS NOT NULL OR NEW.metadata ? 'ics_uid') THEN
      v_action := 'update'; v_row := NEW;
    -- Client check-in cancelled.
    ELSIF NEW.client_id IS NOT NULL AND NEW.meeting_kind = 'service'
       AND NEW.attendance = 'cancelled' AND OLD.attendance IS DISTINCT FROM 'cancelled'
       AND OLD.starts_at > now() AND (OLD.zoom_meeting_id IS NOT NULL OR OLD.metadata ? 'ics_uid') THEN
      v_action := 'cancel'; v_row := OLD;
    -- Client check-in moved.
    ELSIF NEW.client_id IS NOT NULL AND NEW.meeting_kind = 'service'
       AND (NEW.starts_at IS DISTINCT FROM OLD.starts_at OR NEW.ends_at IS DISTINCT FROM OLD.ends_at)
       AND NEW.starts_at > now() AND coalesce(NEW.attendance, 'pending') NOT IN ('cancelled', 'rescheduled')
       AND (NEW.zoom_meeting_id IS NOT NULL OR NEW.metadata ? 'ics_uid') THEN
      v_action := 'update'; v_row := NEW;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.client_id IS NULL AND OLD.starts_at > now()
       AND coalesce(OLD.attendance, 'pending') NOT IN ('cancelled', 'rescheduled')
       AND (OLD.zoom_meeting_id IS NOT NULL OR OLD.metadata ? 'ics_uid') THEN
      v_action := 'cancel'; v_row := OLD;
    -- Client check-in deleted.
    ELSIF OLD.client_id IS NOT NULL AND OLD.meeting_kind = 'service' AND OLD.starts_at > now()
       AND coalesce(OLD.attendance, 'pending') NOT IN ('cancelled', 'rescheduled')
       AND (OLD.zoom_meeting_id IS NOT NULL OR OLD.metadata ? 'ics_uid') THEN
      v_action := 'cancel'; v_row := OLD;
    END IF;
  END IF;

  IF v_action IS NULL THEN RETURN NULL; END IF;

  v_snap := jsonb_build_object(
    'id', v_row.id, 'user_id', v_row.user_id, 'lead_id', v_row.lead_id, 'title', v_row.title, 'source', v_row.source,
    'starts_at', v_row.starts_at, 'ends_at', v_row.ends_at, 'metadata', v_row.metadata,
    'zoom_meeting_id', v_row.zoom_meeting_id, 'zoom_join_url', v_row.zoom_join_url,
    'client_id', v_row.client_id, 'meeting_kind', v_row.meeting_kind,
    'deleted', TG_OP = 'DELETE',
    'old_starts_at', CASE WHEN TG_OP = 'UPDATE' THEN OLD.starts_at END);

  INSERT INTO public.nl_meeting_sync_queue (event_id, action, snapshot) VALUES (v_row.id, v_action, v_snap) RETURNING id INTO v_qid;

  BEGIN
    PERFORM net.http_post(
      url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/meeting-sync',
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_G1hOe_l80A1OmkL8c0vORA_0smoa2Z5'),
      body := jsonb_build_object('queue_id', v_qid));
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'nl_meeting_sync_enqueue failed (meeting change preserved): %', SQLERRM;
  RETURN NULL;
END
$function$;

-- 5. Scheduled-job failure alerts
CREATE OR REPLACE FUNCTION public.nl_cron_failure_alert()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_msg text;
  v_count integer := 0;
BEGIN
  SELECT string_agg(f.jobname || ' failed ' || f.n || CASE WHEN f.n = 1 THEN ' time' ELSE ' times' END, ', ' ORDER BY f.n DESC, f.jobname)
    INTO v_msg
  FROM (
    SELECT coalesce(j.jobname, 'job ' || d.jobid::text) AS jobname, count(*) AS n
    FROM cron.job_run_details d
    LEFT JOIN cron.job j ON j.jobid = d.jobid
    WHERE d.status = 'failed' AND d.start_time > now() - interval '1 hour'
    GROUP BY 1
  ) f;

  IF v_msg IS NULL THEN
    RETURN 0;
  END IF;

  INSERT INTO public.notifications (client_id, recipient_user_id, type, title, message)
  SELECT NULL, a.user_id, 'cron_failure', 'Scheduled jobs failed', v_msg || ' in the last hour'
  FROM (SELECT DISTINCT ur.user_id FROM public.user_roles ur WHERE ur.role = 'admin') a
  WHERE NOT EXISTS (
    SELECT 1 FROM public.notifications n
    WHERE n.type = 'cron_failure' AND n.recipient_user_id = a.user_id
      AND n.created_at > now() - interval '55 minutes'
  );
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END
$function$;

REVOKE EXECUTE ON FUNCTION public.nl_cron_failure_alert() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'nl-cron-failure-alert';
SELECT cron.schedule('nl-cron-failure-alert', '37 * * * *', $$SELECT public.nl_cron_failure_alert();$$);