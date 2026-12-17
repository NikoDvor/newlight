-- Dec 17 2026: Activation Meeting (4) sets what a firm can do in each growth module (view / approve / collaborate)
-- before the services start. The choice is kept on the client's service plan; a service started later takes it.
alter table public.svc_client_plan add column if not exists module_access jsonb not null default '{}';

create or replace function public.svc_service_access_default()
returns trigger language plpgsql security definer set search_path = public as $$
declare lvl text;
begin
  select module_access ->> new.module into lvl from svc_client_plan where client_id = new.client_id;
  if lvl in ('view', 'approve', 'collaborate') then new.client_access := lvl; end if;
  return new;
end $$;
drop trigger if exists svc_service_access_default on public.svc_client_services;
create trigger svc_service_access_default before insert on public.svc_client_services
  for each row execute function public.svc_service_access_default();
