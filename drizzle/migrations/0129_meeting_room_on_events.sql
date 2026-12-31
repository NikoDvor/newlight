-- Dec 31 2026 (Niko): a person's Zoom / meeting link (firm_team_members.meeting_room_url) is attached to every meeting
-- on their calendar, so the calendar, the lead's profile, confirmations, reminders and Google/Outlook sync all show it.
-- New meetings get it when they're created; changing the link updates their upcoming meetings that use it (or had none).
-- Blocked time never gets a link. A meeting with its own link (e.g. a Zoom meeting made for it) is left alone.
CREATE OR REPLACE FUNCTION private.firm_event_room_link() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE room text;
BEGIN
  IF NEW.zoom_join_url IS NULL AND NEW.user_id IS NOT NULL AND coalesce(NEW.metadata->>'block', 'false') <> 'true' THEN
    SELECT meeting_room_url INTO room FROM firm_team_members
     WHERE client_id = NEW.client_id AND user_id = NEW.user_id AND status <> 'removed' AND meeting_room_url IS NOT NULL LIMIT 1;
    IF room IS NOT NULL THEN
      NEW.zoom_join_url := room;
      NEW.metadata := coalesce(NEW.metadata, '{}'::jsonb) || '{"room_link": true}'::jsonb;
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zz_firm_event_room_link ON public.firm_bdr_calendar_events;
CREATE TRIGGER zz_firm_event_room_link BEFORE INSERT ON public.firm_bdr_calendar_events
  FOR EACH ROW EXECUTE FUNCTION private.firm_event_room_link();

CREATE OR REPLACE FUNCTION private.firm_room_link_changed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.user_id IS NULL OR NEW.meeting_room_url IS NOT DISTINCT FROM OLD.meeting_room_url THEN RETURN NEW; END IF;
  UPDATE firm_bdr_calendar_events e
     SET zoom_join_url = NEW.meeting_room_url,
         metadata = CASE WHEN NEW.meeting_room_url IS NULL THEN coalesce(e.metadata, '{}'::jsonb) - 'room_link'
                         ELSE coalesce(e.metadata, '{}'::jsonb) || '{"room_link": true}'::jsonb END
   WHERE e.client_id = NEW.client_id AND e.user_id = NEW.user_id AND e.starts_at > now()
     AND coalesce(e.attendance, '') NOT IN ('cancelled', 'rescheduled')
     AND coalesce(e.metadata->>'block', 'false') <> 'true'
     AND (e.zoom_join_url IS NULL OR e.metadata->>'room_link' = 'true');
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zz_firm_room_link_changed ON public.firm_team_members;
CREATE TRIGGER zz_firm_room_link_changed AFTER UPDATE OF meeting_room_url ON public.firm_team_members
  FOR EACH ROW EXECUTE FUNCTION private.firm_room_link_changed();
