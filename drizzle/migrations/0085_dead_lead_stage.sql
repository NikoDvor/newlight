-- Dec 23 2026 (Niko): a dead lead remembers the stage it died at (cold / warm / hot), why, when, and how many meetings it had.
-- App-wide: NewLight's leads (nl_bdr_leads) and every sub-account's leads (firm_nl_bdr_leads), Mike's recruiter account included.
-- Additive only; nl_lead_sales_state (pool release) is unchanged. Idempotent.

ALTER TABLE public.nl_bdr_leads ADD COLUMN IF NOT EXISTS dead_at timestamptz;
ALTER TABLE public.nl_bdr_leads ADD COLUMN IF NOT EXISTS dead_stage text;
ALTER TABLE public.nl_bdr_leads ADD COLUMN IF NOT EXISTS dead_reason text;
ALTER TABLE public.nl_bdr_leads ADD COLUMN IF NOT EXISTS dead_meetings integer;
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS dead_at timestamptz;
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS dead_stage text;
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS dead_reason text;
ALTER TABLE public.firm_nl_bdr_leads ADD COLUMN IF NOT EXISTS dead_meetings integer;

-- Same list as DEAD_LABELS in src/components/leadorg/touches.ts (keep in step).
CREATE OR REPLACE FUNCTION public.nl_is_dead_label(_label text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  select lower(trim(coalesce(_label, ''))) = any (array[
    'lost', 'not interested', 'wasn''t interested — firm no', 'didn''t see the value', 'don''t see the value',
    'already has a marketing company', 'already have someone', 'in-house team', 'business closed',
    'bad number / no answer', 'wrong contact — not decision maker',
    'not hiring', 'already use a recruiter', 'hire in-house', 'fee too high'])
  or lower(coalesce(_label, '')) like 'lost at %'
$$;

CREATE OR REPLACE FUNCTION public.nl_lead_stamp_dead()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  is_dead boolean;
  prev text;
  n int;
BEGIN
  IF coalesce(NEW.pipeline_stage, '') = 'won' OR NEW.status = 'closed_won' THEN
    NEW.dead_at := NULL; NEW.dead_stage := NULL; NEW.dead_reason := NULL; NEW.dead_meetings := NULL;
    RETURN NEW;
  END IF;
  -- A move up to Warm/Hot (a meeting booked, Form 2 done) revives a lead whose last outcome was a dead one.
  IF TG_OP = 'UPDATE' AND NEW.pipeline_stage IN ('warm', 'hot') AND OLD.pipeline_stage IS DISTINCT FROM NEW.pipeline_stage
     AND NEW.closed_out_at IS NULL AND (public.nl_is_dead_label(NEW.status) OR NEW.status = 'closed_lost') THEN
    NEW.status := CASE WHEN TG_TABLE_NAME = 'firm_nl_bdr_leads' THEN 'Booked' ELSE 'appointment_booked' END;
  END IF;
  is_dead := NEW.closed_out_at IS NOT NULL OR NEW.status = 'closed_lost'
             OR coalesce(NEW.pipeline_stage, '') = 'lost' OR public.nl_is_dead_label(NEW.status);
  IF NOT is_dead THEN
    -- revived (or never dead): clear the stamp
    IF NEW.dead_at IS NOT NULL THEN
      NEW.dead_at := NULL; NEW.dead_stage := NULL; NEW.dead_reason := NULL; NEW.dead_meetings := NULL;
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.dead_at IS NOT NULL THEN RETURN NEW; END IF;  -- already stamped: keep the stage it died at
  prev := CASE WHEN TG_OP = 'UPDATE' THEN OLD.pipeline_stage ELSE NEW.pipeline_stage END;
  IF prev NOT IN ('cold', 'warm', 'hot') THEN
    prev := coalesce(nullif(NEW.unattended_return_stage, ''), 'cold');
    IF prev NOT IN ('cold', 'warm', 'hot') THEN prev := 'cold'; END IF;
  END IF;
  IF TG_TABLE_NAME = 'firm_nl_bdr_leads' THEN
    SELECT count(*) INTO n FROM firm_bdr_calendar_events ev
     WHERE ev.lead_id = NEW.id AND ev.meeting_kind IS NOT NULL AND coalesce(ev.source, '') <> 'dialer'
       AND coalesce(ev.attendance, 'pending') NOT IN ('cancelled', 'rescheduled');
  ELSE
    SELECT count(*) INTO n FROM bdr_calendar_events ev
     WHERE ev.lead_id = NEW.id AND ev.meeting_kind IS NOT NULL AND coalesce(ev.source, '') <> 'dialer'
       AND coalesce(ev.attendance, 'pending') NOT IN ('cancelled', 'rescheduled');
  END IF;
  NEW.dead_at := now();
  NEW.dead_stage := prev;
  NEW.dead_reason := coalesce(nullif(NEW.closed_out_reason, ''), CASE WHEN NEW.status IN ('closed_lost') THEN 'Lost' ELSE NEW.status END, 'Lost');
  NEW.dead_meetings := n;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS nl_lead_stamp_dead ON public.nl_bdr_leads;
CREATE TRIGGER nl_lead_stamp_dead BEFORE INSERT OR UPDATE ON public.nl_bdr_leads
  FOR EACH ROW EXECUTE FUNCTION public.nl_lead_stamp_dead();
DROP TRIGGER IF EXISTS nl_lead_stamp_dead ON public.firm_nl_bdr_leads;
CREATE TRIGGER nl_lead_stamp_dead BEFORE INSERT OR UPDATE ON public.firm_nl_bdr_leads
  FOR EACH ROW EXECUTE FUNCTION public.nl_lead_stamp_dead();

-- Backfill leads that are already dead. Their old stage wasn't kept, so: a lead still on warm/hot keeps it;
-- a 'lost' lead counts as warm if it ever had a meeting, otherwise cold.
UPDATE public.nl_bdr_leads l SET
  dead_at = coalesce(l.closed_out_at, l.updated_at, now()),
  dead_stage = CASE WHEN l.pipeline_stage IN ('cold','warm','hot') THEN l.pipeline_stage
                    WHEN EXISTS (SELECT 1 FROM bdr_calendar_events ev WHERE ev.lead_id = l.id AND ev.meeting_kind IS NOT NULL) THEN 'warm' ELSE 'cold' END,
  dead_reason = coalesce(nullif(l.closed_out_reason, ''), CASE WHEN l.status = 'closed_lost' THEN 'Lost' ELSE l.status END),
  dead_meetings = (SELECT count(*) FROM bdr_calendar_events ev WHERE ev.lead_id = l.id AND ev.meeting_kind IS NOT NULL AND coalesce(ev.source,'') <> 'dialer' AND coalesce(ev.attendance,'pending') NOT IN ('cancelled','rescheduled'))
WHERE l.dead_at IS NULL AND coalesce(l.pipeline_stage,'') <> 'won'
  AND (l.closed_out_at IS NOT NULL OR l.status = 'closed_lost' OR l.pipeline_stage = 'lost' OR public.nl_is_dead_label(l.status));
UPDATE public.firm_nl_bdr_leads l SET
  dead_at = coalesce(l.closed_out_at, l.updated_at, now()),
  dead_stage = CASE WHEN l.pipeline_stage IN ('cold','warm','hot') THEN l.pipeline_stage
                    WHEN EXISTS (SELECT 1 FROM firm_bdr_calendar_events ev WHERE ev.lead_id = l.id AND ev.meeting_kind IS NOT NULL) THEN 'warm' ELSE 'cold' END,
  dead_reason = coalesce(nullif(l.closed_out_reason, ''), CASE WHEN l.status = 'closed_lost' THEN 'Lost' ELSE l.status END),
  dead_meetings = (SELECT count(*) FROM firm_bdr_calendar_events ev WHERE ev.lead_id = l.id AND ev.meeting_kind IS NOT NULL AND coalesce(ev.source,'') <> 'dialer' AND coalesce(ev.attendance,'pending') NOT IN ('cancelled','rescheduled'))
WHERE l.dead_at IS NULL AND coalesce(l.pipeline_stage,'') <> 'won'
  AND (l.closed_out_at IS NOT NULL OR l.status = 'closed_lost' OR l.pipeline_stage = 'lost' OR public.nl_is_dead_label(l.status));
