-- Firm sales playbook (Dec 15 2026): allow kind 'playbook' in firm_templates (one jsonb object per firm).
alter table public.firm_templates drop constraint if exists firm_templates_kind_check;
alter table public.firm_templates add constraint firm_templates_kind_check
  check (kind in ('pipeline_stages','booking_questions','meeting_types','meeting_agendas','objections','scripts','playbook'));
