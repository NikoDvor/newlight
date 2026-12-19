create policy "commission setup read by signed-in users" on public.nl_contractor_settings
  for select to authenticated using (key = 'commission_setup');