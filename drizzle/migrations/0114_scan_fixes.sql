-- Deep scan fixes (Dec 28 2026, Claude). Three independent fixes; safe to re-run.

-- 1) Friday lead release timed out (Dec 26: 751 leads, 2-minute statement timeout). Each released lead's delete trigger
--    updates nl_lead_pool_firms by lead_id, which had no index. Add it, release in batches of 300, and run the job
--    hourly from 9 PM Friday to 12 AM Saturday Pacific (the gate keeps it to that window in winter and summer time).
create index if not exists nl_lead_pool_firms_lead_id_idx on public.nl_lead_pool_firms (lead_id) where lead_id is not null;

create or replace function public.nl_pool_release_untouched()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare ids uuid[]; local_now timestamp := now() at time zone 'America/Los_Angeles';
begin
  if not ((extract(isodow from local_now) = 5 and extract(hour from local_now) >= 21)
          or (extract(isodow from local_now) = 6 and extract(hour from local_now) < 1)) then return 0; end if;
  select coalesce(array_agg(x.lead_id), '{}') into ids from (
    select p.lead_id
      from nl_lead_pool_firms p join nl_bdr_leads l on l.id = p.lead_id
      where p.status = 'claimed' and l.pool_firm_id is not null and l.released_at is null
        and nl_workdays_between(p.claimed_at, now()) >= 10
        and not exists (select 1 from nl_lead_call_log g where g.lead_id = p.lead_id)
        and not exists (select 1 from bdr_call_outcomes o where o.lead_id = p.lead_id)
        and not exists (select 1 from nl_lead_texts x where x.lead_id = p.lead_id)
        and not public.nl_lead_has_other_channel_touch(p.lead_id)
        and coalesce(l.called, false) = false and coalesce(l.pipeline_stage, 'cold') = 'cold'
        and jsonb_array_length(coalesce(l.outcome_history, '[]'::jsonb)) = 0
      order by p.claimed_at
      limit 300) x;
  if coalesce(array_length(ids, 1), 0) = 0 then return 0; end if;
  delete from nl_bdr_leads where id = any(ids);
  return array_length(ids, 1);
end $function$;

select cron.schedule('nl-pool-release-untouched-friday', '0 4,5,6,7,8 * * 6', 'select public.nl_pool_release_untouched();');

-- 2) A firm's public booking form only made a prospect household: nobody was told and no salesperson got the lead.
--    Now it also goes through the firm's lead intake (assigns a salesperson, Do-Not-Call and duplicate checks, lands in
--    their Dialer), records when the person ticked the contact consent, and tells the firm's owner(s) in the app.
create or replace function public.firm_form_submit(p_slug text, p_name text, p_email text, p_phone text, p_answers jsonb)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare f public.firm_forms; hh uuid; sid uuid; agreed boolean;
begin
  select * into f from public.firm_forms where slug = p_slug and active;
  if f.id is null then raise exception 'Form not found'; end if;
  if coalesce(length(trim(p_name)), 0) = 0 or length(p_name) > 200 then raise exception 'Name is required'; end if;
  if length(coalesce(p_email,'')) > 200 or length(coalesce(p_phone,'')) > 40 then raise exception 'Invalid contact details'; end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 20000 then raise exception 'Invalid answers'; end if;
  if nullif(trim(p_email), '') is not null then
    select id into hh from public.firm_households where client_id = f.client_id and lower(primary_email) = lower(trim(p_email)) limit 1;
  end if;
  if hh is null then
    insert into public.firm_households (client_id, name, status, primary_email, primary_phone, source)
    values (f.client_id, trim(p_name), 'prospect', nullif(trim(p_email), ''), nullif(trim(p_phone), ''), f.kind || ' form')
    returning id into hh;
  end if;
  -- Consent: an answer whose question starts "I agree" and was ticked.
  select bool_or(coalesce((v->>'a')::text, '') = 'true') into agreed
    from jsonb_each(p_answers) e(k, v) where jsonb_typeof(v) = 'object' and coalesce(v->>'q', '') ~* '^\s*I agree';
  insert into public.firm_form_submissions (client_id, form_id, household_id, contact_name, email, phone, answers, agreed_at)
  values (f.client_id, f.id, hh, trim(p_name), nullif(trim(p_email), ''), nullif(trim(p_phone), ''), p_answers, case when agreed then now() end)
  returning id into sid;

  -- Booking requests reach a salesperson's Dialer. Never lose the submission if this part fails.
  if f.kind = 'booking' then
    begin
      perform public.firm_intake_add(f.client_id, null, 'form',
        jsonb_build_object('name', trim(p_name), 'email', nullif(trim(p_email), ''), 'phone', nullif(trim(p_phone), ''),
                           'vendor', 'Booking form', 'contact_basis', 'inquiry', 'hand_raised_at', now()),
        jsonb_build_object('form_submission_id', sid, 'answers', p_answers));
    exception when others then
      raise warning 'firm_form_submit intake: %', sqlerrm;
    end;
  end if;
  begin
    insert into public.notifications (client_id, recipient_user_id, type, title, message, linked_type, linked_id)
    select f.client_id, r.user_id, 'form_submission',
           case when f.kind = 'booking' then 'New booking request: ' else 'New form: ' end || trim(p_name),
           coalesce(f.title, 'Form') || ' · ' || coalesce(nullif(trim(p_email), ''), nullif(trim(p_phone), ''), ''),
           'firm_household', hh::text
      from public.user_roles r where r.client_id = f.client_id and r.role = 'client_owner';
  exception when others then
    raise warning 'firm_form_submit notify: %', sqlerrm;
  end;
  return sid;
end $function$;

-- 3) The testimonial checklist was forced on any post with "review" ("annual review", "review your contributions")
--    or "says/said". Match review-as-praise wording only, plus quoted praise. Mirrors src/lib/endorsementRules.ts.
create or replace function private.firm_endorsement_missing(p_kind text, p_content text, p_check jsonb)
 returns text[]
 language sql
 immutable
as $function$
  WITH f AS (
    SELECT coalesce(p_content, '') ~* '\m(rated|rating|ranked|ranking|award|best of|top [0-9]+|five[- ]star|5[- ]star|forbes|barron''?s|financial times)\M' AS rating,
           (p_kind = 'review'
             OR coalesce(p_content, '') ~* '\m(testimonials?|endorse\w*|client (story|stories|reviews?)|google reviews?|(our|their|client|customer|online|yelp|facebook|5[- ]star|five[- ]star) reviews?|left (us )?a review|reviews? (from|on) (google|yelp|facebook)|recommends? (us|him|her|them)|recommended (us|him|her|them))\M'
             OR coalesce(p_content, '') ~ '["“][^"”]{15,}["”]') AS testi,
           coalesce(p_content, '') ~* 'testimonial|review|endorse' AS named
  ), need AS (
    SELECT unnest(
      CASE WHEN f.testi AND NOT (p_kind <> 'review' AND f.rating AND NOT f.named)
        THEN ARRAY['client_status','compensation','conflicts','written_agreement','not_cherry_picked'] ELSE ARRAY[]::text[] END
      || CASE WHEN f.rating THEN ARRAY['rating_date','rating_provider','rating_paid','rating_fair'] ELSE ARRAY[]::text[] END) AS k
    FROM f
  )
  SELECT coalesce(array_agg(k), ARRAY[]::text[]) FROM need WHERE coalesce((p_check ->> k)::boolean, false) = false
$function$;
