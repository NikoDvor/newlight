-- Dec 30 2026 (Niko): recruiter forms and Won.
-- 1. Advisor-side form kinds: candidate_intake (Advisor intake) and candidate_onboarding (OK to share profile).
-- 2. A recruiter's hiring-firm lead is won only with agreement_signed AND payment_received ticked
--    (src/lib/firmCloseSteps.ts CLOSE_STEPS.recruiter — keep identical). Candidate leads (signal_lane 'candidate') skip it.
-- 3. The booking page's "I'm an advisor" path marks the booked lead as a candidate (signal_lane) when it has no lane yet.
ALTER TABLE public.firm_forms DROP CONSTRAINT IF EXISTS firm_forms_kind_check;
ALTER TABLE public.firm_forms ADD CONSTRAINT firm_forms_kind_check
  CHECK (kind = ANY (ARRAY['booking','discovery','onboarding','soa','candidate_intake','candidate_onboarding']));

CREATE OR REPLACE FUNCTION private.firm_close_missing(p_type text, p_rec jsonb, p_product text)
 RETURNS text[] LANGUAGE sql IMMUTABLE AS $function$
  WITH need AS (
    SELECT unnest(CASE p_type
      WHEN 'ria' THEN ARRAY['crs_delivered','adv_delivered','agreement_signed','accounts_transferred']
      WHEN 'advisor' THEN ARRAY['crs_delivered','regbi_record','trusted_contact','account_opened','funded']
      WHEN 'hybrid' THEN ARRAY['crs_delivered','capacity_disclosed','agreement_signed','regbi_record','trusted_contact','account_opened','funded']
      WHEN 'insurance' THEN ARRAY['quote','application','underwriting','issued','delivered']
      WHEN 'recruiter' THEN CASE WHEN p_product = 'candidate' THEN ARRAY[]::text[] ELSE ARRAY['agreement_signed','payment_received'] END
      ELSE ARRAY[]::text[] END
      || CASE
        WHEN p_type IN ('insurance','hybrid') AND p_product = 'medicare' THEN ARRAY['soa_signed','tpmo_disclaimer']
        WHEN p_type IN ('insurance','hybrid','advisor') AND p_product = 'annuity' THEN ARRAY['best_interest_record']
        ELSE ARRAY[]::text[] END) AS k
  )
  SELECT coalesce(array_agg(k), ARRAY[]::text[]) FROM need WHERE coalesce(p_rec -> k ->> 'at', '') = ''
$function$;

CREATE OR REPLACE FUNCTION private.firm_close_guard()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE t text; miss text[];
BEGIN
  IF NEW.pipeline_stage IS DISTINCT FROM 'won' OR OLD.pipeline_stage = 'won' THEN RETURN NEW; END IF;
  IF coalesce(auth.role(), '') = 'service_role' THEN RETURN NEW; END IF;
  SELECT k.firm_type INTO t FROM clients k WHERE k.id = NEW.client_id;
  miss := private.firm_close_missing(t, NEW.close_record,
    CASE WHEN t = 'recruiter' AND NEW.signal_lane = 'candidate' THEN 'candidate' ELSE NEW.close_product END);
  IF array_length(miss, 1) > 0 THEN
    RAISE EXCEPTION 'Close records missing before won: %', array_to_string(miss, ', ');
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.firm_public_book_answers(_event_id uuid, _answers jsonb)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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
  if _answers -> '_aud' ->> 'k' = 'candidate' and e.lead_id is not null then
    update public.firm_nl_bdr_leads set signal_lane = 'candidate' where id = e.lead_id and signal_lane is null;
  end if;
  return sid;
end $function$;
