-- ===== 1. Names of removed salesmen (so old meetings still show who held them) =====
CREATE TABLE IF NOT EXISTS public.nl_removed_salesmen (
  user_id uuid PRIMARY KEY,
  full_name text,
  email text,
  removed_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.nl_removed_salesmen TO authenticated;
GRANT ALL ON public.nl_removed_salesmen TO service_role;
ALTER TABLE public.nl_removed_salesmen ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read removed salesmen" ON public.nl_removed_salesmen FOR SELECT TO authenticated
  USING ((select private.is_admin_or_operator((select auth.uid()))));

-- ===== 2. A released lead no longer holds its phone numbers =====
CREATE INDEX IF NOT EXISTS nl_bdr_leads_pool_firm_idx ON public.nl_bdr_leads (pool_firm_id) WHERE pool_firm_id IS NOT NULL;
DROP INDEX IF EXISTS public.nl_bdr_leads_phone_normalized_uniq;
CREATE UNIQUE INDEX nl_bdr_leads_phone_normalized_uniq ON public.nl_bdr_leads (phone_normalized)
  WHERE phone_normalized IS NOT NULL AND length(phone_normalized) = 10 AND released_at IS NULL;
DROP INDEX IF EXISTS public.nl_bdr_leads_front_desk_phone_normalized_uniq;
CREATE UNIQUE INDEX nl_bdr_leads_front_desk_phone_normalized_uniq ON public.nl_bdr_leads (front_desk_phone_normalized)
  WHERE front_desk_phone_normalized IS NOT NULL AND length(front_desk_phone_normalized) = 10 AND released_at IS NULL;
DROP INDEX IF EXISTS public.nl_bdr_leads_owner_direct_phone_normalized_uniq;
CREATE UNIQUE INDEX nl_bdr_leads_owner_direct_phone_normalized_uniq ON public.nl_bdr_leads (owner_direct_phone_normalized)
  WHERE owner_direct_phone_normalized IS NOT NULL AND length(owner_direct_phone_normalized) = 10 AND released_at IS NULL;

-- ===== 3. Helpers =====
-- Anything worth keeping on this lead?
CREATE OR REPLACE FUNCTION public.nl_lead_has_history(_lead uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  select exists (select 1 from nl_bdr_leads l where l.id = _lead and (
            coalesce(l.called, false) or l.dialed_at is not null or l.crm_deal_id is not null
            or coalesce(l.pipeline_stage, 'cold') <> 'cold'
            or jsonb_array_length(coalesce(l.outcome_history, '[]'::jsonb)) > 0
            or nullif(trim(coalesce(l.customer_notes, '')), '') is not null))
      or exists (select 1 from nl_lead_call_log g where g.lead_id = _lead)
      or exists (select 1 from nl_bdr_dial_log d where d.lead_id = _lead)
      or exists (select 1 from bdr_call_outcomes o where o.lead_id = _lead)
      or exists (select 1 from nl_bdr_objections o where o.lead_id = _lead)
      or exists (select 1 from close_prep_links c where c.lead_id = _lead)
      or exists (select 1 from nl_discovery_numbers n where n.lead_id = _lead)
      or exists (select 1 from nl_meeting_recordings r where r.lead_id = _lead)
      or public.nl_lead_has_other_channel_touch(_lead)
$$;
REVOKE EXECUTE ON FUNCTION public.nl_lead_has_history(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nl_lead_has_history(uuid) TO service_role;

-- Where a lead stands for the pool: won (out for good), active (in progress), dead (met, then no-show / expired / lost), none (never met).
CREATE OR REPLACE FUNCTION public.nl_lead_sales_state(_lead uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  select case
    when l.pipeline_stage = 'won'
      or exists (select 1 from crm_deals d where d.id = l.crm_deal_id
                 and (d.paid_signed_at is not null or d.status = 'won' or d.pay_sign_status = 'paid_signed'))
      or exists (select 1 from bdr_call_outcomes o where o.lead_id = l.id and o.outcome = 'Won') then 'won'
    when not exists (select 1 from bdr_calendar_events ev where ev.lead_id = l.id and ev.meeting_kind in ('discovery','closing','onboarding'))
      then case when l.released_at is null and l.pipeline_stage in ('warm','hot') then 'active' else 'none' end
    when l.released_at is not null then 'dead'
    when exists (select 1 from bdr_calendar_events ev where ev.lead_id = l.id and ev.meeting_kind is not null
                 and ev.starts_at > now() and coalesce(ev.attendance, 'pending') not in ('cancelled','rescheduled')) then 'active'
    when l.status = 'closed_lost' or coalesce(l.pipeline_stage, 'cold') in ('lost','expired_no_close_prep','cold')
      or exists (select 1 from crm_deals d where d.id = l.crm_deal_id and d.status = 'lost') then 'dead'
    else 'active' end
  from nl_bdr_leads l where l.id = _lead
$$;
REVOKE EXECUTE ON FUNCTION public.nl_lead_sales_state(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nl_lead_sales_state(uuid) TO service_role;

-- ===== 4. Removing a lead keeps its history =====
CREATE OR REPLACE FUNCTION public.nl_bdr_lead_keep_history()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare st text; keep boolean;
begin
  -- Client workspaces' own lead lists are not part of this.
  if old.client_id is not null and old.client_id <> '00000000-0000-0000-0000-0000000000ff' then return old; end if;
  -- Test clean-up only: a real purge has to be asked for explicitly in the same transaction.
  if coalesce(current_setting('nl.allow_lead_purge', true), '') = 'on' then return old; end if;

  st := public.nl_lead_sales_state(old.id);
  keep := old.released_at is not null or public.nl_lead_has_history(old.id);

  -- The pool firm follows: won stays out, a firm that was met rests 90 days, a resting firm keeps resting, anything else reopens.
  if old.pool_firm_id is not null then
    update nl_lead_pool_firms p set
      status = case when st = 'won' then 'converted' when st = 'dead' then 'cooldown' when p.status = 'cooldown' then 'cooldown' else 'available' end,
      cooldown_until = case when st = 'won' then p.cooldown_until
                            when st = 'dead' then greatest(coalesce(p.cooldown_until, now()), now() + interval '90 days')
                            when p.status = 'cooldown' then p.cooldown_until else null end,
      rested_at = case when st = 'dead' then coalesce(p.rested_at, now()) else p.rested_at end,
      rest_reason = case when st = 'dead' then coalesce(p.rest_reason, 'Met before') else p.rest_reason end,
      previous_owner_ids = case when st = 'won' or p.owner_rep_id is null or p.owner_rep_id = any(p.previous_owner_ids)
                                then p.previous_owner_ids else array_append(p.previous_owner_ids, p.owner_rep_id) end,
      owner_rep_id = case when st = 'won' then p.owner_rep_id else null end,
      lead_id = case when st = 'won' then p.lead_id else null end,
      claimed_at = case when st = 'won' then p.claimed_at else null end,
      updated_at = now()
    where p.lead_id = old.id and p.status in ('claimed','cooldown','converted');
  end if;

  if not keep then return old; end if;        -- never touched: nothing to lose, really remove it
  if old.released_at is not null then return null; end if;  -- already kept as history

  update nl_bdr_leads set
    released_at = now(),
    closed_out_at = coalesce(closed_out_at, now()),
    closed_out_reason = coalesce(closed_out_reason, 'Released to the pool'),
    callback_at = null,
    outcome_history = coalesce(outcome_history, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
      'label', 'Released — history kept', 'timestamp', now()))
  where id = old.id;

  -- Meetings still ahead are cancelled; past meetings keep their real result.
  update bdr_calendar_events set attendance = 'cancelled', updated_at = now()
   where lead_id = old.id and meeting_kind is not null and starts_at > now() and coalesce(attendance, 'pending') = 'pending';

  -- The deal is kept; an open one is closed as lost.
  if old.crm_deal_id is not null and st <> 'won' then
    update crm_deals set status = 'lost', lost_at = coalesce(lost_at, now()), lost_reason = coalesce(lost_reason, 'other')
     where id = old.crm_deal_id and coalesce(status, '') not in ('won', 'lost') and paid_signed_at is null;
  end if;

  -- Text / LinkedIn copy: untouched rows go, touched rows stay as history but leave the active lists.
  begin
    delete from nl_text_leads t where t.lead_id = old.id and t.pool_firm_id is not null and nl_text_lead_untouched(t);
    update nl_text_leads t set released_at = coalesce(t.released_at, now()) where t.lead_id = old.id and t.released_at is null;
  exception when others then
    raise warning 'nl_bdr_lead_keep_history text copy: %', sqlerrm;
  end;
  return null;  -- the row stays
end $$;

DROP TRIGGER IF EXISTS nl_bdr_lead_delete_keep ON public.nl_bdr_leads;
-- Name sorts after nl_bdr_lead_delete_guard so the contract check still runs first.
CREATE TRIGGER nl_bdr_lead_delete_keep BEFORE DELETE ON public.nl_bdr_leads
  FOR EACH ROW EXECUTE FUNCTION public.nl_bdr_lead_keep_history();

-- The old clean-up cancelled every meeting (even held ones) and removed dial entries. It now only cancels what is still ahead.
CREATE OR REPLACE FUNCTION public.nl_lead_delete_cleanup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
begin
  update bdr_calendar_events set attendance = 'cancelled', updated_at = now()
   where lead_id = old.id and meeting_kind is not null and starts_at > now() and coalesce(attendance, 'pending') = 'pending';
  return old;
end $$;

-- ===== 5. Salesmen do not see released leads; admins do =====
ALTER POLICY admin_owned_leads ON public.nl_bdr_leads
  USING ((client_id IS NULL) AND private.is_newlight_staff(auth.uid())
         AND (((auth.uid() = user_id) AND released_at IS NULL) OR private.is_admin_or_operator(auth.uid())))
  WITH CHECK ((client_id IS NULL) AND private.is_newlight_staff(auth.uid())
         AND ((auth.uid() = user_id) OR private.is_admin_or_operator(auth.uid())));
ALTER POLICY tenant_select_leads ON public.nl_bdr_leads
  USING (user_can_access_client(auth.uid(), client_id)
         AND ((client_id <> '00000000-0000-0000-0000-0000000000ff'::uuid) OR (auth.uid() = user_id) OR private.is_admin_or_operator(auth.uid()))
         AND (released_at IS NULL OR private.is_admin_or_operator(auth.uid())));
ALTER POLICY tenant_update_leads ON public.nl_bdr_leads
  USING (user_can_access_client(auth.uid(), client_id) AND ((auth.uid() = user_id) OR private.is_admin_or_operator(auth.uid()))
         AND (released_at IS NULL OR private.is_admin_or_operator(auth.uid())));
ALTER POLICY tenant_delete_leads ON public.nl_bdr_leads
  USING (user_can_access_client(auth.uid(), client_id) AND ((auth.uid() = user_id) OR private.is_admin_or_operator(auth.uid()))
         AND (released_at IS NULL OR private.is_admin_or_operator(auth.uid())));

-- ===== 6. Duplicate checks ignore released leads =====
CREATE OR REPLACE FUNCTION public.check_lead_claimed(_phone text, _website text)
 RETURNS TABLE(claimed boolean, claimed_by_self boolean, claimed_by_name text)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  p text := public.normalize_phone_last10(_phone);
  w text := public.normalize_website_host(_website);
  owner uuid;
  caller uuid := auth.uid();
  is_priv boolean := private.is_admin_or_operator(caller);
  owner_name text;
BEGIN
  IF p IS NULL AND w IS NULL THEN
    RETURN QUERY SELECT false, false, NULL::text; RETURN;
  END IF;
  SELECT l.user_id INTO owner
  FROM public.nl_bdr_leads l
  WHERE l.released_at IS NULL
    AND ((p IS NOT NULL AND (l.phone_normalized = p OR l.front_desk_phone_normalized = p OR l.owner_direct_phone_normalized = p))
      OR (p IS NULL AND w IS NOT NULL AND l.website_host = w))
  ORDER BY l.created_at ASC
  LIMIT 1;
  IF owner IS NULL THEN
    RETURN QUERY SELECT false, false, NULL::text; RETURN;
  END IF;
  IF owner = caller THEN
    RETURN QUERY SELECT true, true, 'You'::text; RETURN;
  END IF;
  IF is_priv THEN
    SELECT COALESCE(
      (SELECT ep.full_name FROM public.employee_profiles ep WHERE ep.user_id = owner LIMIT 1),
      (SELECT wu.full_name FROM public.workspace_users wu WHERE wu.user_id = owner LIMIT 1),
      'another rep'
    ) INTO owner_name;
    RETURN QUERY SELECT true, false, owner_name; RETURN;
  END IF;
  RETURN QUERY SELECT true, false, 'another rep'::text;
END $function$;

CREATE OR REPLACE FUNCTION public.list_lead_conflicts(_lead_ids uuid[])
 RETURNS TABLE(lead_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT me.id
  FROM public.nl_bdr_leads me
  WHERE me.id = ANY(_lead_ids) AND me.user_id = auth.uid()
    AND me.phone_normalized IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.nl_bdr_leads other
      WHERE other.phone_normalized = me.phone_normalized
        AND other.user_id <> me.user_id
        AND other.released_at IS NULL
    );
$function$;

-- ===== 7. Reassign / salesman removal leave released history where it is =====
CREATE OR REPLACE FUNCTION public.admin_reassign_leads(_lead_ids uuid[], _new_user uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare n int;
begin
  if not private.is_admin_or_operator(auth.uid()) then raise exception 'not authorized' using errcode = '42501'; end if;
  if _new_user is null then raise exception 'Pick a salesman'; end if;
  -- The old rep's untouched Text/LinkedIn leads for these firms go back to the pool; touched ones stay with their history.
  delete from nl_text_leads t
   where t.contact_id is not null and t.text_status = 'new' and t.li_status = 'new' and t.result is null and t.outcome is null and t.lead_id is null
     and t.rep_user_id is distinct from _new_user
     and t.pool_firm_id in (select l.pool_firm_id from nl_bdr_leads l where l.id = any(_lead_ids) and l.pool_firm_id is not null and l.released_at is null)
     and not exists (select 1 from nl_text_sends s where s.text_lead_id = t.id);
  -- Released leads are history: they stay with the salesman who worked them.
  update nl_bdr_leads set user_id = _new_user, updated_at = now()
   where id = any(_lead_ids) and user_id is distinct from _new_user and released_at is null;
  get diagnostics n = row_count;
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.nl_release_rep_assets(p_rep uuid, p_to uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare released int := 0; moved int := 0; deals int := 0; firms int := 0; ids uuid[];
begin
  -- Remember the name so old meetings and statistics still say who it was.
  insert into nl_removed_salesmen (user_id, full_name, email)
  select p_rep, ep.full_name, ep.email from employee_profiles ep where ep.user_id = p_rep limit 1
  on conflict (user_id) do update set full_name = coalesce(excluded.full_name, nl_removed_salesmen.full_name),
     email = coalesce(excluded.email, nl_removed_salesmen.email), removed_at = now();

  select coalesce(array_agg(id), '{}') into ids from nl_bdr_leads
   where user_id = p_rep and released_at is null and pool_firm_id is not null and coalesce(called, false) = false
     and crm_deal_id is null and callback_at is null and coalesce(pipeline_stage, 'cold') = 'cold';
  if array_length(ids, 1) > 0 then
    -- The keep-history trigger reopens (or rests) each firm and keeps any lead that has history.
    delete from nl_bdr_leads where id = any(ids);
    released := array_length(ids, 1);
  end if;
  if p_to is not null then
    update crm_deals set assigned_user = p_to where assigned_user = p_rep and (client_id is null or client_id = '00000000-0000-0000-0000-0000000000ff');
    get diagnostics deals = row_count;
    update nl_lead_pool_firms set owner_rep_id = p_to where owner_rep_id = p_rep;
    get diagnostics firms = row_count;
    update nl_bdr_leads set user_id = p_to where user_id = p_rep and released_at is null;
    get diagnostics moved = row_count;
  end if;
  return jsonb_build_object('released_to_pool', released, 'leads_reassigned', moved, 'deals_reassigned', deals, 'firms_reassigned', firms,
    'leads_left', (select count(*) from nl_bdr_leads where user_id = p_rep and released_at is null));
end $function$;

-- ===== 8. Friday release: same rule, firms handled by the keep-history trigger =====
CREATE OR REPLACE FUNCTION public.nl_pool_release_untouched()
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare ids uuid[]; local_now timestamp := now() at time zone 'America/Los_Angeles';
begin
  if extract(hour from local_now) <> 21 or extract(isodow from local_now) <> 5 then return 0; end if;
  select coalesce(array_agg(p.lead_id), '{}') into ids
    from nl_lead_pool_firms p join nl_bdr_leads l on l.id = p.lead_id
    where p.status = 'claimed' and l.pool_firm_id is not null and l.released_at is null
      and nl_workdays_between(p.claimed_at, now()) >= 10
      and not exists (select 1 from nl_lead_call_log g where g.lead_id = p.lead_id)
      and not exists (select 1 from bdr_call_outcomes o where o.lead_id = p.lead_id)
      and not exists (select 1 from nl_email_leads e where e.lead_id = p.lead_id and e.status <> 'new')
      and not exists (select 1 from nl_lead_texts x where x.lead_id = p.lead_id)
      and not public.nl_lead_has_other_channel_touch(p.lead_id)
      and coalesce(l.called, false) = false and coalesce(l.pipeline_stage, 'cold') = 'cold'
      and jsonb_array_length(coalesce(l.outcome_history, '[]'::jsonb)) = 0;
  if coalesce(array_length(ids, 1), 0) = 0 then return 0; end if;
  delete from nl_bdr_leads where id = any(ids);
  return array_length(ids, 1);
end $function$;

-- ===== 9. Daily recycle =====
CREATE OR REPLACE FUNCTION public.nl_pool_recycle()
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare a int := 0; b int; c int; d int; e int; m int; done_firms uuid[]; done_leads uuid[];
begin
  -- 1. Won, or still in progress (warm/hot, a meeting ahead) -> out of the pool. Won is for good.
  update nl_lead_pool_firms p set status='converted', updated_at=now(), cooldown_until = null,
    reactivated_at = case when coalesce(p.recycle_count,0) > 0 then now() else p.reactivated_at end
  from nl_bdr_leads l where l.id=p.lead_id and p.status in ('claimed','cooldown')
    and public.nl_lead_sales_state(l.id) in ('won','active');
  get diagnostics c = row_count;

  -- 1b. Met, but it ended in a no-show, expiry or a loss -> NOT converted forever: rest 90 days, then back to the pool.
  update nl_lead_pool_firms p set status='cooldown', cooldown_until = now() + interval '90 days', updated_at=now(),
    rested_at = now(),
    rest_reason = coalesce(
      (select 'Met before — lost: ' || coalesce(mo.primary_lost_reason, 'no reason') from bdr_meeting_outcomes mo
         where mo.lead_id=l.id and mo.result='lost' order by mo.logged_at desc limit 1),
      case when l.pipeline_stage = 'expired_no_close_prep' then 'Met before — expired' end,
      (select 'Met before — no-show' from bdr_calendar_events ev where ev.lead_id=l.id and ev.meeting_kind is not null
         and ev.attendance='no_show' limit 1),
      'Met before')
  from nl_bdr_leads l where l.id=p.lead_id and p.status in ('claimed','converted')
    and public.nl_lead_sales_state(l.id) = 'dead';
  get diagnostics m = row_count;

  -- 3. Business closed -> permanently out
  update nl_lead_pool_firms p set status='disqualified', updated_at=now()
  from nl_bdr_leads l where l.id=p.lead_id and p.status='claimed'
    and (l.outcome_history->-1->>'label') = 'Business Closed';

  -- 4. Every number at the firm is do-not-call -> permanently out
  update nl_lead_pool_firms p set status='dnc', updated_at=now()
  where p.status='claimed'
    and (p.main_phone is null or exists(select 1 from nl_dnc_numbers n where n.phone_normalized=nl_phone10(p.main_phone)))
    and not exists (select 1 from nl_lead_pool_contacts k where k.firm_id=p.id and not k.do_not_call
         and exists (select 1 from unnest(array[k.mobile_phone,k.landline_phone,k.phone]) ph where ph is not null
                     and not exists (select 1 from nl_dnc_numbers n where n.phone_normalized=nl_phone10(ph))))
    and exists (select 1 from nl_dnc_numbers n where n.contact_id in (select id from nl_lead_pool_contacts where firm_id=p.id)
                or n.phone_normalized=nl_phone10(p.main_phone));

  -- 5. Said no (still cold) -> rest by reason (nl_rest_days: 60 days to a year), then a different rep
  update nl_lead_pool_firms p set status='cooldown', updated_at=now(), rested_at=now(),
    rest_reason = coalesce(
      (select o.outcome from bdr_call_outcomes o where o.lead_id=l.id order by o.logged_at desc limit 1),
      (select mo.primary_lost_reason from bdr_meeting_outcomes mo where mo.lead_id=l.id and mo.result='lost' order by mo.logged_at desc limit 1),
      (select g.outcome from nl_lead_call_log g where g.lead_id=l.id and g.outcome is not null order by g.called_at desc limit 1),
      'Lost'),
    cooldown_until = now() + make_interval(days => nl_rest_days(coalesce(
      (select o.outcome from bdr_call_outcomes o where o.lead_id=l.id order by o.logged_at desc limit 1),
      (select mo.primary_lost_reason from bdr_meeting_outcomes mo where mo.lead_id=l.id and mo.result='lost' order by mo.logged_at desc limit 1),
      (select g.outcome from nl_lead_call_log g where g.lead_id=l.id and g.outcome is not null order by g.called_at desc limit 1),
      'Lost')))
  from nl_bdr_leads l where l.id=p.lead_id and p.status='claimed' and coalesce(l.pipeline_stage,'cold')='cold'
    and (l.status='closed_lost'
         or (select g.outcome from nl_lead_call_log g where g.lead_id=l.id and g.outcome is not null order by g.called_at desc limit 1)='Not interested'
         or (select o.outcome from bdr_call_outcomes o where o.lead_id=l.id order by o.logged_at desc limit 1)
            in ('Lost','Not Interested','Don''t See the Value','Already Have Someone','In-House Team','Bad Experience'));
  get diagnostics d = row_count;

  -- 6. 6+ calls with no real conversation (still cold) -> rest 60 days, then a different rep
  update nl_lead_pool_firms p set status='cooldown', cooldown_until=now()+interval '60 days', updated_at=now(),
    rested_at=now(), rest_reason='No real contact after 6+ tries'
  from nl_bdr_leads l where l.id=p.lead_id and p.status='claimed' and coalesce(l.pipeline_stage,'cold')='cold'
    and greatest((select count(*) from nl_lead_call_log g where g.lead_id=l.id),(select count(*) from nl_bdr_dial_log dl where dl.lead_id=l.id)) >= 6
    and not exists (select 1 from nl_lead_call_log g where g.lead_id=l.id and g.outcome in ('Talked','Callback','Booked','Not interested'))
    and not exists (select 1 from bdr_call_outcomes o where o.lead_id=l.id and o.outcome not in ('Didn''t Answer','Gatekeeper','Didn''t Get Past Gatekeeper'))
    and (l.callback_at is null or l.callback_at < now());
  get diagnostics e = row_count;

  -- 7. Rest is over -> the firm reopens for someone else; the old salesman's copy is released with its history kept.
  --    (Anything won or back in progress was already taken out of the rest in step 1.)
  select coalesce(array_agg(id), '{}'), coalesce(array_agg(lead_id) filter (where lead_id is not null), '{}')
    into done_firms, done_leads
    from nl_lead_pool_firms where status='cooldown' and cooldown_until <= now();
  update nl_lead_pool_firms p set status='available', cooldown_until=null,
     previous_owner_ids = case when p.owner_rep_id is null or p.owner_rep_id = any(p.previous_owner_ids) then p.previous_owner_ids
                               else array_append(p.previous_owner_ids, p.owner_rep_id) end,
     owner_rep_id=null, lead_id=null, claimed_at=null, recycle_count=coalesce(recycle_count,0)+1, attempt_count=0, updated_at=now()
  where p.id = any(done_firms);
  get diagnostics b = row_count;
  if coalesce(array_length(done_leads, 1), 0) > 0 then
    delete from nl_bdr_leads where id = any(done_leads);
  end if;

  return jsonb_build_object('converted',c,'met_before_rest',m,'released_idle',a,'not_interested_rest',d,'no_contact_rest',e,'reopened',b);
end $function$;

-- ===== 10. "Met before" for the lead card =====
CREATE OR REPLACE FUNCTION public.nl_met_before(_lead_ids uuid[] DEFAULT NULL)
RETURNS TABLE(lead_id uuid, event_id uuid, met_at timestamptz, salesman text, outcome text, meeting_kind text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  select distinct on (cur.id) cur.id, e.id, e.starts_at,
    coalesce(ep.full_name, rs.full_name, 'a former salesman'),
    case
      when o.result = 'lost' then 'Lost' || coalesce(' (' || replace(o.primary_lost_reason, '_', ' ') || ')', '')
      when o.result = 'won' then 'Won'
      when coalesce(o.attendance, e.attendance) = 'no_show' then 'No-show'
      when e.attendance = 'cancelled' then 'Cancelled'
      when e.attendance = 'rescheduled' then 'Rescheduled'
      when prev.pipeline_stage = 'expired_no_close_prep' then 'Expired'
      when coalesce(o.attendance, e.attendance) = 'attended' then 'Held, no decision'
      else 'No outcome logged' end,
    e.meeting_kind
  from nl_bdr_leads cur
  join nl_bdr_leads prev on prev.pool_firm_id = cur.pool_firm_id and prev.id <> cur.id and prev.released_at is not null
  join bdr_calendar_events e on e.lead_id = prev.id and e.meeting_kind in ('discovery','closing','onboarding')
  left join lateral (select mo.* from bdr_meeting_outcomes mo where mo.event_id = e.id order by mo.logged_at desc limit 1) o on true
  left join employee_profiles ep on ep.user_id = e.user_id
  left join nl_removed_salesmen rs on rs.user_id = e.user_id
  where cur.released_at is null and cur.pool_firm_id is not null
    and (cur.user_id = auth.uid() or private.is_admin_or_operator(auth.uid()))
    and (_lead_ids is null or cur.id = any(_lead_ids))
  order by cur.id, (e.attendance in ('cancelled','rescheduled')), e.starts_at desc
$$;
REVOKE EXECUTE ON FUNCTION public.nl_met_before(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.nl_met_before(uuid[]) TO authenticated, service_role;