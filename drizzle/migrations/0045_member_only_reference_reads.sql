-- Remaining open reference tables (Dec 15 2026): readable by app members only, not by any new sign-up or anonymous visitor.
do $$
declare r record;
begin
  for r in select * from (values
    ('nl_firm_types','nl_firm_types read'),
    ('sec_adv_services','Signed-in users read SEC services'),
    ('nl_bank_holidays','bank holidays read'),
    ('nl_training_chapters','Training chapters readable by authenticated users'),
    ('nl_training_flashcards','Authenticated users can view flashcards'),
    ('nl_training_glossary_terms','Authenticated users can view glossary terms'),
    ('nl_training_modules','Training modules readable by authenticated users'),
    ('nl_training_tracks','Training tracks readable by authenticated users'),
    ('recommendation_package_links','Authenticated users can read recommendation_package_links'),
    ('vertical_benchmarks','Benchmarks readable')
  ) v(t, p) loop
    execute format('drop policy if exists %I on public.%I', r.p, r.t);
    execute format('drop policy if exists %I on public.%I', 'Members read', r.t);
    execute format('create policy %I on public.%I for select to authenticated using (private.is_app_member(auth.uid()))', 'Members read', r.t);
  end loop;
end $$;
