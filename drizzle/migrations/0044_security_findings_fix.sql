-- Security findings fix (Dec 15 2026). Reads stay open to real app members (staff, salesmen, client users),
-- never to an account that just signed up with no role or profile.
create or replace function private.is_app_member(_uid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.user_roles where user_id = _uid)
      or exists (select 1 from public.employee_profiles where user_id = _uid)
$$;
grant execute on function private.is_app_member(uuid) to authenticated;

drop policy if exists "package defaults read" on public.nl_package_defaults;
create policy "package defaults read" on public.nl_package_defaults for select to authenticated using (private.is_app_member(auth.uid()));

drop policy if exists "Anyone can read form templates" on public.form_templates;
create policy "Members read form templates" on public.form_templates for select to authenticated using (private.is_app_member(auth.uid()));

drop policy if exists "Training questions readable by authenticated users" on public.nl_training_questions;
create policy "Training questions readable by members" on public.nl_training_questions for select to authenticated using (private.is_app_member(auth.uid()));

drop policy if exists "read_all" on public.nl_text_templates;
create policy "Staff read text templates" on public.nl_text_templates for select to authenticated
  using (private.is_newlight_staff(auth.uid()) or private.is_internal_staff(auth.uid()) or private.is_salesman(auth.uid()));

-- Storage: public buckets serve files by URL without a SELECT rule; the broad rules only allowed listing.
drop policy if exists "Public read client logos" on storage.objects;
drop policy if exists "Public read website media" on storage.objects;
drop policy if exists "Workspace read client logos and media" on storage.objects;
create policy "Workspace read client logos and media" on storage.objects for select to authenticated
  using (case when bucket_id in ('client-logos','website-media') and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then private.user_has_client_access(auth.uid(), ((storage.foldername(name))[1])::uuid) or private.is_admin_or_operator(auth.uid())
    else bucket_id in ('client-logos','website-media') and private.is_admin_or_operator(auth.uid()) end);

-- Employee photos (private bucket, shown with signed links on staff pages): own photo or NewLight staff.
drop policy if exists "employee_avatars_public_select" on storage.objects;
drop policy if exists "employee_avatars_staff_select" on storage.objects;
create policy "employee_avatars_staff_select" on storage.objects for select to authenticated
  using (bucket_id = 'employee-avatars' and ((storage.foldername(name))[1] = (auth.uid())::text
    or private.is_newlight_staff(auth.uid()) or private.is_internal_staff(auth.uid()) or private.is_salesman(auth.uid())));
