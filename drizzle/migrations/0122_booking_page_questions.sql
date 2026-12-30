-- Dec 30 2026 (Niko): a firm's booking page (/meet/<slug>) asks the firm's own booking questions (firm_forms kind
-- 'booking'), and the answers are kept with the booked meeting's lead. Idempotent.

create or replace function public.get_public_firm_booking_form(_slug_or_id text)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
declare c record; f public.firm_forms;
begin
  select * into c from public.get_public_firm_calendar(_slug_or_id);
  if c.id is null then return null; end if;
  select * into f from public.firm_forms where client_id = c.client_id and kind = 'booking' and active order by updated_at desc nulls last limit 1;
  if f.id is null then return null; end if;
  return jsonb_build_object('title', f.title, 'intro', f.intro, 'fields', coalesce(f.fields, '[]'::jsonb));
end $$;
grant execute on function public.get_public_firm_booking_form(text) to anon, authenticated;

-- Answers for a meeting booked on that page a moment ago. Only once per meeting, only within 15 minutes of booking.
create or replace function public.firm_public_book_answers(_event_id uuid, _answers jsonb)
returns uuid
language plpgsql security definer set search_path to 'public'
as $$
declare e record; f public.firm_forms; a record; sid uuid; agreed boolean;
begin
  if _answers is null or jsonb_typeof(_answers) <> 'object' or length(_answers::text) > 20000 then raise exception 'Invalid answers'; end if;
  select * into e from public.firm_bdr_calendar_events where id = _event_id;
  if e.id is null or e.source <> 'booking_form' or e.created_at < now() - interval '15 minutes' then raise exception 'Booking not found'; end if;
  select * into f from public.firm_forms where client_id = e.client_id and kind = 'booking' and active order by updated_at desc nulls last limit 1;
  if f.id is null then return null; end if;
  if exists (select 1 from public.firm_form_submissions s where s.form_id = f.id and s.lead_id = e.lead_id and s.created_at > now() - interval '15 minutes') then raise exception 'Already saved'; end if;
  select name, email, phone into a from public.firm_bdr_meeting_attendees where event_id = e.id order by created_at limit 1;
  select bool_or(coalesce((v->>'a')::text, '') = 'true') into agreed
    from jsonb_each(_answers) x(k, v) where jsonb_typeof(v) = 'object' and coalesce(v->>'q', '') ~* '^\s*I agree';
  insert into public.firm_form_submissions (client_id, form_id, lead_id, contact_name, email, phone, answers, agreed_at, fill_method)
  values (e.client_id, f.id, e.lead_id, a.name, a.email, a.phone, _answers, case when agreed then now() end, 'booking_page')
  returning id into sid;
  return sid;
end $$;
grant execute on function public.firm_public_book_answers(uuid, jsonb) to anon, authenticated;
