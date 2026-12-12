-- ONE pull feeds ALL outreach modules: nl_bdr_leads (Dialer) is the owner record, nl_text_leads follows it.

alter table public.nl_text_leads add column if not exists released_at timestamptz;
comment on column public.nl_text_leads.released_at is 'Set when the Dialer lead left this rep (released/recycled/deleted). NULL = on the rep''s active Text/LinkedIn lists.';

-- A contact can only be on one ACTIVE text lead; released history rows no longer block a new owner.
alter table public.nl_text_leads drop constraint if exists nl_text_leads_contact_id_key;
create unique index if not exists nl_text_leads_contact_active_key on public.nl_text_leads (contact_id) where released_at is null;
create index if not exists nl_text_leads_lead_idx on public.nl_text_leads (lead_id) where lead_id is not null;

create or replace function public.nl_text_lead_untouched(t public.nl_text_leads)
returns boolean language sql stable set search_path = public as $fn$
  select t.text_status = 'new' and t.li_status = 'new' and t.result is null and t.outcome is null
     and not exists (select 1 from nl_text_sends s where s.text_lead_id = t.id)
$fn$;

-- Textable number for a pool contact, or NULL. Same mobile/office split the Dialer shows (nl_dialer_lead_details):
-- mobile_phone, or the plain "phone" when the contact has no landline on file. Never a landline, the firm's main
-- office line, a do-not-call number, or a number a rep already marked Landline.
create or replace function public.nl_contact_text_phone(_mobile text, _phone text, _landline text, _main text)
returns text language sql stable set search_path = public as $fn$
  select case when length(coalesce(nl_phone10(x.raw), '')) = 10
       and nl_phone10(x.raw) is distinct from nl_phone10(_landline)
       and not exists (select 1 from nl_dnc_numbers d where d.phone_normalized = nl_phone10(x.raw))
       and not exists (select 1 from nl_text_leads t where t.result = 'landline' and t.phone is not null and nl_phone10(t.phone) = nl_phone10(x.raw))
    then x.raw end
  from (select coalesce(nullif(trim(_mobile), ''),
          case when nullif(trim(_landline), '') is null and nl_phone10(_phone) is distinct from nl_phone10(_main)
               then nullif(trim(_phone), '') end) raw) x
$fn$;

-- The one place that gives a rep the Text/LinkedIn row for a Dialer lead. Idempotent.
create or replace function public.nl_text_sync_lead(_lead_id uuid, _retire_others boolean default true)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_lead nl_bdr_leads; v_firm nl_lead_pool_firms; v_id uuid; k record; v_phone text; v_li text; v_closed boolean;
begin
  select * into v_lead from nl_bdr_leads where id = _lead_id;
  if not found or v_lead.pool_firm_id is null then return null; end if;
  select * into v_firm from nl_lead_pool_firms where id = v_lead.pool_firm_id;
  if not found then return null; end if;

  -- One firm = one owner: anyone else's active rows for this firm leave their lists.
  if _retire_others then
    delete from nl_text_leads t
     where t.pool_firm_id = v_firm.id and t.rep_user_id <> v_lead.user_id and t.released_at is null and nl_text_lead_untouched(t);
    update nl_text_leads t set released_at = now(), lead_id = null
     where t.pool_firm_id = v_firm.id and t.rep_user_id <> v_lead.user_id and t.released_at is null;
  end if;

  -- Already has one: just link it.
  select t.id into v_id from nl_text_leads t
   where t.pool_firm_id = v_firm.id and t.rep_user_id = v_lead.user_id and t.released_at is null
   order by (t.lead_id is not distinct from _lead_id) desc, t.seq limit 1;
  if v_id is not null then
    update nl_text_leads set lead_id = _lead_id where id = v_id and lead_id is distinct from _lead_id;
    return v_id;
  end if;

  -- The same rep got the firm back: bring their history row back instead of starting over.
  if _retire_others then
    select t.id into v_id from nl_text_leads t
     where t.pool_firm_id = v_firm.id and t.rep_user_id = v_lead.user_id and t.released_at is not null
       and not exists (select 1 from nl_text_leads a where a.contact_id = t.contact_id and a.released_at is null)
     order by t.released_at desc limit 1;
    if v_id is not null then
      update nl_text_leads set released_at = null, lead_id = _lead_id where id = v_id;
      return v_id;
    end if;
  end if;

  -- Best contact: one with something usable, owner first, then rank (same order nl_text_pull used).
  select * into k from (
    select c.id, c.full_name, coalesce(nl_first_name(c.first_name), nl_first_name(c.full_name)) first_name,
           nl_contact_text_phone(c.mobile_phone, c.phone, c.landline_phone, v_firm.main_phone) tp,
           nullif(trim(c.linkedin_url), '') lu, c.is_owner, c.rank, c.created_at
    from nl_lead_pool_contacts c
    where c.firm_id = v_firm.id and not c.do_not_call
      and not exists (select 1 from nl_text_leads t where t.contact_id = c.id and t.released_at is null)
  ) x
  order by (x.tp is not null or x.lu is not null) desc, x.is_owner desc nulls last, x.rank, x.created_at limit 1;
  if not found then return null; end if;
  v_phone := k.tp; v_li := k.lu;
  if v_phone is not null and exists (select 1 from nl_text_leads t where t.released_at is null and t.phone is not null and nl_phone10(t.phone) = nl_phone10(v_phone)) then
    v_phone := null;
  end if;
  if v_phone is null and v_li is null then return null; end if;

  v_closed := v_lead.closed_out_at is not null or v_lead.pipeline_stage = 'won'
    or exists (select 1 from bdr_call_outcomes o where o.lead_id = v_lead.id and o.outcome in ('Won','Lost'));

  insert into nl_text_leads (rep_user_id, contact_id, pool_firm_id, lead_id, firm_name, contact_name, first_name, phone, linkedin_url, city, state, aum, signal,
                             result, outcome, outcome_at)
  values (v_lead.user_id, k.id, v_firm.id, _lead_id, v_firm.name, k.full_name, k.first_name, v_phone, v_li, v_firm.city, upper(v_firm.state), v_firm.aum, v_firm.signal,
          case when v_closed then 'closed' end, case when v_closed then 'Closed in Dialer' end, case when v_closed then now() end)
  returning id into v_id;
  return v_id;
