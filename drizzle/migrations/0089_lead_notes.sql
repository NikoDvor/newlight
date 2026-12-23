-- Dec 23 2026 (Niko): one notes timeline per profile. Every note has a date, a source badge (AI · Call, AI · Meeting,
-- Manual with author, Voice, Loxo) and a category; AI notes are never edited (corrections are new notes under them),
-- and any note can be pinned. client_id null = NewLight's own leads (nl_bdr_leads), else the firm's (firm_nl_bdr_leads
-- or a firm_households profile). Loxo and in-app call notes write here with external_id so a re-sync never duplicates.
-- Idempotent.
CREATE TABLE IF NOT EXISTS public.lead_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid REFERENCES public.clients(id) ON DELETE CASCADE,
  lead_id uuid,                 -- nl_bdr_leads.id (client_id null) or firm_nl_bdr_leads.id
  household_id uuid,            -- firm_households.id (candidate or hiring-firm profile)
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'ai_call', 'ai_meeting', 'voice', 'loxo')),
  category text NOT NULL DEFAULT 'general',
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 20000),
  corrects uuid REFERENCES public.lead_notes(id) ON DELETE SET NULL,
  pinned boolean NOT NULL DEFAULT false,
  author uuid DEFAULT auth.uid(),
  author_name text,
  external_id text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lead_notes_target CHECK (lead_id IS NOT NULL OR household_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS lead_notes_lead_idx ON public.lead_notes (lead_id, occurred_at DESC) WHERE lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS lead_notes_household_idx ON public.lead_notes (household_id, occurred_at DESC) WHERE household_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS lead_notes_external_idx ON public.lead_notes (coalesce(client_id, '00000000-0000-0000-0000-000000000000'::uuid), source, external_id) WHERE external_id IS NOT NULL;

ALTER TABLE public.lead_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "lead notes read" ON public.lead_notes;
CREATE POLICY "lead notes read" ON public.lead_notes FOR SELECT USING (
  CASE WHEN client_id IS NULL
    THEN private.is_admin_or_operator((SELECT auth.uid())) OR EXISTS (SELECT 1 FROM public.nl_bdr_leads l WHERE l.id = lead_notes.lead_id AND l.user_id = (SELECT auth.uid()))
    ELSE (SELECT private.firm_all_access()) OR client_id = ANY ((SELECT private.firm_access_ids())::uuid[]) END);
DROP POLICY IF EXISTS "lead notes add" ON public.lead_notes;
CREATE POLICY "lead notes add" ON public.lead_notes FOR INSERT WITH CHECK (
  source IN ('manual', 'voice') AND author = (SELECT auth.uid()) AND
  CASE WHEN client_id IS NULL
    THEN private.is_admin_or_operator((SELECT auth.uid())) OR EXISTS (SELECT 1 FROM public.nl_bdr_leads l WHERE l.id = lead_notes.lead_id AND l.user_id = (SELECT auth.uid()))
    ELSE (SELECT private.firm_all_access()) OR client_id = ANY ((SELECT private.firm_access_ids())::uuid[]) END);
-- Pinning (and nothing else) is the only change allowed from the browser; AI notes' text never changes.
DROP POLICY IF EXISTS "lead notes pin" ON public.lead_notes;
CREATE POLICY "lead notes pin" ON public.lead_notes FOR UPDATE USING (
  CASE WHEN client_id IS NULL
    THEN private.is_admin_or_operator((SELECT auth.uid())) OR EXISTS (SELECT 1 FROM public.nl_bdr_leads l WHERE l.id = lead_notes.lead_id AND l.user_id = (SELECT auth.uid()))
    ELSE (SELECT private.firm_all_access()) OR client_id = ANY ((SELECT private.firm_access_ids())::uuid[]) END);
CREATE OR REPLACE FUNCTION public.lead_notes_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('request.jwt.claim.role', true) IN ('authenticated', 'anon') THEN
    IF NEW.body IS DISTINCT FROM OLD.body OR NEW.source IS DISTINCT FROM OLD.source OR NEW.occurred_at IS DISTINCT FROM OLD.occurred_at
       OR NEW.author IS DISTINCT FROM OLD.author OR NEW.lead_id IS DISTINCT FROM OLD.lead_id OR NEW.household_id IS DISTINCT FROM OLD.household_id
       OR NEW.client_id IS DISTINCT FROM OLD.client_id OR NEW.external_id IS DISTINCT FROM OLD.external_id THEN
      RAISE EXCEPTION 'Notes can only be pinned or re-categorized. Add a new note to correct one.';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lead_notes_guard ON public.lead_notes;
CREATE TRIGGER lead_notes_guard BEFORE UPDATE ON public.lead_notes FOR EACH ROW EXECUTE FUNCTION public.lead_notes_guard();
GRANT SELECT, INSERT, UPDATE ON public.lead_notes TO authenticated;
