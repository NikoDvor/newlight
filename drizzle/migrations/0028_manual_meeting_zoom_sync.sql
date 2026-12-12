ALTER TABLE public.bdr_calendar_events ADD COLUMN IF NOT EXISTS rep_alert_15m_sent_at timestamptz;

CREATE TABLE public.nl_meeting_sync_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('create','update','cancel')),
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  processed_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  result jsonb
);
CREATE INDEX nl_meeting_sync_queue_pending_idx ON public.nl_meeting_sync_queue (created_at) WHERE processed_at IS NULL;
CREATE INDEX nl_meeting_sync_queue_event_idx ON public.nl_meeting_sync_queue (event_id);
REVOKE ALL ON public.nl_meeting_sync_queue FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.nl_meeting_sync_queue TO service_role;
ALTER TABLE public.nl_meeting_sync_queue ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.nl_meeting_sync_queue IS 'Work list for the meeting-sync function (Zoom + invites for hand-added / moved / cancelled NewLight sales meetings). Service role only; filled by trigger nl_meeting_sync_enqueue.';

CREATE OR REPLACE FUNCTION public.nl_meeting_sync_enqueue()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_action text;
  v_row public.bdr_calendar_events;
  v_snap jsonb;
  v_qid uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- A meeting a salesman added by hand with a prospect (lead or attendee email), in the future, no Zoom yet.
    IF NEW.client_id IS NULL AND NEW.source = 'manual' AND NEW.zoom_meeting_id IS NULL
       AND NEW.starts_at > now() AND NOT coalesce(NEW.is_external, false)
       AND NEW.recurrence_series_id IS NULL
       AND coalesce(NEW.attendance, 'pending') NOT IN ('cancelled', 'rescheduled')
       AND (NEW.lead_id IS NOT NULL OR nullif(trim(NEW.metadata->>'email'), '') IS NOT NULL) THEN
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
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.client_id IS NULL AND OLD.starts_at > now()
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
    'deleted', TG_OP = 'DELETE',
    'old_starts_at', CASE WHEN TG_OP = 'UPDATE' THEN OLD.starts_at END);

  INSERT INTO public.nl_meeting_sync_queue (event_id, action, snapshot) VALUES (v_row.id, v_action, v_snap) RETURNING id INTO v_qid;

  -- Wake the worker now; the 5-minute reminder job also picks up anything left behind.
  BEGIN
    PERFORM net.http_post(
      url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/meeting-sync',
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_G1hOe_l80A1OmkL8c0vORA_0smoa2Z5'),
      body := jsonb_build_object('queue_id', v_qid));
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Never block saving, moving or deleting a meeting.
  RAISE WARNING 'nl_meeting_sync_enqueue failed (meeting change preserved): %', SQLERRM;
  RETURN NULL;
END
$fn$;
REVOKE ALL ON FUNCTION public.nl_meeting_sync_enqueue() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER bdr_events_meeting_sync
AFTER INSERT OR UPDATE OF starts_at, ends_at, attendance OR DELETE ON public.bdr_calendar_events
FOR EACH ROW EXECUTE FUNCTION public.nl_meeting_sync_enqueue();