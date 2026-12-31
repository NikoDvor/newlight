-- Dec 31 2026 (Niko): training guide setup + objections bank.
-- firm_training_items.meta holds extra facts per item: for kind 'objection' { side: 'firm'|'advisor', scenario?: key }.
ALTER TABLE public.firm_training_items ADD COLUMN IF NOT EXISTS meta jsonb NOT NULL DEFAULT '{}'::jsonb;

-- The guide's progress lives in firm_templates (kind 'training_guide': { steps: {...}, reviewed: [ids], ready_at, ready_by }).
-- Marking it ready ticks the "Set up your team's training guide" to-do (nl_todos.notes = 'guide:training') for the firm's people.
CREATE OR REPLACE FUNCTION private.firm_training_guide_ready() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.kind = 'training_guide' AND coalesce(NEW.content->>'ready_at', '') <> ''
     AND (TG_OP = 'INSERT' OR coalesce(OLD.content->>'ready_at', '') = '') THEN
    UPDATE nl_todos SET done_at = now(), updated_at = now()
     WHERE done_at IS NULL AND notes = 'guide:training'
       AND user_id IN (SELECT user_id FROM firm_team_members WHERE client_id = NEW.client_id AND user_id IS NOT NULL);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zz_firm_training_guide_ready ON public.firm_templates;
CREATE TRIGGER zz_firm_training_guide_ready AFTER INSERT OR UPDATE OF content ON public.firm_templates
  FOR EACH ROW EXECUTE FUNCTION private.firm_training_guide_ready();

-- Objections live in the same table as kind 'objection'.
ALTER TABLE public.firm_training_items DROP CONSTRAINT IF EXISTS firm_training_items_kind_check;
ALTER TABLE public.firm_training_items ADD CONSTRAINT firm_training_items_kind_check CHECK (kind = ANY (ARRAY['process','script','rule','video','quiz','objection']));
ALTER TABLE public.firm_templates DROP CONSTRAINT IF EXISTS firm_templates_kind_check;
ALTER TABLE public.firm_templates ADD CONSTRAINT firm_templates_kind_check CHECK (kind = ANY (ARRAY['pipeline_stages','booking_questions','meeting_types','meeting_agendas','objections','scripts','playbook','call_script','training_guide']));