exception when unique_violation then
  return null;
end $fn$;

revoke execute on function public.nl_text_sync_lead(uuid, boolean) from public, anon, authenticated;
grant execute on function public.nl_text_sync_lead(uuid, boolean) to service_role;

-- Keeps nl_text_leads following nl_bdr_leads on every path (claim, reassign, release, recycle, delete).
create or replace function public.nl_bdr_lead_text_sync()
returns trigger language plpgsql security definer set search_path = public as $fn$
begin
  begin
    if tg_op = 'DELETE' then
      delete from nl_text_leads t where t.lead_id = old.id and t.pool_firm_id is not null and nl_text_lead_untouched(t);
      update nl_text_leads t set released_at = coalesce(t.released_at, now()), lead_id = null
       where t.lead_id = old.id and t.pool_firm_id is not null;
    else
      if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id then
        update nl_text_leads t set rep_user_id = new.user_id
         where t.lead_id = new.id and t.pool_firm_id is not null and t.released_at is null;
      end if;
      perform nl_text_sync_lead(new.id, true);
    end if;
  exception when others then
    -- A pull, release or reassign must never fail because of the Text/LinkedIn copy.
    raise warning 'nl_bdr_lead_text_sync(%): %', tg_op, sqlerrm;
  end;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $fn$;

revoke execute on function public.nl_bdr_lead_text_sync() from public, anon, authenticated;

drop trigger if exists nl_bdr_lead_text_sync_ins on public.nl_bdr_leads;
create trigger nl_bdr_lead_text_sync_ins after insert on public.nl_bdr_leads
  for each row when (new.pool_firm_id is not null) execute function public.nl_bdr_lead_text_sync();
drop trigger if exists nl_bdr_lead_text_sync_upd on public.nl_bdr_leads;
create trigger nl_bdr_lead_text_sync_upd after update of user_id, pool_firm_id on public.nl_bdr_leads
  for each row when (new.pool_firm_id is not null and (new.user_id is distinct from old.user_id or new.pool_firm_id is distinct from old.pool_firm_id))
  execute function public.nl_bdr_lead_text_sync();
drop trigger if exists nl_bdr_lead_text_sync_del on public.nl_bdr_leads;
create trigger nl_bdr_lead_text_sync_del after delete on public.nl_bdr_leads
  for each row when (old.pool_firm_id is not null) execute function public.nl_bdr_lead_text_sync();

