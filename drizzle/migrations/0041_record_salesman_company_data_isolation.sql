create or replace function private.is_salesman(_uid uuid) returns boolean language sql stable security definer set search_path to 'public' as $f$
  select exists (select 1 from public.user_roles where user_id=_uid and role='marketing_staff')
     and not private.is_admin_or_operator(_uid)
$f$;
drop policy if exists agency_settings_staff_read on public.agency_settings;
create policy agency_settings_staff_read on public.agency_settings for select to authenticated
  using (private.is_newlight_staff(auth.uid()) and not private.is_salesman(auth.uid()));
drop policy if exists "Employees view NewLight ops client record" on public.clients;
create policy "Employees view NewLight ops client record" on public.clients for select to authenticated
  using (id = '00000000-0000-0000-0000-0000000000ff'::uuid and exists (select 1 from public.user_roles where user_roles.user_id = auth.uid() and user_roles.role = 'support_staff'::app_role));