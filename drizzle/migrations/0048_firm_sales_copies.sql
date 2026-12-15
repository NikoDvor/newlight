-- Firm accounts, phase 2 (Dec 15 2026): each firm's sales data lives in firm_ copies of NewLight's sales tables.
-- The app (src/lib/accountScope.ts) points firm accounts at these copies, so none of NewLight's triggers, crons,
-- texts, Zoom/meeting sync, pool moves or stats ever see a firm's rows. The copies carry the same columns,
-- defaults, checks and indexes, foreign keys re-pointed at the copies, a required client_id, and firm-member RLS.
-- They deliberately carry NONE of NewLight's triggers.

do $$
declare
  tabs text[] := array['nl_bdr_leads','bdr_calendars','bdr_calendar_events','bdr_meeting_outcomes','bdr_call_outcomes',
                       'bdr_meeting_attendees','nl_bdr_dial_log','nl_bdr_objections','nl_discovery_numbers',
                       'crm_deals','crm_tasks','sales_rep_days_off'];
  src text; dst text; r record; def text; idx record;
begin
  -- 1 · Tables
  foreach src in array tabs loop
    dst := 'firm_' || src;
    execute format('create table if not exists public.%I (like public.%I including defaults including constraints including generated including identity including indexes including comments)', dst, src);
    execute format('alter table public.%I add column if not exists client_id uuid', dst);
    execute format('alter table public.%I alter column client_id set not null', dst);
    if not exists (select 1 from pg_constraint where conname = dst || '_client_fk') then
      execute format('alter table public.%I add constraint %I foreign key (client_id) references public.clients(id) on delete cascade', dst, dst || '_client_fk');
    end if;
    execute format('create index if not exists %I on public.%I (client_id)', dst || '_client_idx', dst);
  end loop;

  -- 2 · Foreign keys, re-pointed at the copies when the target is copied (client_id handled above)
  for r in
    select c.conrelid::regclass::text t, c.conname, pg_get_constraintdef(c.oid) def, c.confrelid::regclass::text target
    from pg_constraint c
    where c.contype = 'f' and c.conrelid::regclass::text = any(tabs)
  loop
    continue when r.def ~ '^FOREIGN KEY \(client_id\)';
    def := r.def;
    if r.target = any(tabs) then
      def := regexp_replace(def, 'REFERENCES (public\.)?' || r.target || '\(', 'REFERENCES public.firm_' || r.target || '(');
    end if;
    if not exists (select 1 from pg_constraint where conname = 'firm_' || r.conname) then
      execute format('alter table public.%I add constraint %I %s', 'firm_' || r.t, 'firm_' || r.conname, def);
    end if;
  end loop;

  -- 3 · Phone numbers are unique per firm (two firms may call the same number). Other unique rules are on ids,
  --     tokens and slugs, which stay unique everywhere (and keep their ON CONFLICT targets).
  for idx in
    select i.tablename, i.indexname, i.indexdef from pg_indexes i
    where i.schemaname = 'public' and i.tablename = 'firm_nl_bdr_leads'
      and i.indexdef ilike 'CREATE UNIQUE INDEX%' and i.indexdef ilike '%phone%'
      and i.indexdef not ilike '%(client_id%'
      and not exists (select 1 from pg_constraint c where c.conname = i.indexname)
  loop
    execute format('drop index public.%I', idx.indexname);
    execute regexp_replace(idx.indexdef, 'USING btree \(', 'USING btree (client_id, ');
  end loop;

  -- 4 · Access: NewLight admins/operators or the firm's own members. NewLight salesmen never qualify.
  foreach src in array tabs loop
    dst := 'firm_' || src;
    execute format('alter table public.%I enable row level security', dst);
    execute format('drop policy if exists "firm access" on public.%I', dst);
    execute format('create policy "firm access" on public.%I for all to authenticated
      using (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))
      with check (not private.is_salesman(auth.uid()) and (private.is_admin_or_operator(auth.uid()) or private.user_has_client_access(auth.uid(), client_id)))', dst);
    execute format('revoke all on public.%I from anon', dst);
    execute format('grant select, insert, update, delete on public.%I to authenticated', dst);
  end loop;
end $$;

-- 5 · A firm lead with history is released, not deleted (same promise as NewLight's nl_bdr_lead_keep_history).
create or replace function public.firm_lead_keep_history()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.released_at is null and (
       exists (select 1 from public.firm_bdr_calendar_events e where e.lead_id = old.id)
    or exists (select 1 from public.firm_bdr_meeting_outcomes o where o.lead_id = old.id)
    or exists (select 1 from public.firm_nl_bdr_dial_log d where d.lead_id = old.id)
    or old.crm_deal_id is not null) then
    update public.firm_nl_bdr_leads set released_at = now(), updated_at = now() where id = old.id;
    return null;
  end if;
  return old;
end $$;
revoke all on function public.firm_lead_keep_history() from public, anon, authenticated;
drop trigger if exists firm_lead_keep_history on public.firm_nl_bdr_leads;
create trigger firm_lead_keep_history before delete on public.firm_nl_bdr_leads
  for each row execute function public.firm_lead_keep_history();