-- The old separate pull no longer takes firms from the pool. Kept only so old callers don't break:
-- it now just makes sure the caller's own Dialer leads have their Text/LinkedIn rows.
create or replace function public.nl_text_pull(_count integer default 40, _state text default null, _channel text default 'text', _source text default 'pool', _lead_id uuid default null)
returns integer language plpgsql security definer set search_path to 'public' as $fn$
declare _uid uuid := auth.uid(); n int := 0; r record;
begin
  if _uid is null then raise exception 'Not signed in'; end if;
  perform public.nl_contractor_assert_can_sell(_uid);
  for r in
    select l.id from nl_bdr_leads l
    where l.user_id = _uid and l.pool_firm_id is not null and (_lead_id is null or l.id = _lead_id)
      and not exists (select 1 from nl_text_leads t where t.rep_user_id = _uid and t.pool_firm_id = l.pool_firm_id and t.released_at is null)
  loop
    if public.nl_text_sync_lead(r.id, true) is not null then n := n + 1; end if;
  end loop;
  return n;
end $fn$;
comment on function public.nl_text_pull(integer, text, text, text, uuid) is 'DEPRECATED as a pull: leads come from the Dialer pool pull (nl_pool_claim_for) and nl_text_sync_lead mirrors them.';

-- Booking from a text can't hand a firm to a second rep, and a free firm gets claimed for the booker.
create or replace function public.nl_text_book(_id uuid)
returns uuid language plpgsql security definer set search_path to 'public' as $fn$
declare _uid uuid := auth.uid(); t nl_text_leads; f nl_lead_pool_firms; lid uuid; lc text; lt uuid;
  internal constant uuid := null;
begin
  select * into t from nl_text_leads where id = _id and rep_user_id = _uid;
  if not found then raise exception 'Not your lead'; end if;
  if t.lead_id is not null then return t.lead_id; end if;
  select case when s.channel = 'text' then 'text' else 'linkedin' end, s.template_id into lc, lt
    from nl_text_sends s where s.text_lead_id = _id and s.sent_at <= now() order by s.sent_at desc limit 1;
  if t.pool_firm_id is not null then select id into lid from nl_bdr_leads where user_id = _uid and pool_firm_id = t.pool_firm_id limit 1; end if;
  if lid is null and t.pool_firm_id is null then
    insert into nl_bdr_leads (user_id, client_id, business_name, owner_name, city, state, lead_source, list_name, pipeline_stage, notes)
    values (_uid, internal, t.firm_name, t.contact_name, t.city, upper(t.state), 'linkedin', 'LinkedIn import', 'cold', 'LinkedIn: ' || coalesce(t.linkedin_url, '')) returning id into lid;
  elsif lid is null then
    select * into f from nl_lead_pool_firms where id = t.pool_firm_id;
    if (f.owner_rep_id is not null and f.owner_rep_id <> _uid)
       or exists (select 1 from nl_bdr_leads o where o.pool_firm_id = t.pool_firm_id and o.user_id <> _uid and o.closed_out_at is null) then
      raise exception 'This firm is already another salesman''s lead. Ask an admin to reassign it.';
    end if;
    begin
      insert into nl_bdr_leads (user_id, client_id, business_name, owner_name, phone, front_desk_phone, owner_direct_phone, website, niche, city, state, crd, lead_source, list_name, pipeline_stage, pool_firm_id)
      values (_uid, internal, f.name, t.contact_name, f.main_phone, f.main_phone, t.phone, f.website, nl_niche_label(f.firm_type), f.city, upper(f.state), f.crd, 'advizorpro',
              'Text · ' || coalesce(nullif(initcap(f.city), '') || ', ' || upper(f.state), 'Pool'), 'cold', f.id) returning id into lid;
    exception when unique_violation then
      insert into nl_bdr_leads (user_id, client_id, business_name, owner_name, website, niche, city, state, crd, lead_source, list_name, pipeline_stage, pool_firm_id, notes)
      values (_uid, internal, f.name, t.contact_name, f.website, nl_niche_label(f.firm_type), f.city, upper(f.state), f.crd, 'advizorpro',
              'Text · ' || coalesce(nullif(initcap(f.city), '') || ', ' || upper(f.state), 'Pool'), 'cold', f.id, 'Phone shared with another lead — from text outreach.') returning id into lid;
    end;
    update nl_lead_pool_firms set status = 'claimed', owner_rep_id = _uid, lead_id = lid, claimed_at = now(), last_activity_at = now(), attempt_count = 0, updated_at = now()
     where id = f.id and status = 'available';
  end if;
  update nl_bdr_leads set outreach_channel = coalesce(lc, outreach_channel), outreach_template_id = coalesce(lt, outreach_template_id) where id = lid;
  update nl_text_leads set lead_id = lid, result = 'booked', outcome_at = now() where id = _id;
  if t.pool_firm_id is not null then
    update nl_bdr_leads set closed_out_at = now(), closed_out_reason = 'Booked by text outreach'
    where pool_firm_id = t.pool_firm_id and closed_out_at is null and id <> lid;
    update nl_text_leads set result = 'closed', outcome = 'Closed: booked on another lead', outcome_at = now()
    where pool_firm_id = t.pool_firm_id and id <> t.id and result is null;
  end if;
  return lid;
