-- Dec 30 2026 (Niko): a firm's own call script, written in the app (Dialer → Script → Edit script).
-- firm_templates kind 'call_script', content = { main: [], outbound: [], inbound: [], questions: [], objections: [], voicemail: [] }
-- (lines per tab; an empty tab falls back to the starter lines in src/lib/firmScripts.ts).
ALTER TABLE public.firm_templates DROP CONSTRAINT IF EXISTS firm_templates_kind_check;
ALTER TABLE public.firm_templates ADD CONSTRAINT firm_templates_kind_check
  CHECK (kind = ANY (ARRAY['pipeline_stages','booking_questions','meeting_types','meeting_agendas','objections','scripts','playbook','call_script']));
