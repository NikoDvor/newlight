-- Dec 31 2026 audit: firm users must not read NewLight's own deal rows (billing reads go through nl-billing).
DROP POLICY IF EXISTS "Client users read own provisioned crm_deals" ON public.crm_deals;
-- The firm's own Dialer buttons (Training → Call buttons).
ALTER TABLE public.firm_templates DROP CONSTRAINT IF EXISTS firm_templates_kind_check;
ALTER TABLE public.firm_templates ADD CONSTRAINT firm_templates_kind_check CHECK (kind = ANY (ARRAY['pipeline_stages','booking_questions','meeting_types','meeting_agendas','objections','scripts','playbook','call_script','training_guide','call_outcomes']));
