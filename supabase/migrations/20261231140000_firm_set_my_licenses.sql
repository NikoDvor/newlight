-- Dec 31 2026 (Niko): a firm person edits only their own license number and licensed states. Applied live; idempotent.
create or replace function public.firm_set_my_licenses(p_client_id uuid, p_license text, p_states text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not private.firm_mfa_ok() then raise exception 'Two-step sign-in required'; end if;
  update public.firm_team_members
     set license = nullif(left(trim(coalesce(p_license, '')), 200), ''),
         states = nullif(left(upper(trim(coalesce(p_states, ''))), 300), ''),
         updated_at = now()
   where client_id = p_client_id and user_id = auth.uid() and status <> 'removed';
  if not found then raise exception 'You are not on this firm''s team'; end if;
end $$;
revoke all on function public.firm_set_my_licenses(uuid, text, text) from public, anon;
grant execute on function public.firm_set_my_licenses(uuid, text, text) to authenticated;
