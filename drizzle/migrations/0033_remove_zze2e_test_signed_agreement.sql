alter table public.document_envelopes disable trigger guard_signed_envelopes;
alter table public.document_envelope_items disable trigger guard_signed_items;
alter table public.document_envelope_signatures disable trigger guard_signed_sigs;
delete from public.document_envelope_signatures where envelope_id = 'ea63dace-9635-438c-b25c-c304feaade27';
delete from public.document_envelope_items where envelope_id = 'ea63dace-9635-438c-b25c-c304feaade27';
delete from public.document_envelopes where id = 'ea63dace-9635-438c-b25c-c304feaade27' and title ilike '%ZZE2E%';
alter table public.document_envelopes enable trigger guard_signed_envelopes;
alter table public.document_envelope_items enable trigger guard_signed_items;
alter table public.document_envelope_signatures enable trigger guard_signed_sigs;