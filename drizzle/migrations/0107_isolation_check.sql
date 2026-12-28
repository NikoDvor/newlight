-- Firms can never see or change each other's data (Dec 28 2026, Niko · Day 1 of the finish plan). Idempotent.
-- 1. firm_training_items: the "managers write" policy used USING (true), so any signed-in user could read, edit or delete
--    another firm's training items (no foreign rows existed yet). Now scoped to the firm's managers.
-- 2. A daily isolation check (cron 'nl-isolation-check', 3:17 AM Pacific): for a firm owner, a firm salesperson and a
--    NewLight salesman it reads, edits and deletes every table that has client_id, as that person, then undoes it all.
--    Anything they could reach outside their own firm(s) is a leak: it's saved in nl_isolation_runs and alerts NewLight.
--    Admins can run it any time with select public.nl_run_isolation_check();

-- 1
DROP POLICY IF EXISTS "managers write" ON public.firm_training_items;
CREATE POLICY "managers write" ON public.firm_training_items FOR ALL TO authenticated
  USING (private.firm_manager((SELECT auth.uid()), client_id))
  WITH CHECK (private.firm_manager((SELECT auth.uid()), client_id));

-- 2
CREATE TABLE IF NOT EXISTS public.nl_isolation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ran_at timestamptz NOT NULL DEFAULT now(),
  checked_tables int NOT NULL DEFAULT 0,
  people jsonb NOT NULL DEFAULT '[]',
  leaks jsonb NOT NULL DEFAULT '[]',
  ok boolean NOT NULL DEFAULT true
);
ALTER TABLE public.nl_isolation_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins read isolation runs" ON public.nl_isolation_runs;
CREATE POLICY "admins read isolation runs" ON public.nl_isolation_runs FOR SELECT TO authenticated
  USING (private.is_admin_or_operator((SELECT auth.uid())));
GRANT SELECT ON public.nl_isolation_runs TO authenticated;

-- Runs as the database owner (cron / service). Not security definer: it switches to the signed-in role to test.
CREATE OR REPLACE FUNCTION private.nl_isolation_check() RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
DECLARE
  p record; r record; n bigint; mine uuid[]; demo uuid[]; leaks jsonb := '[]'; people jsonb := '[]'; tables int := 0;
  extra text; probe jsonb; marker text := 'NL_ISOLATION_UNDO';
BEGIN
  demo := ARRAY(SELECT id FROM public.clients WHERE coalesce(is_demo, false) OR coalesce(sales_demo, false));
  FOR p IN
    SELECT * FROM (
      (SELECT 'firm_owner' kind, ur.user_id FROM public.user_roles ur WHERE ur.role = 'client_owner' ORDER BY ur.user_id LIMIT 1)
      UNION ALL (SELECT 'firm_salesperson', ur.user_id FROM public.user_roles ur WHERE ur.role = 'client_team' ORDER BY ur.user_id LIMIT 1)
      UNION ALL (SELECT 'newlight_salesman', ur.user_id FROM public.user_roles ur WHERE ur.role = 'marketing_staff'
                  AND NOT EXISTS (SELECT 1 FROM public.user_roles a WHERE a.user_id = ur.user_id AND a.role IN ('admin', 'operator')) ORDER BY ur.user_id LIMIT 1)
    ) x
  LOOP
    people := people || jsonb_build_object('kind', p.kind, 'user_id', p.user_id);
    probe := '[]';
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', p.user_id, 'role', 'authenticated', 'aal', 'aal1')::text, true);
      EXECUTE 'SET LOCAL ROLE authenticated';
      mine := CASE WHEN p.kind = 'newlight_salesman' THEN demo || '00000000-0000-0000-0000-0000000000ff'::uuid ELSE private.firm_access_ids() END;
      tables := 0;
      FOR r IN SELECT c.relname FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
               WHERE ns.nspname = 'public' AND c.relkind = 'r'
                 AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'client_id' AND NOT a.attisdropped)
               ORDER BY 1 LOOP
        tables := tables + 1;
        -- Rows that are meant to be shared: global form templates, a person's own sessions, NewLight's own rows for staff.
        extra := CASE r.relname WHEN 'forms' THEN ' AND NOT coalesce(is_global, false)'
                                WHEN 'user_sessions' THEN format(' AND user_id <> %L', p.user_id) ELSE '' END;
        IF p.kind = 'newlight_salesman' THEN extra := extra || ' AND client_id IS NOT NULL'; END IF;
        BEGIN
          IF has_table_privilege('authenticated', format('public.%I', r.relname), 'SELECT') THEN
            EXECUTE format('SELECT count(*) FROM public.%I WHERE (client_id IS NULL OR NOT (client_id = ANY ($1)))%s', r.relname, extra) INTO n USING mine;
            IF n > 0 THEN probe := probe || jsonb_build_object('table', r.relname, 'can', 'read', 'rows', n); END IF;
          END IF;
          IF has_table_privilege('authenticated', format('public.%I', r.relname), 'UPDATE') THEN
            EXECUTE format('UPDATE public.%I SET client_id = client_id WHERE (client_id IS NULL OR NOT (client_id = ANY ($1)))%s', r.relname, extra) USING mine;
            GET DIAGNOSTICS n = ROW_COUNT;
            IF n > 0 THEN probe := probe || jsonb_build_object('table', r.relname, 'can', 'edit', 'rows', n); END IF;
          END IF;
          IF has_table_privilege('authenticated', format('public.%I', r.relname), 'DELETE') THEN
            EXECUTE format('DELETE FROM public.%I WHERE (client_id IS NULL OR NOT (client_id = ANY ($1)))%s', r.relname, extra) USING mine;
            GET DIAGNOSTICS n = ROW_COUNT;
            IF n > 0 THEN probe := probe || jsonb_build_object('table', r.relname, 'can', 'delete', 'rows', n); END IF;
          END IF;
        EXCEPTION WHEN others THEN NULL; -- refused = isolated
        END;
      END LOOP;
      RAISE EXCEPTION USING MESSAGE = marker; -- undo every probe
    EXCEPTION WHEN others THEN
      IF SQLERRM <> marker THEN probe := probe || jsonb_build_object('error', SQLERRM); END IF;
    END;
    EXECUTE 'RESET ROLE';
    PERFORM set_config('request.jwt.claims', '', true);
    SELECT leaks || coalesce(jsonb_agg(e || jsonb_build_object('as', p.kind)), '[]') INTO leaks FROM jsonb_array_elements(probe) e;
  END LOOP;
  INSERT INTO public.nl_isolation_runs (checked_tables, people, leaks, ok) VALUES (tables, people, leaks, jsonb_array_length(leaks) = 0);
  IF jsonb_array_length(leaks) > 0 THEN
    PERFORM private.nl_alert('isolation:' || current_date, 'warning', 'Data isolation check found ' || jsonb_array_length(leaks) || ' problem(s)',
      left(leaks::text, 900), NULL, 'system', NULL);
  END IF;
  RETURN jsonb_build_object('ok', jsonb_array_length(leaks) = 0, 'tables', tables, 'people', people, 'leaks', leaks);
