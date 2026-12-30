-- Dec 29 2026 (Niko): a firm person keeps only the role tied to their own firm. The signup trigger gives every new
-- login a default client_team role with no firm; when a firm role (client_owner / client_team with a client_id) is
-- added, that empty role is removed here, in the database, so it no longer depends on which invite-user version runs.
create or replace function private.firm_role_drop_signup_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.client_id is not null and new.role::text in ('client_owner', 'client_team') then
    delete from public.user_roles where user_id = new.user_id and role = 'client_team' and client_id is null;
  end if;
  return new;
end $$;

drop trigger if exists zz_firm_role_drop_signup_role on public.user_roles;
create trigger zz_firm_role_drop_signup_role after insert on public.user_roles
  for each row execute function private.firm_role_drop_signup_role();

-- Clean up anyone who already has both.
delete from public.user_roles e
where e.role = 'client_team' and e.client_id is null
  and exists (select 1 from public.user_roles f where f.user_id = e.user_id and f.client_id is not null and f.role::text in ('client_owner', 'client_team'));