end $fn$;

-- ───────── Backfill ─────────
do $do$
declare r record; v_lid uuid; v_phone text;
begin
  -- (b) existing Text/LinkedIn leads → the same rep's Dialer lead for that firm
  update nl_text_leads t set lead_id = l.id
    from nl_bdr_leads l
   where t.lead_id is null and t.pool_firm_id is not null and t.released_at is null
     and l.user_id = t.rep_user_id and l.pool_firm_id = t.pool_firm_id;

  -- (b) no Dialer lead and the firm is free → create it for that rep and claim the firm (the insert trigger links the row)
  for r in
    select t.rep_user_id, t.contact_name, t.phone tphone, p.id firm_id, p.name, p.main_phone, p.website, p.firm_type, p.city, p.state, p.crd, p.general_email
    from nl_text_leads t join nl_lead_pool_firms p on p.id = t.pool_firm_id
    where t.lead_id is null and t.released_at is null and p.status = 'available' and p.owner_rep_id is null
      and not exists (select 1 from nl_bdr_leads l where l.pool_firm_id = t.pool_firm_id)
    order by t.seq
  loop
    begin
      insert into nl_bdr_leads (user_id, client_id, business_name, owner_name, phone, front_desk_phone, owner_direct_phone, website, niche, city, state, crd,
                                email, lead_source, list_name, pipeline_stage, pool_firm_id)
      values (r.rep_user_id, null, r.name, r.contact_name, r.main_phone, r.main_phone, r.tphone, r.website, nl_niche_label(r.firm_type), r.city, upper(r.state), r.crd,
              r.general_email, 'advizorpro', nl_list_name_for(r.rep_user_id, r.city, r.state), 'cold', r.firm_id)
      returning id into v_lid;
      update nl_lead_pool_firms set status = 'claimed', owner_rep_id = r.rep_user_id, lead_id = v_lid, claimed_at = now(),
             last_activity_at = now(), attempt_count = 0, updated_at = now() where id = r.firm_id;
    exception when unique_violation then
      null; -- phone shared with another lead: left unlinked, shows up in the report
    end;
  end loop;

  -- Existing untouched rows get the same phone / LinkedIn rule as new ones (landlines out of Text, LinkedIn-only pulls get their mobile).
  for r in
    select t.id, c.mobile_phone, c.phone, c.landline_phone, c.linkedin_url cli, p.main_phone
    from nl_text_leads t
    join nl_lead_pool_contacts c on c.id = t.contact_id
    join nl_lead_pool_firms p on p.id = t.pool_firm_id
    where t.released_at is null and nl_text_lead_untouched(t)
    order by t.seq
  loop
    v_phone := nl_contact_text_phone(r.mobile_phone, r.phone, r.landline_phone, r.main_phone);
    if v_phone is not null and exists (select 1 from nl_text_leads o where o.id <> r.id and o.released_at is null and o.phone is not null
                                        and nl_phone10(o.phone) = nl_phone10(v_phone)) then
      v_phone := null;
    end if;
    update nl_text_leads set phone = v_phone, linkedin_url = coalesce(nullif(trim(linkedin_url), ''), nullif(trim(r.cli), '')) where id = r.id;
  end loop;

  -- (a) every Dialer lead from the pool without a Text/LinkedIn row for its rep
  for r in
    select l.id from nl_bdr_leads l
    where l.pool_firm_id is not null
      and not exists (select 1 from nl_text_leads t where t.rep_user_id = l.user_id and t.pool_firm_id = l.pool_firm_id and t.released_at is null)
    order by l.created_at, l.id
  loop
    perform nl_text_sync_lead(r.id, false);
  end loop;
end $do$;
