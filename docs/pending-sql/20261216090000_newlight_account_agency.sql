-- NewLight Account (Dec 16 2026): NewLight's own showcase account becomes a firm-style account (an exact copy of the
-- admin, its own data, nothing shared with the admin). Adds the "agency" firm type and a firm copy of staff profiles,
-- so a firm's team shows on the salesman boards without needing a login.

alter table public.clients drop constraint if exists clients_firm_type_valid;
alter table public.clients add constraint clients_firm_type_valid
  check (firm_type is null or firm_type = any (array['ria', 'hybrid', 'advisor', 'insurance', 'agency']));

-- Firm copy of employee_profiles (no link to logins, one row per person per firm).
create table if not exists public.firm_employee_profiles (like public.employee_profiles including defaults including constraints);
alter table public.firm_employee_profiles alter column client_id set not null;
alter table public.firm_employee_profiles add primary key (id);
create unique index if not exists firm_employee_profiles_client_user on public.firm_employee_profiles (client_id, user_id);
alter table public.firm_employee_profiles drop constraint if exists firm_employee_profiles_client_fk;
alter table public.firm_employee_profiles add constraint firm_employee_profiles_client_fk foreign key (client_id) references public.clients(id) on delete cascade;
alter table public.firm_employee_profiles enable row level security;
drop policy if exists "firm access" on public.firm_employee_profiles;
create policy "firm access" on public.firm_employee_profiles for all to authenticated
  using (private.firm_member(auth.uid(), client_id) or user_id = auth.uid())
  with check (private.firm_manager(auth.uid(), client_id) or user_id = auth.uid());

insert into public.firm_employee_profiles (id, user_id, full_name, email, department, job_title, employee_role, status, created_at, updated_at, client_id, daily_call_target, avatar_url, show_on_sales_board, commission_eligible)
select e.id, e.user_id, e.full_name, e.email, e.department, e.job_title, e.employee_role, e.status, e.created_at, e.updated_at, e.client_id, e.daily_call_target, e.avatar_url, e.show_on_sales_board, e.commission_eligible
from public.employee_profiles e join public.clients c on c.id = e.client_id
where c.firm_type is not null
on conflict do nothing;

-- Team sync: always keep the firm's own profile; NewLight's staff profile only for people with a real login.
create or replace function public.firm_team_member_sync()
returns trigger language plpgsql security definer set search_path = public as $$
declare _uid uuid := new.user_id; _login boolean;
begin
  if _uid is null then
    select u.id into _uid from auth.users u where lower(u.email) = lower(new.email) limit 1;
    if _uid is not null then new.user_id := _uid; end if;
  end if;
  if _uid is null then return new; end if;
  _login := exists (select 1 from auth.users u where u.id = _uid);

  if new.status = 'removed' then
    delete from public.user_roles r where r.user_id = _uid and r.client_id = new.client_id and r.role in ('client_owner', 'client_team', 'read_only');
    update public.employee_profiles set status = 'inactive', show_on_sales_board = false, updated_at = now() where user_id = _uid and client_id = new.client_id;
    update public.firm_employee_profiles set status = 'inactive', show_on_sales_board = false, updated_at = now() where user_id = _uid and client_id = new.client_id;
    return new;
  end if;

  insert into public.firm_employee_profiles (user_id, full_name, email, job_title, employee_role, status, client_id, show_on_sales_board, commission_eligible)
  values (_uid, coalesce(nullif(new.full_name, ''), new.email), new.email, new.position,
          (case when new.position ~* 'owner' then 'client_owner' else 'client_team' end)::app_role, 'active', new.client_id,
          new.position ~* '(sales rep|writing agent|producer|booker|assistant)', false)
  on conflict (client_id, user_id) do update set
    full_name = excluded.full_name, email = excluded.email, job_title = excluded.job_title, status = 'active',
    show_on_sales_board = excluded.show_on_sales_board, updated_at = now();

  if _login then
    insert into public.employee_profiles (user_id, full_name, email, job_title, employee_role, status, client_id, show_on_sales_board, commission_eligible)
    values (_uid, coalesce(nullif(new.full_name, ''), new.email), new.email, new.position,
            (case when new.position ~* 'owner' then 'client_owner' else 'client_team' end)::app_role, 'active', new.client_id,
            new.position ~* '(sales rep|writing agent|producer|booker|assistant)', false)
    on conflict (user_id) do update set
      full_name = excluded.full_name, email = excluded.email, job_title = excluded.job_title, status = 'active',
      show_on_sales_board = excluded.show_on_sales_board, updated_at = now()
    where public.employee_profiles.client_id = excluded.client_id;
  end if;
  return new;
end $$;
revoke all on function public.firm_team_member_sync() from public, anon, authenticated;
