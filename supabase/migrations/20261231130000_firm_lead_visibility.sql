-- Dec 31 2026 (Niko): Activation Meeting (4) → Dialer → "Who sees which leads". Default "own": a salesperson
-- (private.firm_is_salesperson) reads and changes only leads assigned to them, plus unclaimed ones (user_id null,
-- so a shared claim list still works). "team": every salesperson sees the firm's whole list. Managers, owners and
-- NewLight staff are never limited. Stored in firm_compliance_settings.dialer_settings->>'lead_visibility'.
create or replace function private.firm_own_leads_ids()
returns uuid[] language sql stable security definer set search_path to 'public' as $$
  select coalesce(array(
    select c.id from public.clients c
    left join public.firm_compliance_settings s on s.client_id = c.id
    where c.firm_type is not null
      and private.firm_is_salesperson(auth.uid(), c.id)
      and coalesce(s.dialer_settings->>'lead_visibility', 'own') <> 'team'
  ), '{}'::uuid[])
$$;

drop policy if exists "firm lead visibility" on public.nl_bdr_leads;
create policy "firm lead visibility" on public.nl_bdr_leads as restrictive for select
  using (client_id is null or not (client_id = any ((select private.firm_own_leads_ids())::uuid[])) or user_id = (select auth.uid()) or user_id is null);
drop policy if exists "firm lead visibility update" on public.nl_bdr_leads;
create policy "firm lead visibility update" on public.nl_bdr_leads as restrictive for update
  using (client_id is null or not (client_id = any ((select private.firm_own_leads_ids())::uuid[])) or user_id = (select auth.uid()) or user_id is null);
