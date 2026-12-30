-- 0119 · Daily safety check, stricter (Dec 29 2026, Niko: "no mistakes" on what a live client can see).
-- private.nl_isolation_check now also runs as EVERY live firm's owner (real logins of non-demo, active firms), signs each
-- firm person in with a verified two-step session (before, the two-step policies hid every firm table, so leaks there
-- couldn't show), and besides client_id tables also checks tables without client_id (anything visible that isn't their
-- own row and isn't a public reference list) and stored files outside their firm's folders. Own rows that are meant to
-- be visible (their user_roles rows, their firm's own signed agreement) don't count. Everything it tries is undone.
-- Also: firm people drop the empty "client_team, no firm" role every new login gets (invite-user stops keeping it).
DELETE FROM public.user_roles r
 WHERE r.role = 'client_team' AND r.client_id IS NULL
   AND EXISTS (SELECT 1 FROM public.user_roles o WHERE o.user_id = r.user_id AND o.client_id IS NOT NULL AND o.role IN ('client_owner', 'client_team'))
   AND NOT EXISTS (SELECT 1 FROM public.user_roles s WHERE s.user_id = r.user_id AND s.role::text NOT IN ('client_owner', 'client_team'));

CREATE OR REPLACE FUNCTION private.nl_isolation_check() RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
DECLARE
  p record; r record; n bigint; mine uuid[]; demo uuid[]; leaks jsonb := '[]'; people jsonb := '[]'; tables int := 0;
  extra text; probe jsonb; marker text := 'NL_ISOLATION_UNDO'; firm_person boolean; refs text[] := ARRAY['nl_bank_holidays', 'nl_firm_types', 'sec_adv_services', 'vertical_benchmarks'];
  has_uid boolean; prefixes text[];
BEGIN
  demo := ARRAY(SELECT id FROM public.clients WHERE coalesce(is_demo, false) OR coalesce(sales_demo, false));
  FOR p IN
    SELECT DISTINCT ON (user_id) * FROM (
      (SELECT 'firm_owner' kind, ur.user_id FROM public.user_roles ur WHERE ur.role = 'client_owner' AND ur.client_id IS NOT NULL ORDER BY ur.user_id LIMIT 1)
      UNION ALL (SELECT 'firm_salesperson', ur.user_id FROM public.user_roles ur WHERE ur.role = 'client_team' AND ur.client_id IS NOT NULL ORDER BY ur.user_id LIMIT 1)
      UNION ALL (SELECT 'newlight_salesman', ur.user_id FROM public.user_roles ur WHERE ur.role = 'marketing_staff'
                  AND NOT EXISTS (SELECT 1 FROM public.user_roles a WHERE a.user_id = ur.user_id AND a.role IN ('admin', 'operator')) ORDER BY ur.user_id LIMIT 1)
      UNION ALL (SELECT 'live_owner: ' || c.business_name, ur.user_id FROM public.user_roles ur JOIN public.clients c ON c.id = ur.client_id
                  WHERE ur.role = 'client_owner' AND NOT coalesce(c.is_demo, false) AND NOT coalesce(c.sales_demo, false) AND coalesce(c.status, '') = 'active'
                    AND NOT EXISTS (SELECT 1 FROM public.user_roles a WHERE a.user_id = ur.user_id AND a.role::text NOT IN ('client_owner', 'client_team')))
    ) x ORDER BY user_id, (kind LIKE 'live_owner%') DESC
  LOOP
    people := people || jsonb_build_object('kind', p.kind, 'user_id', p.user_id);
    probe := '[]';
    firm_person := p.kind <> 'newlight_salesman';
    BEGIN
      -- a verified two-step session, as after a real sign-in (undone with everything else)
      IF firm_person THEN
        INSERT INTO public.firm_two_step_sessions (session_id, user_id, expires_at) VALUES ('nl-isolation-' || p.user_id, p.user_id, now() + interval '10 minutes')
        ON CONFLICT DO NOTHING;
      END IF;
      PERFORM set_config('request.jwt.claims', json_build_object('sub', p.user_id, 'role', 'authenticated', 'aal', 'aal1', 'session_id', 'nl-isolation-' || p.user_id)::text, true);
      PERFORM set_config('request.jwt.claim.sub', p.user_id::text, true);
      EXECUTE 'SET LOCAL ROLE authenticated';
      mine := CASE WHEN p.kind = 'newlight_salesman' THEN demo || '00000000-0000-0000-0000-0000000000ff'::uuid ELSE private.firm_access_ids() END;
      tables := 0;
      -- 1. client_id tables: read / edit / delete anything outside their firm(s)
      FOR r IN SELECT c.relname, EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'user_id' AND NOT a.attisdropped) has_uid
               FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
               WHERE ns.nspname = 'public' AND c.relkind = 'r'
                 AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'client_id' AND NOT a.attisdropped)
               ORDER BY 1 LOOP
        tables := tables + 1;
        extra := CASE r.relname WHEN 'forms' THEN ' AND NOT coalesce(is_global, false)'
                                WHEN 'user_sessions' THEN format(' AND user_id <> %L', p.user_id)
                                WHEN 'user_roles' THEN format(' AND user_id <> %L', p.user_id)
                                WHEN 'document_envelopes' THEN ' AND NOT coalesce(provisioned_client_id = ANY ($1), false)' ELSE '' END;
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
      IF firm_person THEN
        -- 2. tables and views without client_id: nothing but their own rows and public reference lists
        FOR r IN SELECT c.relname, EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'user_id' AND NOT a.attisdropped) has_uid
                 FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
                 WHERE ns.nspname = 'public' AND c.relkind IN ('r', 'v', 'm')
                   AND NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'client_id' AND NOT a.attisdropped)
                   AND NOT (c.relname = ANY (refs)) AND has_table_privilege('authenticated', c.oid, 'SELECT')
                 ORDER BY 1 LOOP
          tables := tables + 1;
          BEGIN
            IF r.relname = 'clients' THEN
              SELECT count(*) INTO n FROM public.clients WHERE NOT (id = ANY (mine));
            ELSIF r.has_uid THEN
              EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id IS DISTINCT FROM %L', r.relname, p.user_id) INTO n;
            ELSE
              EXECUTE format('SELECT count(*) FROM public.%I', r.relname) INTO n;
            END IF;
            IF n > 0 THEN probe := probe || jsonb_build_object('table', r.relname, 'can', 'read', 'rows', n); END IF;
          EXCEPTION WHEN others THEN NULL;
          END;
        END LOOP;
        -- 3. stored files outside their firm's folders (public logo bucket excluded)
        prefixes := ARRAY(SELECT x::text || '/%' FROM unnest(mine) x);
        SELECT count(*) INTO n FROM storage.objects o WHERE o.bucket_id <> 'client-logos' AND NOT (o.name LIKE ANY (prefixes));
        IF n > 0 THEN probe := probe || jsonb_build_object('table', 'storage.objects', 'can', 'read', 'rows', n); END IF;
      END IF;
      RAISE EXCEPTION USING MESSAGE = marker; -- undo every probe
    EXCEPTION WHEN others THEN
      IF SQLERRM <> marker THEN probe := probe || jsonb_build_object('error', SQLERRM); END IF;
    END;
    EXECUTE 'RESET ROLE';
    PERFORM set_config('request.jwt.claims', '', true);
    PERFORM set_config('request.jwt.claim.sub', '', true);
    SELECT leaks || coalesce(jsonb_agg(e || jsonb_build_object('as', p.kind)), '[]') INTO leaks FROM jsonb_array_elements(probe) e;
  END LOOP;
  INSERT INTO public.nl_isolation_runs (checked_tables, people, leaks, ok) VALUES (tables, people, leaks, jsonb_array_length(leaks) = 0);
  IF jsonb_array_length(leaks) > 0 THEN
    PERFORM private.nl_alert('isolation:' || current_date, 'warning', 'Data isolation check found ' || jsonb_array_length(leaks) || ' problem(s)',
      left(leaks::text, 900), NULL, 'system', NULL);
  END IF;
  RETURN jsonb_build_object('ok', jsonb_array_length(leaks) = 0, 'tables', tables, 'people', people, 'leaks', leaks);
END
$fn$;
REVOKE ALL ON FUNCTION private.nl_isolation_check() FROM public, anon, authenticated;
