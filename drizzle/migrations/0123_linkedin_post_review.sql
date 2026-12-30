-- Dec 30 2026 (Niko): LinkedIn post approvals for firm owners.
-- 1. svc_client_edit_post: the firm edits a post NewLight wrote, in its own words. Saves the new wording and marks it
--    approved by the firm. The compliance hash no longer matches, so NewLight's Content Vault puts it back to
--    "Pending check" before the final approval (src/lib/contentVault.ts stageOf). Same access rules as svc_client_review.
-- 2. firm_linkedin_review_todos: Sundays from 5:00 PM in the firm's time zone, once per week, a firm owner who still has
--    LinkedIn posts waiting for review gets one to-do: "Review your LinkedIn posts". Closed by the app when nothing waits.

CREATE OR REPLACE FUNCTION public.svc_client_edit_post(p_id uuid, p_text text, p_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE cid uuid; mod text; vis boolean; knd text; acc text;
BEGIN
  IF coalesce(btrim(p_text), '') = '' THEN RAISE EXCEPTION 'The post can''t be empty'; END IF;
  SELECT client_id, module, client_visible, kind INTO cid, mod, vis, knd FROM svc_records WHERE id = p_id FOR UPDATE;
  IF cid IS NULL OR NOT vis OR knd <> 'post' THEN RAISE EXCEPTION 'Not found'; END IF;
  IF NOT private.is_admin_or_operator(auth.uid()) THEN
    IF private.is_salesman(auth.uid()) OR NOT private.firm_member(auth.uid(), cid) THEN RAISE EXCEPTION 'Not allowed' USING errcode = '42501'; END IF;
    SELECT client_access INTO acc FROM svc_client_services WHERE client_id = cid AND module = mod;
    IF coalesce(acc, 'approve') = 'view' THEN RAISE EXCEPTION 'Your plan for this service is view only' USING errcode = '42501'; END IF;
  END IF;
  UPDATE svc_records SET status = 'approved', updated_at = now(),
    data = data || jsonb_build_object('caption', btrim(p_text), 'client_edited_at', now(), 'client_edited_by', auth.uid(),
      'review_note', nullif(btrim(coalesce(p_note, '')), ''), 'reviewed_by', auth.uid(), 'reviewed_at', now())
  WHERE id = p_id;
  RETURN jsonb_build_object('ok', true);
END $$;
REVOKE ALL ON FUNCTION public.svc_client_edit_post(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.svc_client_edit_post(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.firm_linkedin_review_todos() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; m record; loc timestamp; k text; waiting int; n int := 0;
BEGIN
  FOR r IN SELECT c.id, c.business_name, coalesce(c.timezone, 'America/Los_Angeles') tz FROM clients c
           WHERE NOT coalesce(c.is_demo, false) AND coalesce(c.status, '') = 'active' AND c.firm_type IS NOT NULL LOOP
    loc := now() AT TIME ZONE r.tz;
    IF extract(isodow FROM loc) <> 7 OR extract(hour FROM loc) < 17 THEN CONTINUE; END IF;
    SELECT count(*) INTO waiting FROM svc_records s
     WHERE s.client_id = r.id AND s.kind = 'post' AND s.client_visible AND s.status = 'in_review'
       AND (coalesce(s.data->'platforms', '[]'::jsonb) ? 'linkedin' OR s.data->>'channel' = 'linkedin');
    IF waiting = 0 THEN CONTINUE; END IF;
    k := format('linkedin-review:%s:%s', r.id, loc::date);
    FOR m IN SELECT DISTINCT t.user_id FROM firm_team_members t
             WHERE t.client_id = r.id AND t.user_id IS NOT NULL AND t.left_at IS NULL AND coalesce(t.status, '') <> 'removed'
               AND coalesce(private.firm_can_manage_team(t.user_id, r.id), false) LOOP
      IF EXISTS (SELECT 1 FROM nl_todos WHERE user_id = m.user_id AND notes = k) THEN CONTINUE; END IF;
      INSERT INTO nl_todos (user_id, list, title, notes, due_on, source, urgent, created_by)
      VALUES (m.user_id, 'service', format('Review your LinkedIn posts (%s waiting) · Outreach → LinkedIn', waiting), k, loc::date, 'claude', true, NULL);
      n := n + 1;
    END LOOP;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.firm_linkedin_review_todos() FROM PUBLIC, anon, authenticated;
DO $$ BEGIN
  PERFORM cron.unschedule('firm-linkedin-review-todos') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'firm-linkedin-review-todos');
  -- hourly on UTC Sunday and Monday: covers Sunday 5 PM in every US time zone; the function checks the local time.
  PERFORM cron.schedule('firm-linkedin-review-todos', '29 * * * 0,1', 'select public.firm_linkedin_review_todos();');
END $$;

-- 3. The firm's own to-do list on AI Insights (firm accounts can't read nl_todos directly: no client_id column).
--    p_user_id = the person whose list it is: themselves, or anyone for NewLight admins/operators (managing as them).
CREATE OR REPLACE FUNCTION public.firm_my_todos(p_user_id uuid DEFAULT NULL)
RETURNS TABLE (id uuid, title text, notes text, due_on date, urgent boolean, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE u uuid := coalesce(p_user_id, auth.uid());
BEGIN
  IF auth.uid() IS NULL OR (u <> auth.uid() AND NOT private.is_admin_or_operator(auth.uid())) THEN RAISE EXCEPTION 'Not allowed' USING errcode = '42501'; END IF;
  RETURN QUERY SELECT t.id, t.title, t.notes, t.due_on, t.urgent, t.created_at FROM nl_todos t
   WHERE t.user_id = u AND t.done_at IS NULL AND NOT coalesce(t.is_template, false) AND t.due_on <= current_date + 1
   ORDER BY t.urgent DESC, t.due_on, t.created_at LIMIT 50;
END $$;
REVOKE ALL ON FUNCTION public.firm_my_todos(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.firm_my_todos(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.firm_todo_done(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE nl_todos SET done_at = now(), updated_at = now()
   WHERE id = p_id AND done_at IS NULL AND (user_id = auth.uid() OR private.is_admin_or_operator(auth.uid()));
END $$;
REVOKE ALL ON FUNCTION public.firm_todo_done(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.firm_todo_done(uuid) TO authenticated;

-- 4. Once nothing on LinkedIn waits for the firm, its "Review your LinkedIn posts" to-dos are closed.
CREATE OR REPLACE FUNCTION public.firm_linkedin_todos_close(p_client_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n int;
BEGIN
  IF NOT (private.is_admin_or_operator(auth.uid()) OR private.firm_member(auth.uid(), p_client_id)) THEN RAISE EXCEPTION 'Not allowed' USING errcode = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM svc_records s WHERE s.client_id = p_client_id AND s.kind = 'post' AND s.client_visible AND s.status = 'in_review'
               AND (coalesce(s.data->'platforms', '[]'::jsonb) ? 'linkedin' OR s.data->>'channel' = 'linkedin')) THEN RETURN 0; END IF;
  UPDATE nl_todos SET done_at = now(), updated_at = now() WHERE done_at IS NULL AND notes LIKE format('linkedin-review:%s:%%', p_client_id);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.firm_linkedin_todos_close(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.firm_linkedin_todos_close(uuid) TO authenticated;
