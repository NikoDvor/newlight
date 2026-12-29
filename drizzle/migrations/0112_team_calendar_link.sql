-- Calendar link set for a team member by NewLight or the firm (Dec 28 2026, Niko): in Form 4's team table or
-- Team & Access. It's kept on firm_team_members.calendar_ics_url and becomes the person's busy-times link
-- (calendar_links.busy_url) as soon as they have a login — unless they already pasted their own. Idempotent.
ALTER TABLE public.firm_team_members ADD COLUMN IF NOT EXISTS calendar_ics_url text;

CREATE OR REPLACE FUNCTION private.firm_member_calendar_link() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE u text := regexp_replace(trim(coalesce(NEW.calendar_ics_url, '')), '^webcal://', 'https://'); was text := '';
BEGIN
  IF TG_OP = 'UPDATE' THEN was := regexp_replace(trim(coalesce(OLD.calendar_ics_url, '')), '^webcal://', 'https://'); END IF;
  IF NEW.user_id IS NULL OR u !~ '^https://[^/\s]+\.[a-z]{2,}/' OR length(u) > 2000 THEN RETURN NEW; END IF;
  INSERT INTO calendar_links (user_id, busy_url) VALUES (NEW.user_id, u)
  ON CONFLICT (user_id) DO UPDATE SET busy_url = excluded.busy_url, busy_error = NULL, busy_synced_at = NULL, updated_at = now()
    WHERE calendar_links.busy_url IS NULL OR calendar_links.busy_url = was;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN RETURN NEW; -- never block saving a team member
END $$;
DROP TRIGGER IF EXISTS firm_member_calendar_link ON public.firm_team_members;
CREATE TRIGGER firm_member_calendar_link AFTER INSERT OR UPDATE OF user_id, calendar_ics_url ON public.firm_team_members
  FOR EACH ROW EXECUTE FUNCTION private.firm_member_calendar_link();
