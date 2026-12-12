CREATE OR REPLACE FUNCTION public.nl_bdr_lead_keep_history()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare st text; keep boolean;
begin
  -- Client workspaces' own lead lists are not part of this.
  if old.client_id is not null and old.client_id <> '00000000-0000-0000-0000-0000000000ff' then return old; end if;
  -- Test clean-up only: a real purge has to be asked for explicitly in the same transaction.
  if coalesce(current_setting('nl.allow_lead_purge', true), '') = 'on' then return old; end if;

  st := public.nl_lead_sales_state(old.id);
  -- The lead is leaving: "in progress" no longer applies. A firm that was met rests; one that never was reopens.
  if st = 'active' then
    st := case when exists (select 1 from bdr_calendar_events ev where ev.lead_id = old.id
                            and ev.meeting_kind in ('discovery','closing','onboarding')) then 'dead' else 'none' end;
  end if;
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