END $fn$;
REVOKE ALL ON FUNCTION private.nl_isolation_check() FROM public, anon, authenticated;

-- Admin "run now": a definer wrapper can't switch roles, so it asks cron to run the check in a minute.
CREATE OR REPLACE FUNCTION public.nl_run_isolation_check() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT private.is_admin_or_operator(auth.uid()) THEN RAISE EXCEPTION 'Admins only'; END IF;
  PERFORM cron.schedule('nl-isolation-check-now', '* * * * *',
    $c$ SELECT private.nl_isolation_check(); SELECT cron.unschedule('nl-isolation-check-now'); $c$);
  RETURN jsonb_build_object('queued', true);
END $$;
REVOKE ALL ON FUNCTION public.nl_run_isolation_check() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.nl_run_isolation_check() TO authenticated;

DO $$ BEGIN PERFORM cron.unschedule('nl-isolation-check'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('nl-isolation-check', '17 11 * * *', $cron$ SELECT private.nl_isolation_check(); $cron$);

ALTER TABLE public.firm_change_log DROP CONSTRAINT IF EXISTS firm_change_log_action_check;
ALTER TABLE public.firm_change_log ADD CONSTRAINT firm_change_log_action_check CHECK (action = ANY (ARRAY['insert', 'update', 'delete', 'mfa_reset', 'export']));

-- 3. "Download all our data": each full export is recorded in the firm's history (who and when). When the firm's own
--    people take one, NewLight's owner for that firm hears about it (often a sign they're thinking of leaving).
CREATE OR REPLACE FUNCTION public.firm_log_data_export(p_client_id uuid, p_tables int, p_rows bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT (p_client_id = ANY (private.firm_access_ids()) OR private.firm_all_access()) THEN
    RAISE EXCEPTION 'Not allowed' USING errcode = '42501';
  END IF;
  INSERT INTO public.firm_change_log (client_id, table_name, row_id, action, changed_by, before, after, internal)
  VALUES (p_client_id, 'data_export', gen_random_uuid()::text, 'export', auth.uid(), NULL,
          jsonb_build_object('tables', p_tables, 'rows', p_rows), false);
  IF NOT private.nl_actor_is_newlight() AND private.nl_is_live_firm(p_client_id) THEN
    PERFORM private.nl_alert('export:' || p_client_id || ':' || current_date, 'warning',
      private.nl_firm_name(p_client_id) || ' downloaded all their data',
      coalesce((SELECT full_name FROM public.firm_team_members WHERE client_id = p_client_id AND user_id = auth.uid() LIMIT 1), 'Someone')
        || ' took a full export (' || p_tables || ' tables, ' || p_rows || ' rows). Worth a check-in.', p_client_id);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.firm_log_data_export(uuid, int, bigint) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_log_data_export(uuid, int, bigint) TO authenticated;
