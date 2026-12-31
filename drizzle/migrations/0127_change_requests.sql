-- Dec 30 2026 (Niko): firms can't edit their forms themselves any more; anything they want changed, removed, added,
-- or that isn't working goes through "Request a change" in the header (support_requests). Each request from a firm
-- becomes a to-do on the firm's NewLight owner's AI Growth Advisor list (every admin's when the firm has no owner):
-- Critical / Urgent = red (urgent), Normal / Low = regular. Critical and Urgent also e-mail NewLight right away
-- (ops-alerts, instead of waiting for the 15-minute run). Closing the request ticks the to-do.
alter table public.support_requests add column if not exists urgency text not null default 'normal';
alter table public.support_requests add column if not exists request_type text;
alter table public.support_requests add column if not exists area text;
do $$ begin
  alter table public.support_requests add constraint support_requests_urgency_check check (urgency in ('critical', 'urgent', 'normal', 'low'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.support_requests add constraint support_requests_request_type_check check (request_type is null or request_type in ('change', 'remove', 'add', 'broken', 'question', 'other'));
exception when duplicate_object then null; end $$;
alter table public.nl_todos add column if not exists support_request_id uuid references public.support_requests(id) on delete set null;
create index if not exists nl_todos_support_request_idx on public.nl_todos(support_request_id) where support_request_id is not null;

create or replace function private.support_request_todo() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare firm text; owner uuid; who uuid; label text; head text; today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  if new.client_id is null then return new; end if;
  if exists (select 1 from clients where id = new.client_id and coalesce(is_demo, false)) then return new; end if;
  select business_name into firm from clients where id = new.client_id;
  label := case new.request_type when 'change' then 'Change' when 'remove' then 'Remove' when 'add' then 'Add' when 'broken' then 'Not working'
    when 'question' then 'Question' else initcap(coalesce(new.kind, 'request')) end;
  head := case new.urgency when 'critical' then 'CRITICAL · ' when 'urgent' then 'Urgent · ' when 'low' then 'Low · ' else '' end;
  owner := private.nl_firm_owner(new.client_id);
  for who in select owner where owner is not null
             union select ur.user_id from user_roles ur where owner is null and ur.role = 'admin'
  loop
    insert into nl_todos (user_id, title, notes, due_on, source, list, urgent, created_by, support_request_id)
    values (who,
      left(head || coalesce(firm, 'A client') || ' · ' || label || coalesce(' (' || nullif(new.area, '') || ')', '') || ': ' || regexp_replace(new.message, '\s+', ' ', 'g'), 500),
      concat_ws(E'\n', new.message, 'From: ' || coalesce(new.name, new.email, 'someone at the firm'), 'Page: ' || nullif(new.page_url, ''), 'Reply in Admin → Support & App Health.'),
      case when new.urgency = 'low' then today + 3 else today end, 'manual', 'service', new.urgency in ('critical', 'urgent'), new.user_id, new.id);
  end loop;
  if new.urgency in ('critical', 'urgent') then
    begin
      perform net.http_post(timeout_milliseconds := 60000,
        url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/ops-alerts',
        headers := jsonb_build_object('Content-Type', 'application/json',
          'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'NL_BILLING_CRON_SECRET' limit 1)),
        body := '{}'::jsonb);
    exception when others then null; -- the 15-minute run still sends it
    end;
  end if;
  return new;
exception when others then
  return new; -- a to-do problem must never stop the request from being saved
end $$;
revoke all on function private.support_request_todo() from public, anon, authenticated;
drop trigger if exists zz_support_request_todo on public.support_requests;
create trigger zz_support_request_todo after insert on public.support_requests for each row execute function private.support_request_todo();

create or replace function private.support_request_close_todo() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.status = 'closed' and old.status is distinct from 'closed' then
    update nl_todos set done_at = now(), updated_at = now() where support_request_id = new.id and done_at is null;
  end if;
  return new;
end $$;
revoke all on function private.support_request_close_todo() from public, anon, authenticated;
drop trigger if exists zz_support_request_close_todo on public.support_requests;
create trigger zz_support_request_close_todo after update of status on public.support_requests for each row execute function private.support_request_close_todo();

-- Only NewLight edits a firm's forms (signed-in firm people are refused; the service role and staff pass).
create or replace function private.firm_forms_staff_only() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is not null and not private.is_nl_staff(auth.uid()) then
    raise exception 'Your marketing team edits your forms. Use "Request a change" at the top of the page.';
  end if;
  return coalesce(new, old);
end $$;
revoke all on function private.firm_forms_staff_only() from public, anon, authenticated;
drop trigger if exists firm_forms_staff_only on public.firm_forms;
create trigger firm_forms_staff_only before insert or update or delete on public.firm_forms for each row execute function private.firm_forms_staff_only();
