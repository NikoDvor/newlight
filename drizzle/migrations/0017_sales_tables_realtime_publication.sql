DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'nl_bdr_leads', 'bdr_calendar_events', 'bdr_meeting_outcomes',
    'crm_deals', 'nl_billing_schedule', 'nl_bdr_dial_log', 'crm_tasks',
    'notifications', 'nl_text_sends', 'nl_commission_entries',
    'nl_contractor_hires', 'clients', 'sales_rep_days_off'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = table_name
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', table_name);
    END IF;
  END LOOP;
END $$;