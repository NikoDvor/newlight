-- Firm Settings (Dec 16 2026): each team member's login status for the firm's managers.
-- Returns only whether a login exists, whether the email was confirmed (password set) and the last sign-in time.
-- Never passwords or tokens.
create or replace function public.firm_team_logins(p_client_id uuid)
returns table(member_id uuid, has_login boolean, confirmed boolean, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not private.firm_manager(auth.uid(), p_client_id) then raise exception 'Managers only'; end if;
  return query
  select m.id, u.id is not null, u.email_confirmed_at is not null, u.last_sign_in_at
  from firm_team_members m
  left join auth.users u on u.id = m.user_id or (m.user_id is null and lower(u.email) = lower(m.email))
  where m.client_id = p_client_id and m.status <> 'removed';
end $$;
revoke all on function public.firm_team_logins(uuid) from public, anon;
grant execute on function public.firm_team_logins(uuid) to authenticated;
